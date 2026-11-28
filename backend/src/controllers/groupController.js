const Group = require('../models/Group');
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
 * Get single group details
 * GET /api/groups/:id (Protected)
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
      (m) => m.user._id.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return sendResponse(res, 403, false, 'You do not have access to this group');
    }

    return sendResponse(res, 200, true, 'Group details retrieved', group);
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

module.exports = {
  createGroup,
  getUserGroups,
  getGroupById,
  addMember,
};
