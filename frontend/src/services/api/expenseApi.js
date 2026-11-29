import apiClient from './apiClient';

export const expenseApi = {
  createExpense: (groupId, data) =>
    apiClient.post(`/groups/${groupId}/expenses`, data),
  getGroupExpenses: (groupId, params = {}) =>
    apiClient.get(`/groups/${groupId}/expenses`, { params }),
  getExpenseById: (expenseId) => apiClient.get(`/expenses/${expenseId}`),
  updateExpense: (expenseId, data) =>
    apiClient.put(`/expenses/${expenseId}`, data),
  deleteExpense: (expenseId) => apiClient.delete(`/expenses/${expenseId}`),
};

export default expenseApi;
