import { Platform } from 'react-native';
import notificationApi from '../api/notificationApi';

let Notifications = null;
try {
  Notifications = require('expo-notifications');
} catch (e) {
  console.log('[PushNotificationService] expo-notifications not available:', e.message);
}

// Configure how notifications should behave when the app is in the foreground
if (Notifications && typeof Notifications.setNotificationHandler === 'function') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

/**
 * Register device for Expo Push Notifications and save token to backend
 */
export const registerForPushNotificationsAsync = async () => {
  if (!Notifications) {
    return null;
  }

  // Push notifications only work on physical Android / iOS devices
  if (Platform.OS === 'web') {
    return null;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('[PushNotificationService] Notification permission not granted');
      return null;
    }

    // Android channel setup
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#5B21B6',
      });
    }

    const tokenResponse = await Notifications.getExpoPushTokenAsync();
    const token = tokenResponse?.data;

    if (token) {
      await notificationApi.registerPushToken(token);
      return token;
    }
  } catch (err) {
    // Gracefully handle simulator, missing projectId, or network errors
    console.warn('[PushNotificationService] Push registration skipped:', err.message);
  }

  return null;
};

/**
 * Add a listener for incoming notifications while the app is foregrounded
 */
export const addNotificationReceivedListener = (callback) => {
  if (!Notifications || typeof Notifications.addNotificationReceivedListener !== 'function') {
    return { remove: () => {} };
  }
  return Notifications.addNotificationReceivedListener(callback);
};

/**
 * Add a listener for when the user taps on a notification
 */
export const addNotificationResponseReceivedListener = (callback) => {
  if (!Notifications || typeof Notifications.addNotificationResponseReceivedListener !== 'function') {
    return { remove: () => {} };
  }
  return Notifications.addNotificationResponseReceivedListener(callback);
};

export default {
  registerForPushNotificationsAsync,
  addNotificationReceivedListener,
  addNotificationResponseReceivedListener,
};
