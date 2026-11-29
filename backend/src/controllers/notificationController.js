const Notification = require('../models/Notification');
const User = require('../models/User');
const Group = require('../models/Group');
const {
  createAndSendNotifications,
  NOTIFICATION_TYPES,
} = require('../services/notificationService');
const { sendResponse } = require('../utils/apiResponse');

/**
 * Get notification history strictly for the logged-in user (newest first)
 * GET /api/notifications (Protected)
 */
const getMyNotifications = async (req, res, next) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipient: req.user._id })
        .populate('sender', 'name email avatar')
        .populate('group', 'name')
        .sort({ createdAt: -1 })
        .limit(50),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
    ]);

    return sendResponse(res, 200, true, 'Notifications retrieved', {
      notifications,
      unreadCount,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Mark a single notification as read (only if owned by the authenticated user)
 * PATCH /api/notifications/:id/read (Protected)
 */
const markNotificationAsRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      recipient: req.user._id,
    });

    if (!notification) {
      return sendResponse(res, 404, false, 'Notification not found');
    }

    if (!notification.isRead) {
      notification.isRead = true;
      notification.readAt = new Date();
      await notification.save();
    }

    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    return sendResponse(res, 200, true, 'Notification marked as read', {
      notification,
      unreadCount,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Mark all notifications for the logged-in user as read
 * PATCH /api/notifications/read-all (Protected)
 */
const markAllNotificationsAsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );

    return sendResponse(res, 200, true, 'All notifications marked as read', {
      unreadCount: 0,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Register device Expo push token for the authenticated user
 * POST /api/notifications/push-token (Protected)
 */
const registerPushToken = async (req, res, next) => {
  try {
    const { expoPushToken } = req.body;
    if (!expoPushToken || typeof expoPushToken !== 'string') {
      return sendResponse(res, 400, false, 'Valid Expo push token is required');
    }

    await User.findByIdAndUpdate(req.user._id, {
      $addToSet: { expoPushTokens: expoPushToken.trim() },
    });

    return sendResponse(res, 200, true, 'Push token registered');
  } catch (error) {
    next(error);
  }
};

/**
 * Unregister device Expo push token on logout
 * DELETE /api/notifications/push-token (Protected)
 */
const unregisterPushToken = async (req, res, next) => {
  try {
    const { expoPushToken } = req.body || {};
    if (expoPushToken) {
      await User.findByIdAndUpdate(req.user._id, {
        $pull: { expoPushTokens: expoPushToken.trim() },
      });
    }
    return sendResponse(res, 200, true, 'Push token unregistered');
  } catch (error) {
    next(error);
  }
};

/**
 * Send a payment reminder notification to a group debtor
 * POST /api/notifications/reminders (Protected)
 */
const sendPaymentReminder = async (req, res, next) => {
  try {
    const { groupId, recipientId, amount } = req.body;
    if (!groupId || !recipientId || !amount) {
      return sendResponse(
        res,
        400,
        false,
        'Group ID, recipient ID, and amount are required'
      );
    }

    const group = await Group.findById(groupId);
    if (!group) {
      return sendResponse(res, 404, false, 'Group not found');
    }

    const memberIds = group.members.map((m) => m.user.toString());
    if (
      !memberIds.includes(req.user._id.toString()) ||
      !memberIds.includes(recipientId.toString())
    ) {
      return sendResponse(
        res,
        403,
        false,
        'Both sender and recipient must belong to the group'
      );
    }

    const currency = group.currency || 'USD';
    await createAndSendNotifications({
      recipientIds: [recipientId],
      senderId: req.user._id,
      groupId: group._id,
      type: NOTIFICATION_TYPES.REMINDER,
      title: `Payment reminder in ${group.name}`,
      message: `${req.user.name} sent a reminder to settle ${currency} ${Number(
        amount
      ).toFixed(2)}.`,
      data: {
        groupId: group._id.toString(),
        screen: 'SettleUp',
      },
    });

    return sendResponse(res, 201, true, 'Payment reminder sent!');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  registerPushToken,
  unregisterPushToken,
  sendPaymentReminder,
};
