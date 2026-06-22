import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Initializes push notifications for the signed-in user.
 * Requests credentials, registers with FCM, updates token on Firestore, and configures tap listeners.
 */
export async function initPushNotifications(uid: string) {
  if (!Capacitor.isNativePlatform()) {
    console.log('[PushNotifications] Platform is not native. Skipping registration.');
    return;
  }

  try {
    console.log('[PushNotifications] Initializing registration for user:', uid);

    // 1. Request notification permissions
    let permStatus = await PushNotifications.checkPermissions();
    if (permStatus.receive === 'prompt') {
      permStatus = await PushNotifications.requestPermissions();
    }

    if (permStatus.receive !== 'granted') {
      console.warn('[PushNotifications] User denied permission to receive notifications.');
      return;
    }

    // 2. Register for receiving notifications
    await PushNotifications.register();

    // 3. Set up event listeners
    
    // This event fires on successful registration and handles initial generation / dynamic key refresh
    await PushNotifications.addListener('registration', async (token) => {
      console.log('[PushNotifications] FCM Device registration successful. Token:', token.value);
      try {
        const userRef = doc(db, 'users', uid);
        await updateDoc(userRef, {
          fcmToken: token.value,
          fcmTokenUpdatedAt: new Date().toISOString()
        });
        console.log('[PushNotifications] Device token synchronized in Firestore under users/' + uid);
      } catch (err) {
        console.warn('[PushNotifications] Failed to write FCM token to user document. The profile might not exist yet:', err);
      }
    });

    // Fired if registration fails
    await PushNotifications.addListener('registrationError', (error) => {
      console.error('[PushNotifications] Device registration failure:', error.error);
    });

    // Foreground notification visual presentation (configured in capacitor.config.json as well)
    await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.log('[PushNotifications] Foreground notification received:', notification);
    });

    // Tap/Action performed (opens the appropriate post)
    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      console.log('[PushNotifications] Notification clicked:', action);
      const data = action.notification.data;
      if (data && data.postId) {
        console.log('[PushNotifications] Tap action associated with Post ID:', data.postId);
        // Dispatch custom global event so App.tsx can select and open the deep-linked post detail modal
        const event = new CustomEvent('open-post-from-push', { 
          detail: { postId: data.postId } 
        });
        window.dispatchEvent(event);
      }
    });

  } catch (err) {
    console.error('[PushNotifications] Initialization exception caught:', err);
  }
}
