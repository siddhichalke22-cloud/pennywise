const Group = require('../models/Group');
const { getGroupBalancesFromDB } = require('../services/balanceService');
const { simplifyGroupDebts } = require('../services/debtSimplificationService');
const { notifyMemberJoined } = require('../services/notificationService');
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
    const result = await getGroupBalancesFromDB(req.params.id);

    if (!result || !result.group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const { group, expenses, totalExpenses, memberBalances } = result;

    const isMember = group.members.some(
      (m) => m.user && m.user._id.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return sendResponse(res, 403, false, 'Access denied. Only group members can view this group.');
    }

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
 * Calculate and return authoritative net balances for every member of a group
 * GET /api/groups/:groupId/balances (Protected - Group Members Only)
 */
const getGroupBalances = async (req, res, next) => {
  try {
    const result = await getGroupBalancesFromDB(req.params.groupId);

    if (!result || !result.group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const { group, totalExpenses, expenseCount, memberBalances } = result;

    const isMember = group.members.some(
      (m) => m.user && m.user._id.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return sendResponse(
        res,
        403,
        false,
        'Access denied. Only group members can view group balances.'
      );
    }

    return sendResponse(res, 200, true, 'Group balances calculated successfully', {
      groupId: group._id,
      groupName: group.name,
      currency: group.currency || 'USD',
      totalExpenses,
      expenseCount,
      memberBalances,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Generate a simplified settlement plan from authoritative server-side balances
 * GET /api/groups/:groupId/settlements (Protected - Group Members Only)
 */
const getGroupSettlementPlan = async (req, res, next) => {
  try {
    const result = await getGroupBalancesFromDB(req.params.groupId);

    if (!result || !result.group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const { group, totalExpenses, memberBalances } = result;

    const isMember = group.members.some(
      (m) => m.user && m.user._id.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return sendResponse(
        res,
        403,
        false,
        'Access denied. Only group members can view settlement plans.'
      );
    }

    const { settlements, totalSettlementAmount, transactionCount } =
      simplifyGroupDebts(memberBalances);

    return sendResponse(res, 200, true, 'Simplified settlement plan generated', {
      groupId: group._id,
      groupName: group.name,
      currency: group.currency || 'USD',
      totalExpenses,
      totalSettlementAmount,
      transactionCount,
      settlements,
      memberBalances,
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

    const callerIsMember = group.members.some(
      (m) => m.user.toString() === req.user._id.toString()
    );
    if (!callerIsMember) {
      return sendResponse(
        res,
        403,
        false,
        'Access denied. Only group members can add new members.'
      );
    }

    const alreadyMember = group.members.some(
      (m) => m.user.toString() === userId.toString()
    );
    if (alreadyMember) {
      return sendResponse(res, 400, false, 'User is already a member of this group');
    }

    group.members.push({ user: userId, role: 'member' });
    await group.save();
    await group.populate('members.user', 'name email avatar');

    const addedMember = group.members.find(
      (m) => m.user && m.user._id.toString() === userId.toString()
    );
    await notifyMemberJoined(group, addedMember?.user || { _id: userId, name: 'A new member' });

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

    await notifyMemberJoined(group, req.user);

    return sendResponse(res, 200, true, `Successfully joined "${group.name}"!`, group);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createGroup,
  getUserGroups,
  getGroupById,
  getGroupBalances,
  getGroupSettlementPlan,
  addMember,
  validateJoinCode,
  joinGroupByCode,
};
