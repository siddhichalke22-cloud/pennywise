import { Alert, Platform } from 'react-native';

let NetInfo = null;
try {
  NetInfo = require('@react-native-community/netinfo');
  if (NetInfo.default) {
    NetInfo = NetInfo.default;
  }
} catch (e) {
  console.log('[NetworkService] @react-native-community/netinfo not loaded, using fallback.');
}

class NetworkService {
  constructor() {
    this.isConnected = true;
    this.isInternetReachable = true;
    this.listeners = new Set();
    this.init();
  }

  init() {
    if (NetInfo && typeof NetInfo.addEventListener === 'function') {
      try {
        NetInfo.addEventListener((state) => {
          const connected =
            state.isConnected !== null && state.isConnected !== undefined
              ? state.isConnected
              : true;
          const reachable =
            state.isInternetReachable !== null && state.isInternetReachable !== undefined
              ? state.isInternetReachable
              : connected;

          // Only require active network interface; LAN/local APIs may work even when isInternetReachable is false
          this.isConnected = Boolean(connected);
          this.isInternetReachable = reachable;
          this.notifyListeners();
        });

        NetInfo.fetch().then((state) => {
          this.isConnected = Boolean(state.isConnected);
          this.isInternetReachable =
            state.isInternetReachable !== null ? state.isInternetReachable : this.isConnected;
          this.notifyListeners();
        }).catch(() => {});
      } catch (err) {
        console.warn('[NetworkService] Failed to bind NetInfo listener:', err.message);
      }
    } else if (Platform.OS === 'web' && typeof window !== 'undefined') {
      this.isConnected = window.navigator ? window.navigator.onLine : true;
      window.addEventListener('online', () => {
        this.isConnected = true;
        this.notifyListeners();
      });
      window.addEventListener('offline', () => {
        this.isConnected = false;
        this.notifyListeners();
      });
    }
  }

  notifyListeners() {
    this.listeners.forEach((fn) => {
      try {
        fn({
          isConnected: this.isConnected,
          isInternetReachable: this.isInternetReachable,
        });
      } catch (e) {
        console.warn('[NetworkService] Listener error:', e);
      }
    });
  }

  subscribe(listener) {
    this.listeners.add(listener);
    // Immediately invoke with current state
    listener({
      isConnected: this.isConnected,
      isInternetReachable: this.isInternetReachable,
    });
    return () => {
      this.listeners.delete(listener);
    };
  }

  async checkIsOnline() {
    if (NetInfo && typeof NetInfo.fetch === 'function') {
      try {
        const state = await NetInfo.fetch();
        const online = Boolean(state.isConnected);
        this.isConnected = online;
        this.isInternetReachable =
          state.isInternetReachable !== null && state.isInternetReachable !== undefined
            ? state.isInternetReachable
            : online;
        return online;
      } catch (e) {
        return this.isConnected;
      }
    }
    return this.isConnected;
  }

  markOnline() {
    if (!this.isConnected) {
      this.isConnected = true;
      this.isInternetReachable = true;
      this.notifyListeners();
    }
  }

  /**
   * Guard for user actions requiring active internet connection.
   * If offline, displays an alert and returns false.
   */
  requireOnline(actionDescription = 'perform this action') {
    if (!this.isConnected) {
      Alert.alert(
        'Internet Connection Required',
        `An active internet connection is required to ${actionDescription}. Please check your connection and try again.`,
        [{ text: 'OK', style: 'default' }]
      );
      return false;
    }
    return true;
  }

  /**
   * Helper to set connection state manually (useful for testing offline mode)
   */
  setMockConnected(connected) {
    this.isConnected = connected;
    this.isInternetReachable = connected;
    this.notifyListeners();
  }
}

export const networkService = new NetworkService();
export default networkService;
