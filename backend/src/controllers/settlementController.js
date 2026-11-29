const { getGroupBalancesFromDB } = require('../services/balanceService');
const { simplifyGroupDebts } = require('../services/debtSimplificationService');
const {
  recalculateGroupBalancesFromDB,
  toCents,
  fromCents,
} = require('../services/splitCalculationService');
const { notifySettlementRecorded } = require('../services/notificationService');
const { SETTLEMENT_STATUS } = require('../utils/constants');
const { sendResponse } = require('../utils/apiResponse');

/**
 * Pure validation helper: ensures settlement corresponds to a valid outstanding debt
 * using server-calculated balances in integer cents.
 *
 * @param {Object} balanceMap - { [userId]: netBalance }
 * @param {string} senderId
 * @param {string} receiverId
 * @param {number} amount
 * @returns {{ valid: boolean, amountCents?: number, message?: string }}
 */
const validateSettlementAgainstBalances = (balanceMap, senderId, receiverId, amount) => {
  if (!senderId || !receiverId) {
    return { valid: false, message: 'Both sender and receiver are required' };
  }

  if (senderId.toString() === receiverId.toString()) {
    return { valid: false, message: 'Sender and receiver cannot be the same member' };
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return { valid: false, message: 'Settlement amount must be greater than 0' };
  }

  const settleCents = toCents(numericAmount);
  if (settleCents <= 0) {
    return { valid: false, message: 'Settlement amount must be at least 0.01' };
  }

  const senderNetCents = toCents(balanceMap[senderId.toString()] || 0);
  const receiverNetCents = toCents(balanceMap[receiverId.toString()] || 0);

  if (senderNetCents >= 0) {
    return {
      valid: false,
      message: 'No outstanding debt found. The selected sender does not owe money in this group.',
    };
  }

  if (receiverNetCents <= 0) {
    return {
      valid: false,
      message: 'Invalid settlement recipient. The selected receiver is not owed money in this group.',
    };
  }

  const maxSettleableCents = Math.min(-senderNetCents, receiverNetCents);
  if (settleCents > maxSettleableCents) {
    return {
      valid: false,
      message: `Settlement amount (${fromCents(settleCents).toFixed(2)}) exceeds the outstanding debt (${fromCents(maxSettleableCents).toFixed(2)}).`,
    };
  }

  return { valid: true, amountCents: settleCents };
};

/**
 * Record an external payment settlement and recalculate group balances
 * POST /api/groups/:groupId/settlements (Protected - Group Members Only)
 */
const recordSettlement = async (req, res, next) => {
  const Settlement = require('../models/Settlement');

  try {
    const { groupId } = req.params;
    const senderId = (req.body.sender || req.body.payer || '').toString();
    const receiverId = (req.body.receiver || req.body.payee || '').toString();
    const { amount, date, notes, idempotencyKey } = req.body;

    // 1. Check idempotency key first to prevent duplicate submissions
    if (idempotencyKey) {
      const existingByKey = await Settlement.findOne({ idempotencyKey });
      if (existingByKey) {
        return sendResponse(
          res,
          409,
          false,
          'Duplicate settlement detected. This payment has already been recorded.'
        );
      }
    }

    // 2. Fetch authoritative group & balances from DB
    const balanceState = await getGroupBalancesFromDB(groupId);
    if (!balanceState || !balanceState.group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const { group, balanceMap } = balanceState;
    const groupMemberIds = group.members.map((m) =>
      (m.user?._id || m.user).toString()
    );

    if (!groupMemberIds.includes(req.user._id.toString())) {
      return sendResponse(
        res,
        403,
        false,
        'Access denied. Only group members can record settlements.'
      );
    }

    if (!groupMemberIds.includes(senderId) || !groupMemberIds.includes(receiverId)) {
      return sendResponse(
        res,
        400,
        false,
        'Both sender and receiver must be members of this group.'
      );
    }

    // 3. Validate settlement against current server-calculated outstanding debt
    const validation = validateSettlementAgainstBalances(
      balanceMap,
      senderId,
      receiverId,
      amount
    );
    if (!validation.valid) {
      return sendResponse(res, 400, false, validation.message);
    }

    const roundedAmount = fromCents(validation.amountCents);

    // 4. Guard against rapid duplicate clicks (identical settlement within 30s)
    const recentWindow = new Date(Date.now() - 30 * 1000);
    const recentDuplicate = await Settlement.findOne({
      group: groupId,
      payer: senderId,
      payee: receiverId,
      amount: roundedAmount,
      status: SETTLEMENT_STATUS.COMPLETED,
      createdAt: { $gte: recentWindow },
    });

    if (recentDuplicate) {
      return sendResponse(
        res,
        409,
        false,
        'This settlement was just recorded. Please wait before recording another identical payment.'
      );
    }

    // 5. Persist settlement record in MongoDB
    const settledDate = date ? new Date(date) : new Date();
    const settlement = await Settlement.create({
      group: groupId,
      payer: senderId,
      payee: receiverId,
      amount: roundedAmount,
      currency: group.currency || 'USD',
      status: SETTLEMENT_STATUS.COMPLETED,
      date: settledDate,
      settledAt: settledDate,
      recordedBy: req.user._id,
      notes: notes ? notes.trim() : '',
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });

    // 6. Recalculate group balances and updated settlement plan
    await recalculateGroupBalancesFromDB(groupId);
    const refreshed = await getGroupBalancesFromDB(groupId);
    const updatedPlan = simplifyGroupDebts(refreshed.memberBalances);

    await settlement.populate([
      { path: 'payer', select: 'name email avatar' },
      { path: 'payee', select: 'name email avatar' },
      { path: 'recordedBy', select: 'name email' },
    ]);

    await notifySettlementRecorded(
      group,
      settlement,
      settlement.payer?.name || 'Payer',
      settlement.payee?.name || 'Receiver',
      req.user
    );

    return sendResponse(res, 201, true, 'Settlement recorded successfully!', {
      settlement,
      updatedBalances: refreshed.memberBalances,
      updatedSettlementPlan: updatedPlan,
    });
  } catch (error) {
    if (error.code === 11000) {
      return sendResponse(
        res,
        409,
        false,
        'Duplicate settlement detected. This payment has already been recorded.'
      );
    }
    next(error);
  }
};

/**
 * Retrieve recorded settlement history for a group (newest first)
 * GET /api/groups/:groupId/settlements/history (Protected - Group Members Only)
 */
const getSettlementHistory = async (req, res, next) => {
  const Group = require('../models/Group');
  const Settlement = require('../models/Settlement');

  try {
    const { groupId } = req.params;
    const group = await Group.findById(groupId);

    if (!group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const isMember = group.members.some(
      (m) => m.user.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return sendResponse(
        res,
        403,
        false,
        'Access denied. Only group members can view settlement history.'
      );
    }

    const settlements = await Settlement.find({ group: groupId })
      .populate('payer', 'name email avatar')
      .populate('payee', 'name email avatar')
      .populate('recordedBy', 'name email')
      .sort({ date: -1, settledAt: -1, createdAt: -1 });

    return sendResponse(res, 200, true, 'Settlement history retrieved', {
      settlements,
      count: settlements.length,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  recordSettlement,
  getSettlementHistory,
  validateSettlementAgainstBalances,
};
