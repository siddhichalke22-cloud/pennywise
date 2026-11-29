const User = require('../models/User');
const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const Notification = require('../models/Notification');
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
 * View detailed user profile and user statistics
 * GET /api/users/profile (Protected)
 */
const getUserProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return sendResponse(res, 404, false, 'User not found');
    }

    const [groupsCount, expensesCount, settlementsCount] = await Promise.all([
      Group.countDocuments({ 'members.user': req.user._id }),
      Expense.countDocuments({ paidBy: req.user._id }),
      Settlement.countDocuments({
        $or: [{ payer: req.user._id }, { payee: req.user._id }],
        status: 'completed',
      }),
    ]);

    return sendResponse(res, 200, true, 'User profile retrieved', {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        defaultCurrency: user.defaultCurrency || 'USD',
        createdAt: user.createdAt,
      },
      stats: {
        groupsCount,
        expensesCount,
        settlementsCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update user name and profile information
 * PUT /api/users/profile (Protected)
 */
const updateProfile = async (req, res, next) => {
  try {
    const { name, defaultCurrency, avatar } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return sendResponse(res, 404, false, 'User not found');
    }

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2) {
        return sendResponse(res, 400, false, 'Name must be at least 2 characters long');
      }
      user.name = name.trim();
    }

    if (defaultCurrency !== undefined) {
      const validCurrencies = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD'];
      if (typeof defaultCurrency !== 'string') {
        return sendResponse(res, 400, false, 'Currency code must be a valid string');
      }
      const curr = defaultCurrency.trim().toUpperCase();
      if (!validCurrencies.includes(curr)) {
        return sendResponse(
          res,
          400,
          false,
          `Invalid currency code. Supported: ${validCurrencies.join(', ')}`
        );
      }
      user.defaultCurrency = curr;
    }

    if (avatar !== undefined) {
      user.avatar = typeof avatar === 'string' ? avatar.trim() : '';
    }

    await user.save();

    return sendResponse(res, 200, true, 'Profile updated successfully', {
      _id: user._id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      defaultCurrency: user.defaultCurrency,
      createdAt: user.createdAt,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Securely change user password
 * PUT /api/users/password (Protected)
 */
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return sendResponse(
        res,
        400,
        false,
        'Both current password and new password are required'
      );
    }

    if (newPassword.length < 6) {
      return sendResponse(
        res,
        400,
        false,
        'New password must be at least 6 characters long'
      );
    }

    if (currentPassword === newPassword) {
      return sendResponse(
        res,
        400,
        false,
        'New password must be different from current password'
      );
    }

    // Must explicitly select password because select: false in User schema
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return sendResponse(res, 404, false, 'User not found');
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return sendResponse(res, 400, false, 'Current password is incorrect');
    }

    user.password = newPassword;
    await user.save(); // Triggers bcrypt pre-save hash middleware

    return sendResponse(res, 200, true, 'Password changed successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * View joined groups for the authenticated user
 * GET /api/users/groups (Protected)
 */
const getJoinedGroups = async (req, res, next) => {
  try {
    const groups = await Group.find({ 'members.user': req.user._id })
      .populate('createdBy', 'name email avatar')
      .populate('members.user', 'name email avatar')
      .sort({ updatedAt: -1, createdAt: -1 });

    const formattedGroups = groups.map((g) => {
      const myMembership = g.members.find(
        (m) => (m.user?._id || m.user || '').toString() === req.user._id.toString()
      );
      return {
        _id: g._id,
        name: g.name,
        description: g.description,
        currency: g.currency,
        joinCode: g.joinCode,
        memberCount: g.members.length,
        role: myMembership?.role || 'member',
        createdAt: g.createdAt,
        updatedAt: g.updatedAt,
      };
    });

    return sendResponse(res, 200, true, 'Joined groups retrieved', formattedGroups);
  } catch (error) {
    next(error);
  }
};

/**
 * Search users by name or email
 * GET /api/users/search?q=query (Protected)
 */
const searchUsers = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || typeof q !== 'string' || q.trim() === '') {
      return sendResponse(res, 200, true, 'No search term provided', []);
    }

    const escapedQuery = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const users = await User.find({
      $and: [
        { _id: { $ne: req.user._id } },
        {
          $or: [
            { name: { $regex: escapedQuery, $options: 'i' } },
            { email: { $regex: escapedQuery, $options: 'i' } },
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
 * Permanently delete user account with password confirmation
 * DELETE /api/users/account (Protected)
 */
const deleteAccount = async (req, res, next) => {
  try {
    const { password } = req.body;

    if (!password) {
      return sendResponse(
        res,
        400,
        false,
        'Password confirmation is required to delete your account'
      );
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return sendResponse(res, 404, false, 'User not found');
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return sendResponse(
        res,
        400,
        false,
        'Incorrect password. Account deletion cancelled.'
      );
    }

    const userId = req.user._id;

    // 1. Remove user from all groups they joined
    await Group.updateMany(
      { 'members.user': userId },
      { $pull: { members: { user: userId } } }
    );

    // 2. Remove all notifications for/from user
    await Notification.deleteMany({
      $or: [{ recipient: userId }, { sender: userId }],
    });

    // 3. Delete user document
    await User.findByIdAndDelete(userId);

    return sendResponse(res, 200, true, 'Account successfully deleted');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardSummary,
  getUserProfile,
  updateProfile,
  changePassword,
  getJoinedGroups,
  searchUsers,
  deleteAccount,
};
