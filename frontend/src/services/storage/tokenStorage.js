import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../../utils/constants';

/**
 * Secure token & session storage abstraction
 * Uses Expo SecureStore for encrypted hardware-backed JWT storage on iOS/Android.
 * Falls back gracefully to AsyncStorage if SecureStore is unavailable in current runtime.
 */
export const tokenStorage = {
  /**
   * Save JWT token securely using Expo SecureStore
   * @param {string} token
   */
  async saveToken(token) {
    if (!token) return;
    try {
      await SecureStore.setItemAsync(STORAGE_KEYS.AUTH_TOKEN, token, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
      });
    } catch (error) {
      console.warn('[SecureStore] Failed to write to SecureStore, falling back to AsyncStorage:', error?.message);
      await AsyncStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, token);
    }
  },

  /**
   * Retrieve JWT token from Expo SecureStore
   * @returns {Promise<string|null>}
   */
  async getToken() {
    try {
      const token = await SecureStore.getItemAsync(STORAGE_KEYS.AUTH_TOKEN);
      if (token) return token;
    } catch (error) {
      console.warn('[SecureStore] Failed to read from SecureStore, checking AsyncStorage fallback:', error?.message);
    }
    // Fallback check
    return await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
  },

  /**
   * Delete JWT token from Expo SecureStore
   */
  async removeToken() {
    try {
      await SecureStore.deleteItemAsync(STORAGE_KEYS.AUTH_TOKEN);
    } catch (error) {
      console.warn('[SecureStore] Failed to delete from SecureStore:', error?.message);
    }
    await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
  },

  /**
   * Save serialized user profile metadata
   * @param {Object} user
   */
  async saveUser(user) {
    if (!user) return;
    await AsyncStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(user));
  },

  /**
   * Retrieve serialized user profile metadata
   * @returns {Promise<Object|null>}
   */
  async getUser() {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.USER_DATA);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      console.warn('[tokenStorage] Failed to parse user profile:', error?.message);
      return null;
    }
  },

  /**
   * Delete user profile metadata
   */
  async removeUser() {
    await AsyncStorage.removeItem(STORAGE_KEYS.USER_DATA);
  },

  /**
   * Clear both secure token and user data completely (logout)
   */
  async clearAuth() {
    await Promise.all([
      this.removeToken(),
      this.removeUser(),
    ]);
  },
};

export default tokenStorage;
