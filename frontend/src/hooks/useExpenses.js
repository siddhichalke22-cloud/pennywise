import { useState, useCallback } from 'react';
import { expenseApi } from '../services/api/expenseApi';
import offlineStorage from '../services/storage/offlineStorage';
import networkService from '../services/network/networkService';

/**
 * Custom hook for paginated & filterable group expense history with offline caching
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
  const [lastSynchronized, setLastSynchronized] = useState(null);
  const [isFromCache, setIsFromCache] = useState(false);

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
        setIsFromCache(false);
        setLastSynchronized(new Date().toISOString());

        // 10. Refresh cached expenses after successful API response
        if (page === 1 && !paidBy && !startDate && !endDate) {
          await offlineStorage.saveExpenses(groupId, fetchedExpenses);
        }
      } catch (err) {
        console.log('[useExpenses] Request failed, falling back to cache:', err.message);

        // 5. Display cached information when there is no internet connection
        const cached = await offlineStorage.getExpenses(groupId);
        if (cached && cached.data) {
          setExpenses(cached.data);
          setPagination({
            total: cached.data.length,
            page: 1,
            limit: cached.data.length,
            totalPages: 1,
            hasMore: false,
          });
          setIsFromCache(true);
          setLastSynchronized(cached.lastSynchronized);
        } else {
          setError(err.message || 'Failed to fetch expense history.');
        }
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
      setExpenses((prev) => {
        const next = [res.data, ...prev];
        offlineStorage.saveExpenses(groupId, next);
        return next;
      });
    }
    return res.data;
  };

  const removeExpense = async (expenseId) => {
    await expenseApi.deleteExpense(expenseId);
    setExpenses((prev) => {
      const next = prev.filter((item) => (item._id || item.id) !== expenseId);
      offlineStorage.saveExpenses(groupId, next);
      return next;
    });
  };

  return {
    expenses,
    pagination,
    loading,
    loadingMore,
    error,
    lastSynchronized,
    isFromCache,
    fetchExpenses,
    addExpense,
    removeExpense,
  };
};

export default useExpenses;
