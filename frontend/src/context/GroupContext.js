import React, { createContext, useState, useCallback, useEffect } from 'react';
import { groupApi } from '../services/api/groupApi';
import offlineStorage from '../services/storage/offlineStorage';
import networkService from '../services/network/networkService';

export const GroupContext = createContext(null);

export const GroupProvider = ({ children }) => {
  const [groups, setGroups] = useState([]);
  const [activeGroup, setActiveGroup] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastSynchronized, setLastSynchronized] = useState(null);
  const [isOffline, setIsOffline] = useState(!networkService.isConnected);

  useEffect(() => {
    const unsubscribe = networkService.subscribe((state) => {
      setIsOffline(!state.isConnected);
    });
    return unsubscribe;
  }, []);

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await groupApi.getGroups();
      const fetched = res.data || [];
      setGroups(fetched);
      setLastSynchronized(new Date().toISOString());

      // 10. Refresh cached data after successful API requests
      await offlineStorage.saveGroups(fetched);
    } catch (err) {
      console.log('[GroupContext] Network request failed, attempting offline cache:', err.message);
      // 5. Display cached information when there is no internet connection
      const cached = await offlineStorage.getGroups();
      if (cached && cached.data) {
        setGroups(cached.data);
        setLastSynchronized(cached.lastSynchronized);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const createNewGroup = async (groupData) => {
    const res = await groupApi.createGroup(groupData);
    if (res.data) {
      setGroups((prev) => {
        const nextGroups = [res.data, ...prev];
        offlineStorage.saveGroups(nextGroups);
        return nextGroups;
      });
    }
    return res.data;
  };

  const joinGroupByCode = async (joinCode) => {
    const res = await groupApi.joinGroup(joinCode);
    if (res.data) {
      setGroups((prev) => {
        const exists = prev.some((g) => g._id === res.data._id);
        const nextGroups = exists ? prev : [res.data, ...prev];
        offlineStorage.saveGroups(nextGroups);
        return nextGroups;
      });
    }
    return res;
  };

  return (
    <GroupContext.Provider
      value={{
        groups,
        activeGroup,
        setActiveGroup,
        loading,
        error,
        lastSynchronized,
        isOffline,
        fetchGroups,
        createNewGroup,
        joinGroupByCode,
      }}
    >
      {children}
    </GroupContext.Provider>
  );
};

export default GroupContext;
