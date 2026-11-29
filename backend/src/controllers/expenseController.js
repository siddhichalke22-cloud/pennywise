const Expense = require('../models/Expense');
const Group = require('../models/Group');
const { SPLIT_TYPES } = require('../utils/constants');
const { calculateSplits, toCents, fromCents } = require('../services/splitCalculationService');
const { sendResponse } = require('../utils/apiResponse');

/**
 * Add a new expense inside a group
 * POST /api/groups/:groupId/expenses (and POST /api/expenses)
 * Protected - Group Members Only
 */
const createExpense = async (req, res, next) => {
  try {
    const groupId = req.params.groupId || req.body.groupId;
    const {
      title,
      description,
      amount,
      currency,
      category,
      splitType = SPLIT_TYPES.EQUAL,
      paidBy,
      participants,
      splits: customSplitsInput,
      customSplits,
      date,
    } = req.body;

    const expenseTitle = (title || description || '').trim();
    if (!expenseTitle) {
      return sendResponse(res, 400, false, 'Expense title is required');
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return sendResponse(res, 400, false, 'Total expense amount must be greater than 0');
    }
    const roundedAmount = fromCents(toCents(numericAmount));

    const group = await Group.findById(groupId);
    if (!group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const groupMemberIds = group.members.map((m) => m.user.toString());

    // 1. Ensure authenticated user is a member of this group
    if (!groupMemberIds.includes(req.user._id.toString())) {
      return sendResponse(
        res,
        403,
        false,
        'Access denied. Only group members can add expenses.'
      );
    }

    // 2. Ensure payer belongs to the group
    const payerId = (paidBy || req.user._id).toString();
    if (!groupMemberIds.includes(payerId)) {
      return sendResponse(
        res,
        400,
        false,
        'The selected payer must be a member of this group'
      );
    }

    // 3. Determine and validate participants belong to the group
    const rawSplits = customSplitsInput || customSplits || [];
    let selectedParticipantIds;

    if (Array.isArray(participants) && participants.length > 0) {
      selectedParticipantIds = [...new Set(participants.map((p) => p.toString()))];
    } else if (splitType !== SPLIT_TYPES.EQUAL && rawSplits.length > 0) {
      selectedParticipantIds = [...new Set(rawSplits.map((s) => s.user.toString()))];
    } else {
      selectedParticipantIds = groupMemberIds;
    }

    if (selectedParticipantIds.length === 0) {
      return sendResponse(res, 400, false, 'At least one participant must be selected');
    }

    const invalidParticipants = selectedParticipantIds.filter(
      (id) => !groupMemberIds.includes(id)
    );
    if (invalidParticipants.length > 0) {
      return sendResponse(
        res,
        400,
        false,
        'All selected participants must belong to the group'
      );
    }

    // Also validate any user IDs inside customSplits belong to group
    if (rawSplits.length > 0) {
      const invalidSplitUsers = rawSplits.filter(
        (s) => !groupMemberIds.includes(s.user.toString())
      );
      if (invalidSplitUsers.length > 0) {
        return sendResponse(
          res,
          400,
          false,
          'All split entries must belong to group members'
        );
      }
    }

    // 4. Calculate & validate splits in integer cents
    const calculatedSplits = calculateSplits(
      roundedAmount,
      selectedParticipantIds,
      splitType,
      rawSplits
    );

    const expense = await Expense.create({
      group: groupId,
      title: expenseTitle,
      description: title && description ? description.trim() : '',
      amount: roundedAmount,
      currency: currency || group.currency || 'USD',
      paidBy: payerId,
      participants: selectedParticipantIds,
      category: category || 'other',
      splitType,
      splits: calculatedSplits,
      createdBy: req.user._id,
      date: date ? new Date(date) : new Date(),
    });

    await expense.populate([
      { path: 'paidBy', select: 'name email avatar' },
      { path: 'participants', select: 'name email avatar' },
      { path: 'splits.user', select: 'name email avatar' },
      { path: 'createdBy', select: 'name email' },
    ]);

    return sendResponse(res, 201, true, 'Expense added successfully', expense);
  } catch (error) {
    if (error.statusCode) {
      return sendResponse(res, error.statusCode, false, error.message);
    }
    next(error);
  }
};

/**
 * Get expenses for a specific group
 * GET /api/expenses/group/:groupId
 */
const getGroupExpenses = async (req, res, next) => {
  try {
    const group = await Group.findById(req.params.groupId);
    if (!group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const isMember = group.members.some(
      (m) => m.user.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return sendResponse(res, 403, false, 'Access denied. Only group members can view group expenses.');
    }

    const expenses = await Expense.find({ group: req.params.groupId })
      .populate('paidBy', 'name email avatar')
      .populate('splits.user', 'name email')
      .sort({ date: -1 });

    return sendResponse(res, 200, true, 'Group expenses retrieved', expenses);
  } catch (error) {
    next(error);
  }
};

/**
 * Get single expense details
 * GET /api/expenses/:id
 */
const getExpenseById = async (req, res, next) => {
  try {
    const expense = await Expense.findById(req.params.id)
      .populate('paidBy', 'name email avatar')
      .populate('splits.user', 'name email');

    if (!expense) {
      return sendResponse(res, 404, false, 'Expense not found');
    }

    return sendResponse(res, 200, true, 'Expense details retrieved', expense);
  } catch (error) {
    next(error);
  }
};

/**
 * Delete an expense
 * DELETE /api/expenses/:id
 */
const deleteExpense = async (req, res, next) => {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return sendResponse(res, 404, false, 'Expense not found');
    }

    await expense.deleteOne();
    return sendResponse(res, 200, true, 'Expense deleted successfully');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createExpense,
  getGroupExpenses,
  getExpenseById,
  deleteExpense,
};
