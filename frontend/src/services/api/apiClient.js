import axios from 'axios';
import Constants from 'expo-constants';
import { tokenStorage } from '../storage/tokenStorage';
import networkService from '../network/networkService';

const BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  Constants.expoConfig?.extra?.apiUrl ||
  'http://localhost:5000/api';

let unauthorizedHandler = null;

/**
 * Register a callback to be invoked whenever an authenticated request receives HTTP 401
 */
export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach bearer token from SecureStore if available
apiClient.interceptors.request.use(
  async (config) => {
    try {
      const token = await tokenStorage.getToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (err) {
      console.warn('[ApiClient] Failed to retrieve token from storage:', err);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: extract response payload and handle 401 unauthorized globally
apiClient.interceptors.response.use(
  (response) => {
    networkService.markOnline();
    return response.data;
  },
  async (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';

    // Automatically trigger logout / redirect to Login on 401 for protected routes
    const isAuthEndpoint =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (status === 401 && !isAuthEndpoint && unauthorizedHandler) {
      await unauthorizedHandler();
    }

    const responseData = error.response?.data;
    const message =
      responseData?.message ||
      (responseData?.errors && responseData.errors[0]?.msg) ||
      error.message ||
      'Network request failed. Please check your connection.';

    const customError = new Error(message);
    customError.statusCode = status;
    customError.data = responseData;
    customError.errors = responseData?.errors;
    return Promise.reject(customError);
  }
);

export default apiClient;
