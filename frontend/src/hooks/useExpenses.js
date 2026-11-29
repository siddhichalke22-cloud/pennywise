import { useState, useCallback } from 'react';
import { expenseApi } from '../services/api/expenseApi';

/**
 * Custom hook for paginated & filterable group expense history
 */
export const useExpenses = (groupId) => {
  const [expenses, setExpenses] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
    hasMore: false,
  });
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const fetchExpenses = useCallback(
    async ({ page = 1, limit = 15, paidBy, startDate, endDate, append = false } = {}) => {
      if (!groupId) return;

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const params = { page, limit };
        if (paidBy) params.paidBy = paidBy;
        if (startDate) params.startDate = startDate;
        if (endDate) params.endDate = endDate;

        const res = await expenseApi.getGroupExpenses(groupId, params);
        const fetchedExpenses = res.data?.expenses || (Array.isArray(res.data) ? res.data : []);
        const paginationMeta = res.data?.pagination || {
          total: fetchedExpenses.length,
          page,
          limit,
          totalPages: 1,
          hasMore: false,
        };

        setExpenses((prev) => (append ? [...prev, ...fetchedExpenses] : fetchedExpenses));
        setPagination(paginationMeta);
      } catch (err) {
        setError(err.message || 'Failed to fetch expense history.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [groupId]
  );

  const addExpense = async (data) => {
    const res = await expenseApi.createExpense(groupId, data);
    if (res.data) {
      setExpenses((prev) => [res.data, ...prev]);
    }
    return res.data;
  };

  const removeExpense = async (expenseId) => {
    await expenseApi.deleteExpense(expenseId);
    setExpenses((prev) => prev.filter((item) => (item._id || item.id) !== expenseId));
  };

  return {
    expenses,
    pagination,
    loading,
    loadingMore,
    error,
    fetchExpenses,
    addExpense,
    removeExpense,
  };
};

export default useExpenses;
