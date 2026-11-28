import React, { createContext, useState, useEffect, useCallback } from 'react';
import { tokenStorage } from '../services/storage/tokenStorage';
import { authApi } from '../services/api/authApi';
import { currentUser as mockUser } from '../data/dummyData';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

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
    }
  }, []);

  /**
   * Restore saved session on app launch
   * Reads JWT token from Expo SecureStore and validates against backend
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

          // Verify token against backend /api/auth/me
          try {
            const profileRes = await authApi.getMe();
            if (profileRes && profileRes.data) {
              setUser(profileRes.data);
              await tokenStorage.saveUser(profileRes.data);
            }
          } catch (verifyError) {
            console.warn('[AuthContext] Token verification error:', verifyError.message);
            // If token has expired or is invalid (401), automatically clear session
            if (verifyError.statusCode === 401) {
              console.log('[AuthContext] Session expired, redirecting to login');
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
   * Log in user via POST /api/auth/login
   * @param {string} email
   * @param {string} password
   */
  const login = async (email, password) => {
    const res = await authApi.login({
      email: email.trim().toLowerCase(),
      password,
    });

    if (res && res.data) {
      const { user: userData, token: userToken } = res.data;

      // Store JWT token securely via Expo SecureStore
      await tokenStorage.saveToken(userToken);
      // Store user metadata
      await tokenStorage.saveUser(userData);

      // Update state to trigger navigation to Home
      setToken(userToken);
      setUser(userData);
      return res;
    }

    throw new Error(res?.message || 'Login failed');
  };

  /**
   * Register a new user via POST /api/auth/register
   * @param {string} name
   * @param {string} email
   * @param {string} password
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

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        isLoading,
        login,
        loginDemo,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
