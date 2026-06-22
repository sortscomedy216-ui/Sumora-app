import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Initializes and registers event listeners for Capacitor Push Notifications
 * at App start-up. Does NOT prompt the user if they haven't granted permission yet,
 * but registers with FCM immediately if they already have permission.
 */
export async function setupPushNotificationsAtStartup() {
  console.log("APP_START");

  if (!Capacitor.isNativePlatform()) {
    console.log('[PushNotifications] Non-native platform. Skipping push initialization.');
    return;
  }

  try {
    console.log('[PushNotifications] Initializing Push Notifications setup at startup...');

    // 1. Set up listeners first so they catch any early registrations or updates
    await setupPushListeners();

    // 2. Check if permission has already been granted previously
    const permStatus = await PushNotifications.checkPermissions();
    console.log("NOTIFICATION_PERMISSION_STATUS", permStatus.receive);

    if (permStatus.receive === 'granted') {
      console.log('[PushNotifications] Permission already granted previously. Registering with FCM...');
      await PushNotifications.register();
    } else {
      console.log('[PushNotifications] Permission not yet granted. Awaiting splash screen completion before prompt.');
    }
  } catch (err) {
    console.error('[PushNotifications] Startup stage error:', err);
  }
}

/**
 * Handles explicit permission request and FCM registration after splash screen completes.
 * If permission was already granted previously, this does not show the prompt popup again,
 * but ensuresregistration occurs.
 */
export async function requestPushPermissionAndRegister() {
  if (!Capacitor.isNativePlatform()) {
    return;
  }

  try {
    let permStatus = await PushNotifications.checkPermissions();
    console.log("NOTIFICATION_PERMISSION_STATUS", permStatus.receive);

    if (permStatus.receive === 'prompt') {
      permStatus = await PushNotifications.requestPermissions();
      console.log("NOTIFICATION_PERMISSION_STATUS", permStatus.receive);
    }

    if (permStatus.receive === 'granted') {
      console.log('[PushNotifications] Push permission granted. Prompting FCM registration...');
      await PushNotifications.register();
    } else {
      console.warn('[PushNotifications] Permission denied. Cannot register with FCM.');
    }
  } catch (err) {
    console.error('[PushNotifications] Permission prompt stage error:', err);
  }
}

/**
 * Attaches FCM listeners for registration success, failures, foreground reception, and click actions.
 */
async function setupPushListeners() {
  try {
    // Prevent duplicate registrations of the same listener types
    await PushNotifications.removeAllListeners();

    // Catch successful FCM registration to store token on device & Firestore
    await PushNotifications.addListener('registration', async (token) => {
      console.log("FCM_REGISTER_SUCCESS");
      console.log("FCM_TOKEN", token.value);

      // Save token in browser storage so guest users have it saved
      localStorage.setItem('sumora_fcm_token', token.value);

      // If a user is already signed in dynamically, sync it immediately
      const currentUserId = getStoredLoggedId();
      if (currentUserId) {
        await syncFcmTokenWithUser(currentUserId, token.value);
      }
    });

    await PushNotifications.addListener('registrationError', (error) => {
      console.error('[PushNotifications] Plugin device registration failure:', error.error);
    });

    await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.log('[PushNotifications] Received background or foreground notification:', notification);
    });

    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      console.log('[PushNotifications] Tap action detected:', action);
      const data = action.notification.data;
      if (data && data.postId) {
        console.log('[PushNotifications] Redirection requested for Post ID:', data.postId);
        // Dispatch custom global event so App.tsx loads/renders the detail modal
        const event = new CustomEvent('open-post-from-push', { 
          detail: { postId: data.postId } 
        });
        window.dispatchEvent(event);
      }
    });

    console.log('[PushNotifications] Listeners successfully initialized and configured.');
  } catch (err) {
    console.error('[PushNotifications] Error registering listeners:', err);
  }
}

/**
 * Synchronizes the generated FCM token with the Firestore document users/{uid}.
 * Called after registration, or after a custom sign-in/auth transition occurs.
 */
export async function syncFcmTokenWithUser(uid: string, tokenParam?: string) {
  const token = tokenParam || localStorage.getItem('sumora_fcm_token');
  if (!token) {
    console.log('[PushNotifications] No existing FCM token stored on device. Skipping document update.');
    return;
  }

  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      fcmToken: token,
      fcmTokenUpdatedAt: new Date().toISOString()
    });
    console.log(`[PushNotifications] FCM Token successfully linked/updated under user Firestore profile 'users/${uid}'`);
  } catch (err) {
    console.warn(`[PushNotifications] Failed to synchronize token with 'users/${uid}'. Non-fatal:`, err);
  }
}

/**
 * Helper to retrieve stored current session user if any
 */
function getStoredLoggedId(): string | null {
  try {
    const sessionStr = localStorage.getItem('sumora_user_session');
    if (sessionStr) {
      const parsed = JSON.parse(sessionStr);
      return parsed?.uid || null;
    }
  } catch {
    // Non-fatal
  }
  return null;
}
