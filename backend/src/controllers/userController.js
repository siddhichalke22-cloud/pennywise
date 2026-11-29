const User = require('../models/User');
const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const { buildUserDashboardSummary } = require('../services/balanceService');
const { sendResponse } = require('../utils/apiResponse');

/**
 * Get aggregated Home Dashboard summary for the authenticated user
 * GET /api/users/dashboard (Protected)
 */
const getDashboardSummary = async (req, res, next) => {
  try {
    const groups = await Group.find({ 'members.user': req.user._id })
      .populate('createdBy', 'name email avatar')
      .populate('members.user', 'name email avatar')
      .sort({ updatedAt: -1, createdAt: -1 });

    const groupIds = groups.map((g) => g._id);

    const [expenses, settlements] = await Promise.all([
      Expense.find({ group: { $in: groupIds } })
        .populate('group', 'name currency')
        .populate('paidBy', 'name email avatar')
        .populate('splits.user', 'name email avatar')
        .sort({ date: -1, createdAt: -1 }),
      Settlement.find({ group: { $in: groupIds }, status: 'completed' })
        .populate('group', 'name currency')
        .populate('payer', 'name email avatar')
        .populate('payee', 'name email avatar')
        .sort({ date: -1, settledAt: -1, createdAt: -1 }),
    ]);

    const { totalOwed, totalOwe, netBalance, enrichedGroups } =
      buildUserDashboardSummary(req.user._id, groups, expenses, settlements);

    return sendResponse(res, 200, true, 'Dashboard summary retrieved', {
      summary: {
        totalOwed,
        totalOwe,
        netBalance,
        currency: req.user.defaultCurrency || 'USD',
        groupsCount: enrichedGroups.length,
      },
      groups: enrichedGroups,
      recentExpenses: expenses.slice(0, 15),
      recentSettlements: settlements.slice(0, 10),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Search users by name or email
 * GET /api/users/search?q=query
 */
const searchUsers = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim() === '') {
      return sendResponse(res, 200, true, 'No search term provided', []);
    }

    const users = await User.find({
      $and: [
        { _id: { $ne: req.user._id } },
        {
          $or: [
            { name: { $regex: q, $options: 'i' } },
            { email: { $regex: q, $options: 'i' } },
          ],
        },
      ],
    }).select('name email avatar');

    return sendResponse(res, 200, true, 'Users found', users);
  } catch (error) {
    next(error);
  }
};

/**
 * Update user profile
 * PUT /api/users/profile
 */
const updateProfile = async (req, res, next) => {
  try {
    const { name, defaultCurrency, avatar } = req.body;
    const user = await User.findById(req.user._id);

    if (name) user.name = name;
    if (defaultCurrency) user.defaultCurrency = defaultCurrency;
    if (avatar !== undefined) user.avatar = avatar;

    await user.save();
    return sendResponse(res, 200, true, 'Profile updated successfully', user);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardSummary,
  searchUsers,
  updateProfile,
};
