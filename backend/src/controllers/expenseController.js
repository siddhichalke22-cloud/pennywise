const Expense = require('../models/Expense');
const Group = require('../models/Group');
const { SPLIT_TYPES } = require('../utils/constants');
const {
  calculateSplits,
  recalculateGroupBalancesFromDB,
  toCents,
  fromCents,
} = require('../services/splitCalculationService');
const {
  notifyExpenseAdded,
  notifyExpenseUpdated,
  notifyExpenseDeleted,
} = require('../services/notificationService');
const { sendResponse } = require('../utils/apiResponse');

/**
 * Checks whether a user is a group member and authorized to edit/delete an expense
 * Authorized users: expense creator, expense payer, or group admin
 */
const checkExpenseModifyPermission = (expense, group, userId) => {
  const uid = userId.toString();
  const memberRecord = (group.members || []).find(
    (m) => m.user.toString() === uid
  );

  if (!memberRecord) {
    return { allowed: false, message: 'Access denied. You do not belong to this group.' };
  }

  const isCreator = expense.createdBy && expense.createdBy.toString() === uid;
  const isPayer = expense.paidBy && expense.paidBy.toString() === uid;
  const isAdmin = memberRecord.role === 'admin';

  if (!isCreator && !isPayer && !isAdmin) {
    return {
      allowed: false,
      message: 'Not authorized. Only the expense creator, payer, or a group admin can modify this expense.',
    };
  }

  return { allowed: true };
};

/**
 * Validates and builds expense payload against group membership & integer-cent splits
 */
const prepareValidatedExpenseFields = (body, group, fallbackUserId) => {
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
  } = body;

  const expenseTitle = (title || description || '').trim();
  if (!expenseTitle) {
    const err = new Error('Expense title is required');
    err.statusCode = 400;
    throw err;
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    const err = new Error('Total expense amount must be greater than 0');
    err.statusCode = 400;
    throw err;
  }
  const roundedAmount = fromCents(toCents(numericAmount));

  const groupMemberIds = group.members.map((m) => m.user.toString());

  const payerId = (paidBy || fallbackUserId).toString();
  if (!groupMemberIds.includes(payerId)) {
    const err = new Error('The selected payer must be a member of this group');
    err.statusCode = 400;
    throw err;
  }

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
    const err = new Error('At least one participant must be selected');
    err.statusCode = 400;
    throw err;
  }

  const invalidParticipants = selectedParticipantIds.filter(
    (id) => !groupMemberIds.includes(id)
  );
  if (invalidParticipants.length > 0) {
    const err = new Error('All selected participants must belong to the group');
    err.statusCode = 400;
    throw err;
  }

  if (rawSplits.length > 0) {
    const invalidSplitUsers = rawSplits.filter(
      (s) => !groupMemberIds.includes(s.user.toString())
    );
    if (invalidSplitUsers.length > 0) {
      const err = new Error('All split entries must belong to group members');
      err.statusCode = 400;
      throw err;
    }
  }

  const calculatedSplits = calculateSplits(
    roundedAmount,
    selectedParticipantIds,
    splitType,
    rawSplits
  );

  return {
    title: expenseTitle,
    description: title && description ? description.trim() : '',
    amount: roundedAmount,
    currency: currency || group.currency || 'USD',
    paidBy: payerId,
    participants: selectedParticipantIds,
    category: category || 'other',
    splitType,
    splits: calculatedSplits,
    date: date ? new Date(date) : new Date(),
  };
};

/**
 * Add a new expense inside a group
 * POST /api/groups/:groupId/expenses (and POST /api/expenses)
 */
