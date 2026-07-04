import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, isRealFirebase } from '../firebase';

/**
 * Initializes and registers event listeners for Capacitor Push Notifications at App startup.
 * Runs during the boot lifecycle of the app and is completely decoupled from authentication.
 */
export async function setupPushNotificationsAtStartup() {
  try {
    console.log("APP_START");
    console.log("PUSH_START");

    if (!Capacitor.isNativePlatform()) {
      console.log('[PushNotifications] Startup: Non-native platform. Skipping FCM setup.');
      return;
    }

    // 1. Hook up the event listeners immediately to catch early registration events
    console.log('[PushNotifications] Startup: Binding device listeners...');
    await setupPushListeners();

    // 1.5 Configure Channel and Presentation Options
    await configureChannelAndPresentation();

    // 2. Query permissions quietly without prompting
    try {
      const permStatus = await PushNotifications.checkPermissions();
      console.log("NOTIFICATION_PERMISSION_STATUS", permStatus.receive);

      if (permStatus.receive === 'granted') {
        console.log("PERMISSION_GRANTED");
        console.log("REGISTER_CALLED");
        console.log("[PushNotifications] Executing PushNotifications.register()...");
        await PushNotifications.register();
      } else {
        console.log('[PushNotifications] Startup: Permission is currently:', permStatus.receive);
      }
    } catch (permErr: any) {
      console.error("CRASH_POINT in setupPushNotificationsAtStartup checkPermissions/register:", permErr?.message || permErr);
    }

  } catch (globalErr: any) {
    console.error("CRASH_POINT in setupPushNotificationsAtStartup global:", globalErr?.message || globalErr);
  }
}

/**
 * Configures high-importance channel and foreground presentation options for the device.
 */
export async function configureChannelAndPresentation() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    // Create a high-importance default channel for Android (required for visual heads-up notification banners since Android 8.0)
    await PushNotifications.createChannel({
      id: 'fcm_default_channel',
      name: 'Default Notifications',
      description: 'Receive general announcements and updates',
      importance: 5, // High importance (shows heads-up notification banners and plays sound)
      visibility: 1, // Public visibility
      sound: 'default',
      vibration: true,
    });
    console.log('[PushNotifications] Created high-importance channel: fcm_default_channel');
  } catch (err: any) {
    console.warn('[PushNotifications] Warning: Failed to create Android notification channel:', err?.message || err);
  }
}

/**
 * Invoked after the splash screen finishes. Shows the permission prompt to the user
 * if they haven't made a choice yet.
 */
export async function requestPushPermissionAndRegister() {
  if (!Capacitor.isNativePlatform()) {
    console.log('[PushNotifications] Request: Non-native platform. Skipping prompt.');
    return;
  }

  try {
    console.log('[PushNotifications] Request: Ensuring device listeners are active...');
    await setupPushListeners();

    console.log('[PushNotifications] Request: Commencing prompt evaluation...');
    let permStatus;
    try {
      permStatus = await PushNotifications.checkPermissions();
    } catch (err: any) {
      console.error("CRASH_POINT during checkPermissions in request flow:", err?.message || err);
      return;
    }

    console.log("NOTIFICATION_PERMISSION_STATUS", permStatus.receive);

    if (permStatus.receive === 'prompt') {
      try {
        permStatus = await PushNotifications.requestPermissions();
        console.log("NOTIFICATION_PERMISSION_STATUS", permStatus.receive);
      } catch (err: any) {
        console.error("CRASH_POINT during requestPermissions call:", err?.message || err);
        return;
      }
    }

    if (permStatus.receive === 'granted') {
      console.log("PERMISSION_GRANTED");
      console.log("REGISTER_CALLED");

      // Configure Channel and Presentation Options
      await configureChannelAndPresentation();

      console.log("[PushNotifications] Executing PushNotifications.register() in request flow...");
      try {
        await PushNotifications.register();
      } catch (regErr: any) {
        console.error("CRASH_POINT inside PushNotifications.register():", regErr?.message || regErr);
        console.log("REGISTRATION_ERROR");
      }
    } else {
      console.log('[PushNotifications] Permission not granted. Final status:', permStatus.receive);
    }
  } catch (err: any) {
    console.error("CRASH_POINT inside requestPushPermissionAndRegister:", err?.message || err);
  }
}

