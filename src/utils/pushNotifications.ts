import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, isRealFirebase } from '../firebase';
import { getApiUrl } from './api';

let listenersInitialized = false;
let listenersInitPromise: Promise<void> | null = null;
let lastRegisteredToken: string | null = null;

/**
 * Resolves the active authenticated user's UID safely from live Firebase Auth.
 */
function getLiveAuthenticatedUid(): string | null {
  try {
    const uid = auth?.currentUser?.uid;
    return uid && typeof uid === 'string' && uid.trim() !== '' ? uid.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Persists the FCM token via the backend Admin SDK route as a guaranteed durable sync
 * for both pre-login guests (uid = null) and authenticated users (Bearer verified).
 */
async function syncFcmTokenToBackend(tokenValue: string): Promise<void> {
  try {
    if (!tokenValue || tokenValue.length < 20) return;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (auth?.currentUser) {
      try {
        const idToken = await auth.currentUser.getIdToken();
        if (idToken) {
          headers['Authorization'] = `Bearer ${idToken}`;
        }
      } catch {
        // Guest or expired auth state; proceed without Authorization header
      }
    }

    const response = await fetch(getApiUrl('/api/fcm/register'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        token: tokenValue,
        platform: 'android',
        app: 'sumora',
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.warn(`[PushNotifications] Backend /api/fcm/register responded ${response.status}: ${errText}`);
    }
  } catch (err: any) {
    console.warn('[PushNotifications] Backend FCM sync failed (non-fatal):', err?.message || err);
  }
}

/**
 * Initializes and registers event listeners for Capacitor Push Notifications at App startup.
 * Runs during the boot lifecycle of the app and is completely decoupled from authentication.
 */
export async function setupPushNotificationsAtStartup() {
  try {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    await setupPushListeners();
    await configureChannelAndPresentation();

    try {
      const permStatus = await PushNotifications.checkPermissions();
      if (permStatus.receive === 'granted') {
        await PushNotifications.register();
      }
    } catch (permErr: any) {
      console.warn('[PushNotifications] Startup permission check warning:', permErr?.message || permErr);
    }
  } catch (globalErr: any) {
    console.warn('[PushNotifications] Startup global warning:', globalErr?.message || globalErr);
  }
}

/**
 * Configures high-importance Android notification channel using system default notification sound.
 */
export async function configureChannelAndPresentation() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    // Omitting `sound` uses Android's built-in system default notification tone
    // (passing sound: 'default' in Capacitor resolves to nonexistent res/raw/default)
    await PushNotifications.createChannel({
      id: 'fcm_default_channel',
      name: 'Default Notifications',
      description: 'Receive announcements, likes, and new curation alerts',
      importance: 5,
      visibility: 1,
      vibration: true,
    });
  } catch (err: any) {
    console.warn('[PushNotifications] Failed to create Android notification channel:', err?.message || err);
  }
}

/**
 * Requests Android notification permission immediately after splash screen dismisses.
 * As soon as the user taps "Allow", registers with FCM and persists the device token.
 */
export async function requestPushPermissionAndRegister() {
  if (!Capacitor.isNativePlatform()) {
    return;
  }

  try {
    await setupPushListeners();

    let permStatus;
    try {
      permStatus = await PushNotifications.checkPermissions();
    } catch (err: any) {
      console.warn('[PushNotifications] checkPermissions failed:', err?.message || err);
      return;
    }

    if (permStatus.receive === 'prompt' || permStatus.receive === 'prompt-with-rationale') {
      try {
        permStatus = await PushNotifications.requestPermissions();
      } catch (err: any) {
        console.warn('[PushNotifications] requestPermissions failed:', err?.message || err);
        return;
      }
    }

    if (permStatus.receive === 'granted') {
      await configureChannelAndPresentation();
      try {
        await PushNotifications.register();
      } catch (regErr: any) {
        console.warn('[PushNotifications] register() failed:', regErr?.message || regErr);
      }
    }
  } catch (err: any) {
    console.warn('[PushNotifications] requestPushPermissionAndRegister error:', err?.message || err);
  }
}

/**
 * Registers native push listeners once using an idempotent singleton guard.
 */
async function setupPushListeners() {
  if (listenersInitialized) return;
  if (listenersInitPromise) {
    return listenersInitPromise;
  }

  listenersInitPromise = (async () => {
    try {
      await PushNotifications.addListener('registration', async (token) => {
        try {
          const tokenValue = token?.value?.trim();
          if (!tokenValue) {
            return;
          }

          lastRegisteredToken = tokenValue;
          const currentUserId = getLiveAuthenticatedUid();
          await Promise.allSettled([
            saveFcmTokenToFirestoreDirectly(tokenValue, currentUserId),
            syncFcmTokenToBackend(tokenValue),
          ]);
        } catch (listenerErr: any) {
          console.error('[PushNotifications] registration callback error:', listenerErr?.message || listenerErr);
        }
      });

      await PushNotifications.addListener('registrationError', (error) => {
        console.warn('[PushNotifications] registrationError:', error?.error || error);
      });

      await PushNotifications.addListener('pushNotificationReceived', (notification) => {
        try {
          const data = notification.data || {};
          const toastEvent = new CustomEvent('show-in-app-notification', {
            detail: {
              title: notification.title || data.title || 'New Notification',
              message: notification.body || data.message || '',
              imageUrl: data.imageUrl || '',
              postId: data.postId || '',
            },
          });
          window.dispatchEvent(toastEvent);
        } catch (err: any) {
          console.warn('[PushNotifications] pushNotificationReceived error:', err?.message || err);
        }
      });

      await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
        try {
          const data = action?.notification?.data;
          if (data && data.postId) {
            const event = new CustomEvent('open-post-from-push', {
              detail: { postId: data.postId },
            });
            window.dispatchEvent(event);
          }
        } catch (err: any) {
          console.warn('[PushNotifications] pushNotificationActionPerformed error:', err?.message || err);
        }
      });

      listenersInitialized = true;
    } catch (err: any) {
      console.warn('[PushNotifications] setupPushListeners failed:', err?.message || err);
    } finally {
      listenersInitPromise = null;
    }
  })();

  return listenersInitPromise;
}

