import React, { createContext, useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { tokenStorage } from '../services/storage/tokenStorage';
import { authApi } from '../services/api/authApi';
import { groupApi } from '../services/api/groupApi';
import { setUnauthorizedHandler } from '../services/api/apiClient';
import { currentUser as mockUser } from '../data/dummyData';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingJoinCode, setPendingJoinCode] = useState(null);

  /**
   * Log out user, purge SecureStore token and session data
   */
  const logout = useCallback(async () => {
    try {
      await tokenStorage.clearAuth();
    } catch (err) {
      console.warn('[AuthContext] Error clearing auth storage during logout:', err);
    } finally {
      setUser(null);
      setToken(null);
      setPendingJoinCode(null);
    }
  }, []);

  // Wire global 401 unauthorized handler so expired/invalid tokens redirect to Login
  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  /**
   * Restore saved session on app launch
   */
  useEffect(() => {
    const restoreSession = async () => {
      try {
        const storedToken = await tokenStorage.getToken();
        const storedUser = await tokenStorage.getUser();

        if (storedToken) {
          setToken(storedToken);
          if (storedUser) {
            setUser(storedUser);
          }

          try {
            const profileRes = await authApi.getMe();
            if (profileRes && profileRes.data) {
              setUser(profileRes.data);
              await tokenStorage.saveUser(profileRes.data);
            }
          } catch (verifyError) {
            console.warn('[AuthContext] Token verification error:', verifyError.message);
            if (verifyError.statusCode === 401) {
              await logout();
            }
          }
        }
      } catch (err) {
        console.error('[AuthContext] Restore session error:', err);
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, [logout]);

  /**
   * Complete a pending group join right after login or registration
   */
  const completePendingGroupJoin = async (codeToJoin) => {
    const code = codeToJoin || pendingJoinCode;
    if (!code) return null;

    try {
      const joinRes = await groupApi.joinGroup(code);
      setPendingJoinCode(null);
      if (joinRes?.data) {
        Alert.alert(
          'Joined Group! 🎉',
          `You have been added to "${joinRes.data.name}".`
        );
        return joinRes.data;
      }
    } catch (joinErr) {
      setPendingJoinCode(null);
      Alert.alert('Group Join Notice', joinErr.message || 'Could not join group.');
    }
    return null;
  };

  /**
   * Log in user via POST /api/auth/login
   */
  const login = async (email, password) => {
    const res = await authApi.login({
      email: email.trim().toLowerCase(),
      password,
    });

    if (res && res.data) {
      const { user: userData, token: userToken } = res.data;

      await tokenStorage.saveToken(userToken);
      await tokenStorage.saveUser(userData);

      setToken(userToken);
      setUser(userData);

      if (pendingJoinCode) {
        await completePendingGroupJoin(pendingJoinCode);
      }

      return res;
    }

    throw new Error(res?.message || 'Login failed');
  };

  /**
   * Register a new user via POST /api/auth/register
   */
  const register = async (name, email, password) => {
    const res = await authApi.register({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
    });

    if (res && res.data) {
      const { user: userData, token: userToken } = res.data;

      await tokenStorage.saveToken(userToken);
      await tokenStorage.saveUser(userData);

      setToken(userToken);
      setUser(userData);

      if (pendingJoinCode) {
        await completePendingGroupJoin(pendingJoinCode);
      }

      return res;
    }

    throw new Error(res?.message || 'Registration failed');
  };

  /**
   * Demo mode login for quick UI exploration
   */
  const loginDemo = async () => {
    const demoUser = mockUser;
    const demoToken = 'mock_jwt_token_pennywise_dev_12345';

    await tokenStorage.saveToken(demoToken);
    await tokenStorage.saveUser(demoUser);

    setToken(demoToken);
    setUser(demoUser);
    return { data: { user: demoUser, token: demoToken } };
  };

  /**
   * Update user details in memory and in SecureStore
   */
  const updateUser = useCallback(async (updatedData) => {
    try {
      setUser((prev) => {
        const nextUser = { ...(prev || {}), ...updatedData };
        tokenStorage.saveUser(nextUser).catch(() => {});
        return nextUser;
      });
    } catch (err) {
      console.warn('[AuthContext] Error updating stored user:', err);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        isLoading,
        pendingJoinCode,
        setPendingJoinCode,
        login,
        loginDemo,
        register,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
