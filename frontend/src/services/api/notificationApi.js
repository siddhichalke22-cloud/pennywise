import apiClient from './apiClient';

export const notificationApi = {
  /**
   * Fetch current user's notification history and unread count
   * GET /api/notifications
   */
  getNotifications: () => apiClient.get('/notifications'),

  /**
   * Mark a single notification as read
   * PATCH /api/notifications/:id/read
   */
  markAsRead: (id) => apiClient.patch(`/notifications/${id}/read`),

  /**
   * Mark all notifications as read
   * PATCH /api/notifications/read-all
   */
  markAllAsRead: () => apiClient.patch('/notifications/read-all'),

  /**
   * Register Expo Push Token on the backend
   * POST /api/notifications/push-token
   */
  registerPushToken: (expoPushToken) =>
    apiClient.post('/notifications/push-token', { expoPushToken }),

  /**
   * Unregister Expo Push Token
   * DELETE /api/notifications/push-token
   */
  unregisterPushToken: (expoPushToken) =>
    apiClient.delete('/notifications/push-token', { data: { expoPushToken } }),

  /**
   * Send a payment reminder to a group member
   * POST /api/notifications/reminders
   */
  sendPaymentReminder: (groupId, recipientId, amount) =>
    apiClient.post('/notifications/reminders', {
      groupId,
      recipientId,
      amount,
    }),
};

export default notificationApi;
