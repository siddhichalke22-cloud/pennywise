import apiClient from './apiClient';

export const groupApi = {
  getGroups: () => apiClient.get('/groups'),
  getGroupById: (id) => apiClient.get(`/groups/${id}`),
  createGroup: (data) => apiClient.post('/groups', data),
  addMember: (groupId, userId) => apiClient.post(`/groups/${groupId}/members`, { userId }),
  validateJoinCode: (joinCode) =>
    apiClient.get(`/groups/validate-code/${encodeURIComponent(joinCode.trim().toUpperCase())}`),
  joinGroup: (joinCode) =>
    apiClient.post('/groups/join', { joinCode: joinCode.trim().toUpperCase() }),
};

export default groupApi;