/**
 * Saves or updates the FCM token inside Firestore 'fcm_tokens/{tokenId}'.
 * Supports both pre-login devices (uid = null) and signed-in users.
 */
export async function saveFcmTokenToFirestoreDirectly(tokenValue: string, uid: string | null) {
  try {
    if (!tokenValue || tokenValue.length < 20) {
      return;
    }

    try {
      localStorage.setItem('sumora_fcm_token', tokenValue);
    } catch {
      // Ignore storage quota issues
    }

    if (!isRealFirebase || !db) {
      return;
    }

    const sanitizedUid = uid && typeof uid === 'string' && uid.trim() !== '' ? uid.trim() : null;

    try {
      const tokenDocRef = doc(db, 'fcm_tokens', tokenValue);
      await setDoc(
        tokenDocRef,
        {
          token: tokenValue,
          uid: sanitizedUid,
          platform: 'android',
          app: 'sumora',
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );

      if (sanitizedUid) {
        try {
          const userDocRef = doc(db, 'users', sanitizedUid);
          await updateDoc(userDocRef, {
            fcmToken: tokenValue,
            fcmTokenUpdatedAt: serverTimestamp(),
          });
        } catch (userDocErr: any) {
          console.warn('[PushNotifications] Failed to mirror FCM token to user document:', userDocErr?.message);
        }
      }
    } catch (firestoreErr: any) {
      console.warn('[PushNotifications] Direct Firestore token write fallback warning:', firestoreErr?.message || firestoreErr);
    }
  } catch (err: any) {
    console.warn('[PushNotifications] saveFcmTokenToFirestoreDirectly error:', err?.message || err);
  }
}

/**
 * Attaches the authenticated user's UID to their existing FCM device token
 * right after sign-in or session restoration.
 */
export async function syncFcmTokenWithUser(uid: string) {
  try {
    let cachedToken = lastRegisteredToken;
    if (!cachedToken) {
      try {
        cachedToken = localStorage.getItem('sumora_fcm_token');
      } catch {
        cachedToken = null;
      }
    }

    if (!cachedToken || cachedToken.length < 20) {
      return;
    }

    await Promise.allSettled([
      saveFcmTokenToFirestoreDirectly(cachedToken, uid),
      syncFcmTokenToBackend(cachedToken),
    ]);
  } catch (err: any) {
    console.warn('[PushNotifications] syncFcmTokenWithUser error:', err?.message || err);
  }
}
