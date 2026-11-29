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
 * Get paginated & filterable expenses for a specific group (newest first)
 * GET /api/groups/:groupId/expenses (and GET /api/expenses/group/:groupId)
 * Protected - Group Members Only
 */
const getGroupExpenses = async (req, res, next) => {
  try {
    const { groupId } = req.params;
    const { page = 1, limit = 15, paidBy, startDate, endDate } = req.query;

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
        'Access denied. Only group members can view group expenses.'
      );
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));
    const skip = (pageNum - 1) * limitNum;

    const query = { group: groupId };

    if (paidBy && paidBy.trim()) {
      query.paidBy = paidBy.trim();
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        const start = new Date(startDate);
        if (!Number.isNaN(start.getTime())) {
          start.setUTCHours(0, 0, 0, 0);
          query.date.$gte = start;
        }
      }
      if (endDate) {
        const end = new Date(endDate);
        if (!Number.isNaN(end.getTime())) {
          end.setUTCHours(23, 59, 59, 999);
          query.date.$lte = end;
        }
      }
      if (Object.keys(query.date).length === 0) {
        delete query.date;
      }
    }

    const [expenses, total] = await Promise.all([
      Expense.find(query)
        .populate('paidBy', 'name email avatar')
        .populate('participants', 'name email avatar')
        .populate('splits.user', 'name email avatar')
        .populate('createdBy', 'name email')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Expense.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limitNum) || 1;
    const hasMore = pageNum < totalPages;

    return sendResponse(res, 200, true, 'Group expenses retrieved', {
      expenses,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages,
        hasMore,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get single expense details including payer, participants, and member shares
 * GET /api/expenses/:expenseId
 * Protected - Group Members Only
 */
const getExpenseById = async (req, res, next) => {
  try {
    const expenseId = req.params.expenseId || req.params.id;
    const expense = await Expense.findById(expenseId)
      .populate('group', 'name currency members')
      .populate('paidBy', 'name email avatar')
      .populate('participants', 'name email avatar')
      .populate('splits.user', 'name email avatar')
      .populate('createdBy', 'name email');

    if (!expense) {
      return sendResponse(res, 404, false, 'Expense not found');
    }

    const isGroupMember = (expense.group?.members || []).some(
      (m) => m.user.toString() === req.user._id.toString()
    );
    if (!isGroupMember) {
      return sendResponse(
        res,
        403,
        false,
        'Access denied. You can only access expenses belonging to your groups.'
      );
    }

    return sendResponse(res, 200, true, 'Expense details retrieved', expense);
  } catch (error) {
    next(error);
  }
};

/**
 * Delete an expense
 * DELETE /api/expenses/:expenseId
 * Protected - Group Members Only
 */
const deleteExpense = async (req, res, next) => {
  try {
    const expenseId = req.params.expenseId || req.params.id;
    const expense = await Expense.findById(expenseId).populate('group', 'members');

    if (!expense) {
      return sendResponse(res, 404, false, 'Expense not found');
    }

    const isGroupMember = (expense.group?.members || []).some(
      (m) => m.user.toString() === req.user._id.toString()
    );
    if (!isGroupMember) {
      return sendResponse(
        res,
        403,
        false,
        'Access denied. Only group members can delete this expense.'
      );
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
