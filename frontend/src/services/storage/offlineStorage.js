import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_PREFIX = '@pennywise_offline_';

const buildKey = (entity, id = '') => `${CACHE_PREFIX}${entity}${id ? `_${id}` : ''}`;

/**
 * Universal safe helper to persist data with ISO timestamp
 */
const setCacheItem = async (key, data) => {
  if (data === undefined || data === null) return;
  try {
    const payload = {
      data,
      lastSynchronized: new Date().toISOString(),
    };
    await AsyncStorage.setItem(key, JSON.stringify(payload));
  } catch (error) {
    console.warn(`[OfflineStorage] Failed to cache key "${key}":`, error.message);
  }
};

/**
 * Universal safe helper to retrieve cached data with its sync timestamp
 */
const getCacheItem = async (key) => {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (error) {
    console.warn(`[OfflineStorage] Failed to read cached key "${key}":`, error.message);
    return null;
  }
};

export const offlineStorage = {
  // 1. Groups List
  saveGroups: (groups) => setCacheItem(buildKey('groups'), groups),
  getGroups: () => getCacheItem(buildKey('groups')),

  // 2. Individual Group Information
  saveGroupDetail: (groupId, group) => setCacheItem(buildKey('group_detail', groupId), group),
  getGroupDetail: (groupId) => getCacheItem(buildKey('group_detail', groupId)),

  // 3. Expense History per Group
  saveExpenses: (groupId, expenses) => setCacheItem(buildKey('expenses', groupId), expenses),
  getExpenses: (groupId) => getCacheItem(buildKey('expenses', groupId)),

  // 4. Member Balances per Group
  saveBalances: (groupId, balances) => setCacheItem(buildKey('balances', groupId), balances),
  getBalances: (groupId) => getCacheItem(buildKey('balances', groupId)),

  // 5. Settlement Plan (Suggested Payments)
  saveSettlementPlan: (groupId, plan) => setCacheItem(buildKey('settlement_plan', groupId), plan),
  getSettlementPlan: (groupId) => getCacheItem(buildKey('settlement_plan', groupId)),

  // 6. Settlement History
  saveSettlements: (groupId, settlements) =>
    setCacheItem(buildKey('settlements', groupId), settlements),
  getSettlements: (groupId) => getCacheItem(buildKey('settlements', groupId)),

  // 7. Home Dashboard Aggregation
  saveDashboard: (dashboard) => setCacheItem(buildKey('dashboard'), dashboard),
  getDashboard: () => getCacheItem(buildKey('dashboard')),

  // Clear all offline cached data (e.g. on logout or user switch)
  clearOfflineCache: async () => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter((k) => k.startsWith(CACHE_PREFIX));
      if (cacheKeys.length > 0) {
        await AsyncStorage.multiRemove(cacheKeys);
      }
    } catch (error) {
      console.warn('[OfflineStorage] Error clearing cache:', error.message);
    }
  },
};

export default offlineStorage;