/**
 * Registers native push listeners safely, with full isolated try-catch boundaries.
 */
async function setupPushListeners() {
  try {
    try {
      await PushNotifications.removeAllListeners();
    } catch (clearErr) {
      console.warn('[PushNotifications] removeAllListeners warning (non-fatal):', clearErr);
    }

    // A. Registration Success Listener (FCM Device Token generated)
    await PushNotifications.addListener('registration', async (token) => {
      try {
        console.log("[PushNotifications] Registration listener has fired!");
        console.log("TOKEN_RECEIVED");
        console.log("FCM_REGISTER_SUCCESS");
        
        const tokenValue = token?.value;
        if (!tokenValue) {
          console.warn('[PushNotifications] Warning: Received empty/null token in listener.');
          return;
        }

        console.log("FCM_TOKEN", tokenValue);
        console.log(`[PushNotifications] Exact FCM token received: "${tokenValue}"`);

        // Always save/update the FCM token document for guests or users alike
        const currentUserId = getStoredLoggedId();
        await saveFcmTokenToFirestoreDirectly(tokenValue, currentUserId);

      } catch (listenerErr: any) {
        console.error("CRASH_POINT inside 'registration' callback listener:", listenerErr?.message || listenerErr);
      }
    });

    // B. Registration Error Listener
    await PushNotifications.addListener('registrationError', (error) => {
      try {
        console.log("REGISTRATION_ERROR");
        console.error("CRASH_POINT inside registrationError:", error?.error || error);
      } catch (err: any) {
        console.error("CRASH_POINT executing registrationError callback:", err);
      }
    });

    // C. Foreground Message Received Listener
    await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      try {
        console.log('[PushNotifications] Notification received in foreground:', notification);
        const data = notification.data || {};
        const toastEvent = new CustomEvent('show-in-app-notification', {
          detail: {
            title: notification.title || data.title || "New Notification",
            message: notification.body || data.message || "",
            imageUrl: data.imageUrl || "",
            postId: data.postId || ""
          }
        });
        window.dispatchEvent(toastEvent);
      } catch (err: any) {
        console.error("CRASH_POINT executing pushNotificationReceived callback:", err?.message || err);
      }
    });

    // D. Notification Tap/Action Performance Listener
    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      try {
        console.log('[PushNotifications] User tapped a notification action:', action);
        const data = action?.notification?.data;
        if (data && data.postId) {
          console.log('[PushNotifications] Directing user to post:', data.postId);
          const event = new CustomEvent('open-post-from-push', { 
            detail: { postId: data.postId } 
          });
          window.dispatchEvent(event);
        }
      } catch (err: any) {
        console.error("CRASH_POINT executing pushNotificationActionPerformed callback:", err?.message || err);
      }
    });

    console.log('[PushNotifications] Listeners successfully configured and active.');
  } catch (err: any) {
    console.error("CRASH_POINT inside setupPushListeners system config:", err?.message || err);
  }
}

/**
 * Saves or updates the FCM token directly inside the dedicated Firestore 'fcm_tokens/{tokenId}' document.
 * This function handles guest users (uid = null) and logged-in users alike.
 * Path: fcm_tokens/{tokenId}
 */
