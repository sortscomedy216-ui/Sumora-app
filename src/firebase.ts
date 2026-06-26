import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
// @ts-ignore
import firebaseConfig from './firebase-applet-config.json';

// Helper to clean and strip surrounding quotes, whitespace, or newlines
function cleanValue(val: any): string {
  if (val === undefined || val === null) return '';
  const str = String(val);
  return str.replace(/^['"\s]+|['"\s]+$/g, '').trim();
}

// Helper to check for custom config saved in localStorage
export function getSavedCustomConfig(): any | null {
  try {
    const saved = localStorage.getItem('sumora_firebase_config');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.apiKey && parsed.projectId) {
        return {
          apiKey: cleanValue(parsed.apiKey),
          projectId: cleanValue(parsed.projectId),
          authDomain: cleanValue(parsed.authDomain),
          storageBucket: cleanValue(parsed.storageBucket),
          messagingSenderId: cleanValue(parsed.messagingSenderId),
          appId: cleanValue(parsed.appId),
          measurementId: cleanValue(parsed.measurementId)
        };
      }
    }
  } catch (e) {
    console.error('Error loading custom firebase config:', e);
  }
  return null;
}

export function saveCustomConfig(config: any) {
  try {
    const cleanedConfig = {
      apiKey: cleanValue(config.apiKey),
      projectId: cleanValue(config.projectId),
      authDomain: cleanValue(config.authDomain),
      storageBucket: cleanValue(config.storageBucket),
      messagingSenderId: cleanValue(config.messagingSenderId),
      appId: cleanValue(config.appId),
      measurementId: cleanValue(config.measurementId)
    };
    localStorage.setItem('sumora_firebase_config', JSON.stringify(cleanedConfig));
  } catch (e) {
    console.error('Error saving custom firebase config:', e);
  }
}

export function deleteCustomConfig() {
  localStorage.removeItem('sumora_firebase_config');
}

// Dynamically select configuration with Environment Variables taking absolute precedence
function maskSecret(val: string): string {
  if (!val) return 'EMPTY / UNDEFINED';
  if (val.length <= 8) return '***';
  return val.substring(0, 6) + '...' + val.substring(val.length - 4);
}

function getActiveConfig(): any {
  const apiKeyEnv = import.meta.env.VITE_FIREBASE_API_KEY;
  const projectIdEnv = import.meta.env.VITE_FIREBASE_PROJECT_ID;

  // Let's print build-time/environment diagnostics (masked)
  console.log('[FIREBASE AUDIT] Checking env variables presence:');
  console.log(' - VITE_FIREBASE_API_KEY exists:', apiKeyEnv ? 'YES' : 'NO', `(Value: ${maskSecret(apiKeyEnv)})`);
  console.log(' - VITE_FIREBASE_PROJECT_ID exists:', projectIdEnv ? 'YES' : 'NO', `(Value: ${cleanValue(projectIdEnv)})`);
  console.log(' - VITE_FIREBASE_AUTH_DOMAIN exists:', import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ? 'YES' : 'NO', `(Value: ${cleanValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN)})`);

  if (apiKeyEnv && cleanValue(apiKeyEnv) !== '') {
    console.log('Firebase: Using configuration loaded from environment variables (Secrets panel).');
    return {
      apiKey: cleanValue(apiKeyEnv),
      authDomain: cleanValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
      projectId: cleanValue(projectIdEnv),
      storageBucket: cleanValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
      messagingSenderId: cleanValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
      appId: cleanValue(import.meta.env.VITE_FIREBASE_APP_ID),
      measurementId: cleanValue(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID)
    };
  }

  const saved = getSavedCustomConfig();
  if (saved) {
    console.log('Firebase: Using custom configuration loaded from localStorage.');
    return saved;
  }

  console.log('Firebase: Falling back to config file.');
  if (firebaseConfig) {
    console.log('[FIREBASE AUDIT] Checking config file keys (masked):');
    console.log(' - firebaseConfig.apiKey exists:', firebaseConfig.apiKey ? 'YES' : 'NO', `(Value: ${maskSecret(firebaseConfig.apiKey)})`);
    console.log(' - firebaseConfig.projectId exists:', firebaseConfig.projectId ? 'YES' : 'NO', `(Value: ${cleanValue(firebaseConfig.projectId)})`);
    console.log(' - firebaseConfig.authDomain exists:', firebaseConfig.authDomain ? 'YES' : 'NO', `(Value: ${cleanValue(firebaseConfig.authDomain)})`);
    
    return {
      apiKey: cleanValue(firebaseConfig.apiKey),
      authDomain: cleanValue(firebaseConfig.authDomain),
      projectId: cleanValue(firebaseConfig.projectId),
      storageBucket: cleanValue(firebaseConfig.storageBucket),
      messagingSenderId: cleanValue(firebaseConfig.messagingSenderId),
      appId: cleanValue(firebaseConfig.appId),
      measurementId: cleanValue(firebaseConfig.measurementId)
    };
  }
  return {};
}

const activeConfig = getActiveConfig();

export function isFirebaseConfigured(): boolean {
  return !!(
    activeConfig &&
    activeConfig.apiKey &&
    activeConfig.apiKey.trim() !== '' &&
    activeConfig.projectId &&
    activeConfig.projectId.trim() !== ''
  );
}

let app;
let auth: any = null;
let db: any = null;
let googleProvider: any = null;
let isRealFirebase = false;

// Robust audit output at boot
console.log('[FIREBASE AUDIT] Final activeConfig chosen for initialization:');
console.log(' - apiKey:', maskSecret(activeConfig?.apiKey));
console.log(' - projectId:', activeConfig?.projectId || 'EMPTY');
console.log(' - authDomain:', activeConfig?.authDomain || 'EMPTY');

if (activeConfig && activeConfig.apiKey && activeConfig.apiKey.trim() !== '') {
  try {
    app = getApps().length === 0 ? initializeApp(activeConfig) : getApp();
    auth = getAuth(app);
    try {
      db = initializeFirestore(app, {
        experimentalForceLongPolling: true,
      });
      console.log('[FIREBASE AUDIT] Firestore initialized with experimentalForceLongPolling: true');
    } catch (fsErr) {
      console.warn('[FIREBASE AUDIT] Failed to initializeFirestore with long polling, falling back to getFirestore:', fsErr);
      db = getFirestore(app);
    }
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({
      prompt: 'select_account'
    });
    isRealFirebase = true;
    console.log('[FIREBASE AUDIT] Firebase successfully initialized! isRealFirebase = true');
  } catch (err) {
    console.error('[FIREBASE AUDIT] Failed to initialize Firebase:', err);
  }
} else {
  console.log('[FIREBASE AUDIT] Initialization skipped. Reason: apiKey is empty or missing in final config. isRealFirebase = false');
}

export { auth, db, googleProvider, isRealFirebase };

// Provide structured Firebase error helper as mandated by firebase-integration skill
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || null,
      isAnonymous: auth?.currentUser?.isAnonymous || null,
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
