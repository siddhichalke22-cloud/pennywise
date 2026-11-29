const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const { calculateGroupBalances } = require('../services/splitCalculationService');
const { GROUP_CATEGORIES } = require('../utils/constants');
const { sendResponse } = require('../utils/apiResponse');

/**
 * Create a new expense-sharing group
 * POST /api/groups (Protected)
 */
const createGroup = async (req, res, next) => {
  try {
    const { name, description, category, currency } = req.body;

    const normalizedCategory =
      category && Object.values(GROUP_CATEGORIES).includes(category.toLowerCase())
        ? category.toLowerCase()
        : GROUP_CATEGORIES.OTHER;

    // Create group with authenticated user as creator and first admin member
    const group = await Group.create({
      name: name.trim(),
      description: description ? description.trim() : '',
      category: normalizedCategory,
      currency: currency || 'USD',
      createdBy: req.user._id,
      members: [{ user: req.user._id, role: 'admin' }],
    });

    // Populate creator and member details for immediate frontend display
    await group.populate([
      { path: 'createdBy', select: 'name email avatar' },
      { path: 'members.user', select: 'name email avatar' },
    ]);

    return sendResponse(res, 201, true, 'Group created successfully', group);
  } catch (error) {
    next(error);
  }
};

/**
 * Get all groups belonging to the logged-in user
 * GET /api/groups (Protected)
 */
const getUserGroups = async (req, res, next) => {
  try {
    const groups = await Group.find({ 'members.user': req.user._id })
      .populate('createdBy', 'name email avatar')
      .populate('members.user', 'name email avatar')
      .sort({ createdAt: -1 });

    return sendResponse(res, 200, true, 'Groups retrieved successfully', groups);
  } catch (error) {
    next(error);
  }
};

/**
 * Get single group details including members, total expenses,
 * individual member balances, and recent expense activity
 * GET /api/groups/:id (Protected - Group Members Only)
 */
const getGroupById = async (req, res, next) => {
  try {
    const group = await Group.findById(req.params.id)
      .populate('members.user', 'name email avatar')
      .populate('createdBy', 'name email avatar');

    if (!group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const isMember = group.members.some(
      (m) => m.user && m.user._id.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return sendResponse(res, 403, false, 'Access denied. Only group members can view this group.');
    }

    const [expenses, settlements] = await Promise.all([
      Expense.find({ group: group._id })
        .populate('paidBy', 'name email avatar')
        .populate('splits.user', 'name email avatar')
        .sort({ date: -1 }),
      Settlement.find({ group: group._id }),
    ]);

    const totalExpenses = Math.round(
      expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0) * 100
    ) / 100;

    // Normalize populated user refs to IDs for balance calculation
    const normalizedExpenses = expenses.map((exp) => ({
      amount: exp.amount,
      paidBy: exp.paidBy?._id || exp.paidBy,
      splits: (exp.splits || []).map((s) => ({
        user: s.user?._id || s.user,
        amount: s.amount,
      })),
    }));

    const rawBalances = calculateGroupBalances(normalizedExpenses, settlements);

    const memberBalances = group.members.map((m) => {
      const uid = m.user._id.toString();
      const netBalance = Math.round((rawBalances[uid] || 0) * 100) / 100;
      return {
        user: m.user,
        role: m.role,
        joinedAt: m.joinedAt,
        netBalance,
      };
    });

    return sendResponse(res, 200, true, 'Group details retrieved', {
      group,
      totalExpenses,
      memberBalances,
      recentExpenses: expenses.slice(0, 20),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Add a member to a group
 * POST /api/groups/:id/members (Protected)
 */
const addMember = async (req, res, next) => {
  try {
    const { userId } = req.body;
    const group = await Group.findById(req.params.id);

    if (!group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const alreadyMember = group.members.some((m) => m.user.toString() === userId);
    if (alreadyMember) {
      return sendResponse(res, 400, false, 'User is already a member of this group');
    }

    group.members.push({ user: userId, role: 'member' });
    await group.save();
    await group.populate('members.user', 'name email avatar');

    return sendResponse(res, 200, true, 'Member added to group', group);
  } catch (error) {
    next(error);
  }
};

/**
 * Validate a group join code (Public - returns non-sensitive group preview)
 * GET /api/groups/validate-code/:joinCode
 */
const validateJoinCode = async (req, res, next) => {
  try {
    const rawCode = req.params.joinCode || '';
    const joinCode = rawCode.trim().toUpperCase();

    if (!joinCode || joinCode.length < 6) {
      return sendResponse(res, 400, false, 'Please enter a valid 6-character join code');
    }

    const group = await Group.findOne({ joinCode }).select('name category members joinCode');
    if (!group) {
      return sendResponse(res, 404, false, 'Invalid join code. No group found with that code.');
    }

    return sendResponse(res, 200, true, 'Valid join code', {
      name: group.name,
      category: group.category,
      membersCount: group.members.length,
      joinCode: group.joinCode,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Join an existing group using its short join code
 * POST /api/groups/join (Protected)
 */
const joinGroupByCode = async (req, res, next) => {
  try {
    const joinCode = req.body.joinCode.trim().toUpperCase();
    const group = await Group.findOne({ joinCode });

    if (!group) {
      return sendResponse(res, 404, false, 'Invalid join code. No group found with that code.');
    }

    const alreadyMember = group.members.some(
      (m) => m.user.toString() === req.user._id.toString()
    );
    if (alreadyMember) {
      return sendResponse(res, 400, false, 'You are already a member of this group.');
    }

    group.members.push({ user: req.user._id, role: 'member' });
    await group.save();

    await group.populate([
      { path: 'createdBy', select: 'name email avatar' },
      { path: 'members.user', select: 'name email avatar' },
    ]);

    return sendResponse(res, 200, true, `Successfully joined "${group.name}"!`, group);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createGroup,
  getUserGroups,
  getGroupById,
  addMember,
  validateJoinCode,
  joinGroupByCode,
};