const createExpense = async (req, res, next) => {
  try {
    const groupId = req.params.groupId || req.body.groupId;

    const group = await Group.findById(groupId);
    if (!group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const groupMemberIds = group.members.map((m) => m.user.toString());
    if (!groupMemberIds.includes(req.user._id.toString())) {
      return sendResponse(
        res,
        403,
        false,
        'Access denied. Only group members can add expenses.'
      );
    }

    const validatedFields = prepareValidatedExpenseFields(
      req.body,
      group,
      req.user._id
    );

    const expense = await Expense.create({
      group: groupId,
      ...validatedFields,
      createdBy: req.user._id,
    });

    // Always recalculate group balances server-side from DB records
    const { totalExpenses, balances } = await recalculateGroupBalancesFromDB(groupId);

    await expense.populate([
      { path: 'paidBy', select: 'name email avatar' },
      { path: 'participants', select: 'name email avatar' },
      { path: 'splits.user', select: 'name email avatar' },
      { path: 'createdBy', select: 'name email' },
    ]);

    await notifyExpenseAdded(group, expense, req.user);

    return sendResponse(res, 201, true, 'Expense added successfully', {
      ...expense.toObject(),
      groupSummary: { totalExpenses, balances },
    });
  } catch (error) {
    if (error.statusCode) {
      return sendResponse(res, error.statusCode, false, error.message);
    }
    next(error);
  }
};

/**
 * Get paginated & filterable expenses for a specific group (newest first)
 * GET /api/groups/:groupId/expenses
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
 * Get single expense details
 * GET /api/expenses/:expenseId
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
 * Update an existing expense and recalculate group balances server-side
 * PUT /api/expenses/:expenseId
 */
const updateExpense = async (req, res, next) => {
  try {
    const expenseId = req.params.expenseId || req.params.id;
    const expense = await Expense.findById(expenseId);

    if (!expense) {
      return sendResponse(res, 404, false, 'Expense not found');
    }

    const group = await Group.findById(expense.group);
    if (!group) {
      return sendResponse(res, 404, false, 'Associated group not found');
    }

    const permission = checkExpenseModifyPermission(expense, group, req.user._id);
    if (!permission.allowed) {
      return sendResponse(res, 403, false, permission.message);
    }

    const validatedFields = prepareValidatedExpenseFields(
      req.body,
      group,
      expense.paidBy
    );

    expense.title = validatedFields.title;
    expense.description = validatedFields.description;
    expense.amount = validatedFields.amount;
    expense.currency = validatedFields.currency;
    expense.paidBy = validatedFields.paidBy;
    expense.participants = validatedFields.participants;
    expense.category = validatedFields.category;
    expense.splitType = validatedFields.splitType;
    expense.splits = validatedFields.splits;
    expense.date = validatedFields.date;

    await expense.save();

    // Always recalculate group balances server-side after update
    const { totalExpenses, balances } = await recalculateGroupBalancesFromDB(group._id);

    await expense.populate([
      { path: 'group', select: 'name currency members' },
      { path: 'paidBy', select: 'name email avatar' },
      { path: 'participants', select: 'name email avatar' },
      { path: 'splits.user', select: 'name email avatar' },
      { path: 'createdBy', select: 'name email' },
    ]);

    await notifyExpenseUpdated(group, expense, req.user);

    return sendResponse(res, 200, true, 'Expense updated successfully', {
      ...expense.toObject(),
      groupSummary: { totalExpenses, balances },
    });
  } catch (error) {
    if (error.statusCode) {
      return sendResponse(res, error.statusCode, false, error.message);
    }
    next(error);
  }
};

/**
 * Delete an expense and recalculate group balances server-side
 * DELETE /api/expenses/:expenseId
 */
const deleteExpense = async (req, res, next) => {
  try {
    const expenseId = req.params.expenseId || req.params.id;
    const expense = await Expense.findById(expenseId);

    if (!expense) {
      return sendResponse(res, 404, false, 'Expense not found');
    }

    const group = await Group.findById(expense.group);
    if (!group) {
      return sendResponse(res, 404, false, 'Associated group not found');
    }

    const permission = checkExpenseModifyPermission(expense, group, req.user._id);
    if (!permission.allowed) {
      return sendResponse(res, 403, false, permission.message);
    }

    const deletedTitle = expense.title || expense.description || 'Expense';
    const deletedAmount = expense.amount;
    const deletedCurrency = expense.currency;

    await expense.deleteOne();

    // Always recalculate group balances server-side after deletion
    const { totalExpenses, balances } = await recalculateGroupBalancesFromDB(group._id);

    await notifyExpenseDeleted(group, deletedTitle, deletedAmount, deletedCurrency, req.user);

    return sendResponse(res, 200, true, 'Expense deleted successfully', {
      deletedExpenseId: expenseId,
      groupSummary: { totalExpenses, balances },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createExpense,
  getGroupExpenses,
  getExpenseById,
  updateExpense,
  deleteExpense,
};
