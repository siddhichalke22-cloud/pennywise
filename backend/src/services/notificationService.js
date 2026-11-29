const https = require('https');

const NOTIFICATION_TYPES = {
  EXPENSE_ADDED: 'EXPENSE_ADDED',
  EXPENSE_UPDATED: 'EXPENSE_UPDATED',
  EXPENSE_DELETED: 'EXPENSE_DELETED',
  MEMBER_JOINED: 'MEMBER_JOINED',
  SETTLEMENT_RECORDED: 'SETTLEMENT_RECORDED',
  REMINDER: 'REMINDER',
};

/**
 * Pure helper to determine unique target recipients excluding the actor
 * Ensures users never receive notifications for their own actions
 * and notifications are strictly scoped to intended members.
 */
const resolveTargetRecipients = (candidateIds = [], actorId = null) => {
  const actorStr = actorId ? actorId.toString() : null;
  const unique = new Set();

  candidateIds.forEach((id) => {
    if (!id) return;
    const str = (id._id || id.id || id).toString();
    if (!actorStr || str !== actorStr) {
      unique.add(str);
    }
  });

  return [...unique];
};

/**
 * Dispatches push notifications via Expo's Push API without blocking caller
 */
const sendExpoPushNotifications = async (messages = []) => {
  if (!messages.length) return;

  const validMessages = messages.filter(
    (m) =>
      typeof m.to === 'string' &&
      (m.to.startsWith('ExponentPushToken[') || m.to.startsWith('ExpoPushToken['))
  );

  if (!validMessages.length) return;

  const payload = JSON.stringify(validMessages);

  await new Promise((resolve) => {
    const req = https.request(
      {
        hostname: 'exp.host',
        path: '/--/api/v2/push/send',
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 5000,
      },
      (res) => {
        res.on('data', () => {});
        res.on('end', resolve);
      }
    );

    req.on('error', (err) => {
      console.warn('[NotificationService] Expo push dispatch skipped:', err.message);
      resolve();
    });
    req.write(payload);
    req.end();
  });
};

/**
 * Persists notifications in MongoDB for intended recipients and dispatches Expo pushes.
 * All notification creation occurs strictly on the backend.
 */
const createAndSendNotifications = async ({
  recipientIds = [],
  senderId = null,
  groupId = null,
  type,
  title,
  message,
  data = {},
}) => {
  const Notification = require('../models/Notification');
  const User = require('../models/User');

  const targets = resolveTargetRecipients(recipientIds, senderId);
  if (!targets.length) return [];

  const docs = targets.map((recipientId) => ({
    recipient: recipientId,
    sender: senderId || undefined,
    group: groupId || undefined,
    type,
    title,
    message,
    data,
    isRead: false,
  }));

  const created = await Notification.insertMany(docs);

  // Best-effort Expo Push dispatch
  try {
    const recipientUsers = await User.find({
      _id: { $in: targets },
      expoPushTokens: { $exists: true, $ne: [] },
    }).select('expoPushTokens');

    const pushMessages = [];
    recipientUsers.forEach((u) => {
      (u.expoPushTokens || []).forEach((token) => {
        pushMessages.push({
          to: token,
          sound: 'default',
          title,
          body: message,
          data: { ...data, type },
        });
      });
    });

    await sendExpoPushNotifications(pushMessages);
  } catch (pushErr) {
    console.warn('[NotificationService] Push error:', pushErr.message);
  }

  return created;
};

const notifyExpenseAdded = async (group, expense, actorUser) => {
  try {
    const memberIds = (group.members || []).map((m) => m.user?._id || m.user);
    const actorName = actorUser?.name || 'A member';
    const currency = expense.currency || group.currency || 'USD';
    const amountStr = `${currency} ${Number(expense.amount).toFixed(2)}`;

    await createAndSendNotifications({
      recipientIds: memberIds,
      senderId: actorUser?._id,
      groupId: group._id,
      type: NOTIFICATION_TYPES.EXPENSE_ADDED,
      title: `New expense in ${group.name}`,
      message: `${actorName} added "${expense.title}" (${amountStr}).`,
      data: {
        groupId: group._id.toString(),
        expenseId: expense._id.toString(),
        screen: 'ExpenseDetail',
      },
    });
  } catch (err) {
    console.warn('[NotificationService] notifyExpenseAdded error:', err.message);
  }
};

