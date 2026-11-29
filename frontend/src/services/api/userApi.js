import apiClient from './apiClient';

export const userApi = {
  /**
   * Get home dashboard summary
   * GET /api/users/dashboard
   */
  getDashboard: () => apiClient.get('/users/dashboard'),

  /**
   * View user profile and account statistics
   * GET /api/users/profile
   */
  getProfile: () => apiClient.get('/users/profile'),

  /**
   * Edit user name, avatar, or default currency
   * PUT /api/users/profile
   */
  updateProfile: (data) => apiClient.put('/users/profile', data),

  /**
   * Securely change user password
   * PUT /api/users/password
   */
  changePassword: ({ currentPassword, newPassword }) =>
    apiClient.put('/users/password', { currentPassword, newPassword }),

  /**
   * View all joined groups
   * GET /api/users/groups
   */
  getJoinedGroups: () => apiClient.get('/users/groups'),

  /**
   * Search users by name or email
   * GET /api/users/search?q=query
   */
  searchUsers: (query) =>
    apiClient.get('/users/search', { params: { q: query } }),

  /**
   * Permanently delete user account with password confirmation
   * DELETE /api/users/account
   */
  deleteAccount: (password) =>
    apiClient.delete('/users/account', { data: { password } }),
};

export default userApi;
