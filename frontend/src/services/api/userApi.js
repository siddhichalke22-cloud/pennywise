import apiClient from './apiClient';

export const userApi = {
  getDashboard: () => apiClient.get('/users/dashboard'),
  searchUsers: (query) => apiClient.get('/users/search', { params: { q: query } }),
  updateProfile: (data) => apiClient.put('/users/profile', data),
};

export default userApi;
