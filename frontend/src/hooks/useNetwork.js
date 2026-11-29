import { useState, useEffect } from 'react';
import networkService from '../services/network/networkService';

/**
 * Custom hook to subscribe to real-time network connectivity
 * Returns: { isConnected, isInternetReachable, isOffline, requireOnline }
 */
export const useNetwork = () => {
  const [networkState, setNetworkState] = useState({
    isConnected: networkService.isConnected,
    isInternetReachable: networkService.isInternetReachable,
  });

  useEffect(() => {
    const unsubscribe = networkService.subscribe((state) => {
      setNetworkState(state);
    });
    return unsubscribe;
  }, []);

  return {
    isConnected: networkState.isConnected,
    isInternetReachable: networkState.isInternetReachable,
    isOffline: !networkState.isConnected,
    requireOnline: (actionDescription) => networkService.requireOnline(actionDescription),
  };
};

export default useNetwork;