const notifyExpenseUpdated = async (group, expense, actorUser) => {
  try {
    const memberIds = (group.members || []).map((m) => m.user?._id || m.user);
    const actorName = actorUser?.name || 'A member';
    const currency = expense.currency || group.currency || 'USD';
    const amountStr = `${currency} ${Number(expense.amount).toFixed(2)}`;

    await createAndSendNotifications({
      recipientIds: memberIds,
      senderId: actorUser?._id,
      groupId: group._id,
      type: NOTIFICATION_TYPES.EXPENSE_UPDATED,
      title: `Expense updated in ${group.name}`,
      message: `${actorName} updated "${expense.title}" (${amountStr}).`,
      data: {
        groupId: group._id.toString(),
        expenseId: expense._id.toString(),
        screen: 'ExpenseDetail',
      },
    });
  } catch (err) {
    console.warn('[NotificationService] notifyExpenseUpdated error:', err.message);
  }
};

const notifyExpenseDeleted = async (group, expenseTitle, amount, currency, actorUser) => {
  try {
    const memberIds = (group.members || []).map((m) => m.user?._id || m.user);
    const actorName = actorUser?.name || 'A member';
    const amountStr = `${currency || group.currency || 'USD'} ${Number(amount).toFixed(2)}`;

    await createAndSendNotifications({
      recipientIds: memberIds,
      senderId: actorUser?._id,
      groupId: group._id,
      type: NOTIFICATION_TYPES.EXPENSE_DELETED,
      title: `Expense deleted in ${group.name}`,
      message: `${actorName} removed "${expenseTitle}" (${amountStr}).`,
      data: {
        groupId: group._id.toString(),
        screen: 'GroupDetail',
      },
    });
  } catch (err) {
    console.warn('[NotificationService] notifyExpenseDeleted error:', err.message);
  }
};

const notifyMemberJoined = async (group, newMemberUser) => {
  try {
    const memberIds = (group.members || []).map((m) => m.user?._id || m.user);
    const memberName = newMemberUser?.name || 'A new member';

    await createAndSendNotifications({
      recipientIds: memberIds,
      senderId: newMemberUser?._id,
      groupId: group._id,
      type: NOTIFICATION_TYPES.MEMBER_JOINED,
      title: `New member in ${group.name}`,
      message: `${memberName} joined "${group.name}".`,
      data: {
        groupId: group._id.toString(),
        screen: 'GroupDetail',
      },
    });
  } catch (err) {
    console.warn('[NotificationService] notifyMemberJoined error:', err.message);
  }
};

const notifySettlementRecorded = async (group, settlement, payerName, payeeName, actorUser) => {
  try {
    const payerId = (settlement.payer?._id || settlement.payer).toString();
    const payeeId = (settlement.payee?._id || settlement.payee).toString();
    const currency = settlement.currency || group.currency || 'USD';
    const amountStr = `${currency} ${Number(settlement.amount).toFixed(2)}`;

    await createAndSendNotifications({
      recipientIds: [payerId, payeeId],
      senderId: actorUser?._id,
      groupId: group._id,
      type: NOTIFICATION_TYPES.SETTLEMENT_RECORDED,
      title: `Settlement recorded in ${group.name}`,
      message: `${payerName} paid ${payeeName} ${amountStr}.`,
      data: {
        groupId: group._id.toString(),
        settlementId: settlement._id.toString(),
        screen: 'SettleUp',
      },
    });
  } catch (err) {
    console.warn('[NotificationService] notifySettlementRecorded error:', err.message);
  }
};

module.exports = {
  NOTIFICATION_TYPES,
  resolveTargetRecipients,
  createAndSendNotifications,
  notifyExpenseAdded,
  notifyExpenseUpdated,
  notifyExpenseDeleted,
  notifyMemberJoined,
  notifySettlementRecorded,
};