export async function saveFcmTokenToFirestoreDirectly(tokenValue: string, uid: string | null) {
  try {
    console.log("TOKEN_SAVE_START");
    console.log("[PushNotifications] Exact value of isRealFirebase:", isRealFirebase);
    console.log("[PushNotifications] Exact value of db:", db ? "OBJECT_INITIALIZED" : "NULL_OR_UNDEFINED");

    if (!tokenValue) {
      console.warn("[PushNotifications] Non-salvageable blank Token received in save routine.");
      return;
    }

    // Cache locally so it is retrievable during secondary transition logins
    try {
      localStorage.setItem('sumora_fcm_token', tokenValue);
    } catch (storeErr: any) {
      console.error("CRASH_POINT saving token locally:", storeErr?.message || storeErr);
    }

    // Gracefully handle unconfigured Firestore database instances in mock/dev/test frames
    if (!isRealFirebase || !db) {
      console.warn('[PushNotifications] Database is uninitialized/offline. Skipping Firestore write (Simulated Mode).');
      return;
    }

    const sanitizedUid = (uid && typeof uid === 'string' && uid.trim() !== "") ? uid.trim() : null;

    try {
      // Ensure the document does not duplicate by setting the document ID directly to the FCM Token!
      const tokenDocRef = doc(db, 'fcm_tokens', tokenValue);
      await setDoc(tokenDocRef, {
        token: tokenValue,
        uid: sanitizedUid,
        platform: "android",
        app: "sumora",
        createdAt: serverTimestamp()
      }, { merge: true });

      console.log("[PushNotifications] Exact Firestore setDoc result: SUCCESS");
      console.log("TOKEN_SAVE_SUCCESS");
      console.log(`[PushNotifications] Successfully persisted FCM token in fcm_tokens/${tokenValue} (UID: ${sanitizedUid})`);

      // Write FCM token directly inside users/{uid} collection as requested
      if (sanitizedUid) {
        try {
          const userDocRef = doc(db, 'users', sanitizedUid);
          await setDoc(userDocRef, {
            fcmToken: tokenValue,
            fcmTokenUpdatedAt: serverTimestamp()
          }, { merge: true });
          console.log(`[PushNotifications] Successfully synced FCM token into users/${sanitizedUid} directly`);
        } catch (userDocErr: any) {
          console.error(`[PushNotifications] Failed to mirror FCM token to user document: ${userDocErr?.message}`);
        }
      }
    } catch (firestoreErr: any) {
      console.error(`[PushNotifications] Exact Firestore error message: "${firestoreErr?.message || firestoreErr}"`);
      console.error("CRASH_POINT inside saveFcmTokenToFirestoreDirectly setDoc:", firestoreErr);
    }

  } catch (err: any) {
    console.error("CRASH_POINT inside saveFcmTokenToFirestoreDirectly execution:", err?.message || err);
  }
}

/**
 * Attaches/Updates the current user's UID to their existing stored FCM Token document in firestore.
 * Called automatically when guest users dynamically sign in or register logs.
 */
export async function syncFcmTokenWithUser(uid: string) {
  try {
    const cachedToken = localStorage.getItem('sumora_fcm_token');
    if (!cachedToken) {
      console.log('[PushNotifications] Sync skipped: No local FCM token cached.');
      return;
    }

    console.log(`[PushNotifications] Syncing existing token with logged-in user profile 'users/${uid}'`);
    
    // 1. Update the 'fcm_tokens/{token}' document with the new UID
    await saveFcmTokenToFirestoreDirectly(cachedToken, uid);

    // 2. Mirror/save on the legacy user object if database is active
    if (isRealFirebase && db) {
      try {
        const userRef = doc(db, 'users', uid);
        await updateDoc(userRef, {
          fcmToken: cachedToken,
          fcmTokenUpdatedAt: new Date().toISOString()
        });
        console.log(`[PushNotifications] Legacy FCM field updated under 'users/${uid}' successfully.`);
      } catch (userErr: any) {
        console.warn(`[PushNotifications] Legacy profile mirror update warning (non-fatal):`, userErr?.message || userErr);
      }
    }

  } catch (err: any) {
    console.error("CRASH_POINT inside syncFcmTokenWithUser execution:", err?.message || err);
  }
}

/**
 * Helper utility to securely extract local user UID session if active.
 */
function getStoredLoggedId(): string | null {
  try {
    const sessionStr = localStorage.getItem('sumora_user');
    if (sessionStr) {
      const parsed = JSON.parse(sessionStr);
      return parsed?.uid || null;
    }
  } catch {
    // Non-fatal
  }
  return null;
}
