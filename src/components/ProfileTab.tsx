import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LogIn, LogOut, Plus, Bookmark, Image as ImageIcon, Heart, Chrome, Key, ShieldCheck, Check, AlertCircle, X, Edit2, User as UserIcon, Mail, Lock, Trash2, Sparkles, ArrowLeft, Bell, Send } from 'lucide-react';
import { Pin, User } from '../types';
import { isRealFirebase, auth, googleProvider, db } from '../firebase';
import { signInWithPopup, signOut, updateProfile, signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
import { GoogleSignIn } from '@capawesome/capacitor-google-sign-in';

import { doc, getDoc, setDoc, collection, addDoc, serverTimestamp, query, where, onSnapshot, deleteDoc } from 'firebase/firestore';
import SumoraLogo from './SumoraLogo';
import StableMasonryGrid from './StableMasonryGrid';
import CachedImage from './CachedImage';
import { getCloudinaryThumbnailUrl } from '../utils/cloudinary';
import { getApiUrl } from '../utils/api';


function getSimulatedFileSize(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  hash = Math.abs(hash);
  const sizeKb = (hash % 1160) + 40;
  if (sizeKb > 1000) {
    return `${(sizeKb / 1024).toFixed(2)} MB`;
  }
  return `${sizeKb} kB`;
}

interface ProfileTabProps {
  currentUser: User | null;
  onLogin: (user: User) => void;
  onLogout: () => void;
  savedPinIds: string[];
  createdPins: Pin[];
  allPins: Pin[];
  onSelectPin: (pin: Pin) => void;
  onToggleSave: (pinId: string, event: React.MouseEvent<any>) => void;
  onDeletePin?: (pinId: string) => void;
  onEditPin?: (pinId: string, updatedFields: Partial<Pin>) => void;
  onAddPin?: (newPin: Pin) => void;
  permissionError?: string | null;
  allCategories?: string[];
  onAddCustomCategory?: (newCat: string) => void;
  userLikes?: Record<string, boolean>;
  onToggleLike?: (pinId: string, event: React.MouseEvent<any>) => void;
}

export default function ProfileTab({
  currentUser,
  onLogin,
  onLogout,
  savedPinIds,
  createdPins,
  allPins,
  onSelectPin,
  onToggleSave,
  onDeletePin,
  onEditPin,
  onAddPin,
  permissionError,
  allCategories = [],
  onAddCustomCategory = () => {},
  userLikes = {},
  onToggleLike
}: ProfileTabProps) {
  const [activeSubTab, setActiveSubTab] = useState<'saved' | 'liked' | 'uploads'>('saved');
  const [myUploads, setMyUploads] = useState<any[]>([]);
  const [adminQueue, setAdminQueue] = useState<any[]>([]);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isIframe, setIsIframe] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminNotification, setAdminNotification] = useState<string | null>(null);

  // Production FCM Admin Console states
  const [pushTitle, setPushTitle] = useState('');
  const [pushMessage, setPushMessage] = useState('');
  const [pushImageUrl, setPushImageUrl] = useState('');
  const [pushPostId, setPushPostId] = useState('');
  const [sendingPush, setSendingPush] = useState(false);
  const [pushResult, setPushResult] = useState<{ success: boolean; message: string; simulated?: boolean; isConfigured?: boolean } | null>(null);

  // Send Broadcast Push Notification API Call
  const handleSendFcmBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pushTitle.trim() || !pushMessage.trim()) return;

    setSendingPush(true);
    setPushResult(null);

    try {
      if (!isRealFirebase || !auth.currentUser) {
        throw new Error("Active administrator session not found on real Firebase.");
      }

      // Retrieve verified ID Token from Firebase authentication
      const idToken = await auth.currentUser.getIdToken();

      console.log("[FCM Admin Console] Disbursing FCM payload. Preparing backend proxy request...");
      const response = await fetch(getApiUrl("/api/send-notification"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify({
          title: pushTitle.trim(),
          message: pushMessage.trim(),
          imageUrl: pushImageUrl.trim() || undefined,
          postId: pushPostId || undefined
        })
      });

      const responseText = await response.text();
      let data: any = {};
      try {
        data = JSON.parse(responseText);
      } catch (parseErr) {
        const cleanText = responseText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 180);
        throw new Error(`Server returned non-JSON response (Status ${response.status}): ${cleanText || responseText.substring(0, 100)}`);
      }

      if (!response.ok) {
        throw new Error(data.error || `Server responded with status ${response.status}`);
      }

      setPushResult({
        success: true,
        message: data.message || `FCM Broadcast successfully dispatched to users.`,
        simulated: data.simulated,
        isConfigured: data.isConfigured
      });

      // Clear fields on success
      setPushTitle('');
      setPushMessage('');
      setPushImageUrl('');
      setPushPostId('');

    } catch (err: any) {
      console.error("[FCM Broadcast Fail] Error:", err?.message);
      setPushResult({
        success: false,
        message: err?.message || "Internal transmission failure. Check console for details."
      });
    } finally {
      setSendingPush(false);
    }
  };

  // Inline Pin Editors inside Admin Console
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState('');

  // Publish New Pin Admin Panel Form states
  const [pubImageUrl, setPubImageUrl] = useState('');
  const [pubTitle, setPubTitle] = useState('');
  const [pubCaption, setPubCaption] = useState('');
  const [pubCategory, setPubCategory] = useState('Spiritual');
  const [pubTags, setPubTags] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [pubSuccess, setPubSuccess] = useState(false);

  // States to dynamically display size & aspect ratio of typed Image URL
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [imageMeta, setImageMeta] = useState<{ width: number; height: number; ratio: string } | null>(null);

  // Custom Category Creation States
  const [isAddingCustomCategory, setIsAddingCustomCategory] = useState(false);
  const [newCategoryTyped, setNewCategoryTyped] = useState('');

  const [authLoading, setAuthLoading] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [isCheckingUser, setIsCheckingUser] = useState(false);

  // Username update states
  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [tempUsername, setTempUsername] = useState('');
  const [isSavingUsername, setIsSavingUsername] = useState(false);
  const [usernameMessage, setUsernameMessage] = useState<string | null>(null);

  // Firestore Live Profile States
  const [dbUserProfile, setDbUserProfile] = useState<any>(null);
  const [dbLikedCount, setDbLikedCount] = useState(0);
  const [dbSavedCount, setDbSavedCount] = useState(0);

  useEffect(() => {
    if (isRealFirebase && db && currentUser) {
      // 1. users/{uid} से User Data पढ़ो
      const userRef = doc(db, 'users', currentUser.uid);
      const unsubscribeUser = onSnapshot(userRef, (snapshot) => {
        if (snapshot.exists()) {
          setDbUserProfile(snapshot.data());
          console.log("User Data loaded from Firestore users/{uid}");
        }
      }, (error) => {
        console.error("Firestore Error reading user profile:", error);
      });

      // 2. Liked Posts Count
      const qLikes = query(collection(db, 'likes'), where('uid', '==', currentUser.uid));
      const unsubscribeLikes = onSnapshot(qLikes, (snapshot) => {
        setDbLikedCount(snapshot.size);
      }, (error) => {
        console.error("Firestore Error reading liked count:", error);
      });

      // 3. Saved Posts Count
      const qSaves = query(collection(db, 'saved_posts'), where('uid', '==', currentUser.uid));
      const unsubscribeSaves = onSnapshot(qSaves, (snapshot) => {
        setDbSavedCount(snapshot.size);
      }, (error) => {
        console.error("Firestore Error reading saved count:", error);
      });

      return () => {
        unsubscribeUser();
        unsubscribeLikes();
        unsubscribeSaves();
      };
    } else {
      setDbUserProfile(null);
      setDbLikedCount(0);
      setDbSavedCount(0);
    }
  }, [currentUser, savedPinIds, userLikes]);

  // Sync My Uploads & Admin Moderation Queue
  useEffect(() => {
    if (!currentUser) {
      setMyUploads([]);
      setAdminQueue([]);
      return;
    }

    if (isRealFirebase && db) {
      // 1. Fetch user's own uploads
      const qMyUploads = query(collection(db, 'upload_queue'), where('uid', '==', currentUser.uid));
      const unsubscribeMyUploads = onSnapshot(qMyUploads, (snapshot) => {
        const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        items.sort((a: any, b: any) => {
          const tA = a.createdAt?.seconds || 0;
          const tB = b.createdAt?.seconds || 0;
          return tB - tA;
        });
        setMyUploads(items);
      }, (error) => {
        console.warn("Firestore error listening to user upload queue:", error);
      });

      // 2. If administrator, also listen to all pending uploads
      let unsubscribeAdminQueue = () => {};
      if (currentUser.isAdmin) {
        const qAdmin = query(collection(db, 'upload_queue'), where('moderationStatus', '==', 'pending'));
        unsubscribeAdminQueue = onSnapshot(qAdmin, (snapshot) => {
          const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
          items.sort((a: any, b: any) => {
            const tA = a.createdAt?.seconds || 0;
            const tB = b.createdAt?.seconds || 0;
            return tB - tA;
          });
          setAdminQueue(items);
        }, (error) => {
          console.warn("Firestore error listening to admin moderation queue:", error);
        });
      }

      return () => {
        unsubscribeMyUploads();
        unsubscribeAdminQueue();
      };
    } else {
      // Fallback for offline local state
      const loadLocalQueue = () => {
        try {
          const localItems = JSON.parse(localStorage.getItem('sumora_mock_upload_queue') || '[]');
          setMyUploads(localItems);
          
          if (currentUser.isAdmin) {
            const pending = localItems.filter((item: any) => item.moderationStatus === 'pending');
            setAdminQueue(pending);
          }
        } catch (e) {
          console.error(e);
        }
      };

      loadLocalQueue();
      window.addEventListener('storage', loadLocalQueue);
      return () => window.removeEventListener('storage', loadLocalQueue);
    }
  }, [currentUser]);

  const handleDeleteUpload = async (uploadId: string) => {
    if (isRealFirebase && db) {
      try {
        await deleteDoc(doc(db, 'upload_queue', uploadId));
        console.log("Deleted upload queue item:", uploadId);
      } catch (err) {
        console.error("Failed to delete upload queue item:", err);
      }
    } else {
      try {
        const localItems = JSON.parse(localStorage.getItem('sumora_mock_upload_queue') || '[]');
        const updated = localItems.filter((item: any) => item.id !== uploadId);
        localStorage.setItem('sumora_mock_upload_queue', JSON.stringify(updated));
        setMyUploads(updated);
        if (currentUser?.isAdmin) {
          setAdminQueue(updated.filter((item: any) => item.moderationStatus === 'pending'));
        }
      } catch (e) {
        console.error(e);
      }
    }
  };

  const handleApproveUpload = async (upload: any) => {
    if (isRealFirebase && db) {
      try {
        const newPostData = {
          imageUrl: upload.imageUrl || '',
          thumbnailUrl: upload.thumbnailUrl || getCloudinaryThumbnailUrl(upload.imageUrl || ''),
          title: upload.title || 'Untitled Post',
          caption: upload.description || upload.caption || '',
          category: upload.category || 'All',
          tags: upload.tags || [],
          likesCount: 0,
          comments: [],
          aspectRatio: upload.aspectRatio || 'aspect-[3/4]',
          moderationStatus: 'safe',
          createdAt: serverTimestamp(),
          author: {
            name: upload.authorName || (upload.author && upload.author.name) || 'Sumora Creator',
            avatar: (upload.author && upload.author.avatar) || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
            uid: upload.uid || (upload.author && upload.author.uid) || ''
          }
        };

        const postRef = await addDoc(collection(db, 'posts'), newPostData);
        console.log("Approved item published to posts:", postRef.id);

        await deleteDoc(doc(db, 'upload_queue', upload.id));
        setAdminNotification(`Successfully approved curation! Post published.`);
      } catch (err) {
        console.error("Failed to approve upload:", err);
      }
    } else {
      try {
        const newPin: Pin = {
          id: `custom-pin-${Date.now()}`,
          imageUrl: upload.imageUrl,
          thumbnailUrl: upload.thumbnailUrl || getCloudinaryThumbnailUrl(upload.imageUrl || ''),
          title: upload.title,
          description: upload.description,
          category: upload.category || 'All',
          aspectRatio: upload.aspectRatio || 'aspect-[3/4]',
          likesCount: 0,
          comments: [],
          author: {
            name: upload.authorName || 'Sumora Creator',
            avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop'
          },
          tags: upload.tags || []
        };
        if (onAddPin) {
          onAddPin(newPin);
        }

        const localItems = JSON.parse(localStorage.getItem('sumora_mock_upload_queue') || '[]');
        const updated = localItems.filter((item: any) => item.id !== upload.id);
        localStorage.setItem('sumora_mock_upload_queue', JSON.stringify(updated));
        setMyUploads(updated);
        setAdminQueue(updated.filter((item: any) => item.moderationStatus === 'pending'));
        setAdminNotification(`Successfully approved curation! Post added to feed.`);
      } catch (e) {
        console.error(e);
      }
    }
  };

  const handleRejectUpload = async (uploadId: string) => {
    if (isRealFirebase && db) {
      try {
        await deleteDoc(doc(db, 'upload_queue', uploadId));
        setAdminNotification(`Curation rejected and removed from queue.`);
      } catch (err) {
        console.error("Failed to reject upload:", err);
      }
    } else {
      try {
        const localItems = JSON.parse(localStorage.getItem('sumora_mock_upload_queue') || '[]');
        const updated = localItems.filter((item: any) => item.id !== uploadId);
        localStorage.setItem('sumora_mock_upload_queue', JSON.stringify(updated));
        setMyUploads(updated);
        setAdminQueue(updated.filter((item: any) => item.moderationStatus === 'pending'));
        setAdminNotification(`Curation rejected.`);
      } catch (e) {
        console.error(e);
      }
    }
  };

  useEffect(() => {
    if (currentUser) {
      setTempUsername(dbUserProfile?.name || currentUser.displayName || '');
      
      // Auto-open username edit mode if displayName is missing or is marked false in dbUserProfile (meaning a brand new user who needs customization)
      if (!currentUser.displayName || (dbUserProfile && dbUserProfile.hasSetCustomUsername === false)) {
        setIsEditingUsername(true);
      }
    }
  }, [currentUser, dbUserProfile]);

  useEffect(() => {
    try {
      setIsIframe(window !== window.parent);
    } catch (e) {
      setIsIframe(true);
    }
  }, []);

  const handleGoogleLogin = async () => {
    setLoginError(null);
    
    // Check if running in a native mobile APK / Capacitor container
    const isMobileApk = window.location.origin.includes('capacitor://') || 
                        (window.location.origin.includes('localhost') && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    
    // Web URL resolver
    const getWebUrl = () => {
      if (
        typeof window !== 'undefined' && 
        window.location.origin && 
        !window.location.origin.includes('capacitor://') && 
        !window.location.origin.includes('localhost') && 
        !window.location.origin.startsWith('file://')
      ) {
        let fullPath = window.location.origin + (window.location.pathname || '/');
        fullPath = fullPath.replace(/\/$/, '');
        localStorage.setItem('sumora_last_web_origin', fullPath);
        return fullPath;
      }
      const savedOrigin = localStorage.getItem('sumora_last_web_origin');
      if (
        savedOrigin && 
        !savedOrigin.includes('capacitor://') && 
        !savedOrigin.includes('localhost') && 
        !savedOrigin.startsWith('file://')
      ) {
        return savedOrigin;
      }
      
      if (import.meta.env.VITE_APP_URL) {
        let envUrl = import.meta.env.VITE_APP_URL.trim();
        if (!envUrl.includes('localhost') && !envUrl.includes('127.0.0.1')) {
          return envUrl.replace(/\/$/, '');
        }
      }
      return 'https://sumora.vedoworld.in';
    };

    if (isMobileApk) {
      if (!isRealFirebase || !auth) {
        setLoginError('Firebase is currently unconfigured or unavailable.');
        return;
      }
      setAuthLoading(true);
      setIsCheckingUser(true);
      try {
        // Sign out first to avoid cached session issues
        try {
          await signOut(auth);
        } catch (e) {
          console.warn('[Native Google Sign-In] SignOut warning:', e);
        }

        const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '1027856984949-6dblgr9ktjfq6souoi81019vnej3aubk.apps.googleusercontent.com';
        console.log('[Native Google Sign-In] Initiating native account picker with Client ID:', googleClientId);
        
        if (!googleClientId) {
          throw new Error('Google Web Client ID is missing. Please set VITE_GOOGLE_CLIENT_ID in your environment/build settings.');
        }

        let isPluginInitialized = false;
        let initErrorObj: any = null;

        console.log('[AUDIT] Calling GoogleSignIn.initialize() in ProfileTab...');
        try {
          await GoogleSignIn.initialize({
            clientId: googleClientId,
            // @ts-ignore
            serverClientId: googleClientId,
          });
          isPluginInitialized = true;
          console.log('[AUDIT] GoogleSignIn.initialize() resolved successfully in ProfileTab.');
          console.log('[AUDIT] Post-Initialize actual runtime config values in ProfileTab:', {
            passedClientId: googleClientId,
            passedServerClientId: googleClientId
          });
        } catch (initErr: any) {
          initErrorObj = initErr;
          console.error('[AUDIT] GoogleSignIn.initialize() failed in ProfileTab!', initErr);
          try {
            console.error('[AUDIT] Initialize Error Full Properties in ProfileTab:', JSON.stringify(initErr, Object.getOwnPropertyNames(initErr), 2));
          } catch (_) {}
        }

        console.log('[AUDIT] Before signIn() call in ProfileTab, checking state:', {
          isPluginInitialized,
          initError: initErrorObj ? (initErrorObj.message || String(initErrorObj)) : null
        });

        if (!isPluginInitialized && initErrorObj) {
          throw new Error(`GoogleSignIn.initialize() failed: ${initErrorObj.message || String(initErrorObj)}`);
        }

        console.log('[AUDIT] Invoking GoogleSignIn.signIn() in ProfileTab...');
        // Native Google Sign-In using Capawesome (Credential Manager / Identity Services)
        const result = await GoogleSignIn.signIn();
        console.log('[AUDIT] GoogleSignIn.signIn() returned response successfully in ProfileTab.');
        
        const idToken = result.idToken;
        if (!idToken) {
          throw new Error('Google Sign-In succeeded but no ID Token was received. Please ensure VITE_GOOGLE_CLIENT_ID is set correctly.');
        }
        
        console.log('[Native Google Sign-In] Successfully received Google ID Token. Authenticating with Firebase...');
        const credential = GoogleAuthProvider.credential(idToken);
        const firebaseResult = await signInWithCredential(auth, credential);
        
        if (firebaseResult.user) {
          const userObj: User = {
            uid: firebaseResult.user.uid,
            displayName: firebaseResult.user.displayName,
            email: firebaseResult.user.email,
            photoURL: firebaseResult.user.photoURL
          };
          onLogin(userObj);
          console.log('[Native Google Sign-In] Firebase authentication successful:', firebaseResult.user.email);
          
          setSuccessToast("LOGIN successful");
          setTimeout(() => {
            setSuccessToast(null);
          }, 5000);
        }
      } catch (err: any) {
        console.error('[Native Google Sign-In] Native authentication exception stack trace:', err);
        if (err && typeof err === 'object') {
          try {
            console.error('[Native Google Sign-In] FULL ERROR PROPERTIES:', JSON.stringify(err, Object.getOwnPropertyNames(err), 2));
          } catch (inspectErr) {
            console.error('[Native Google Sign-In] Error inspecting object:', inspectErr);
          }
        }

        const errMsg = err?.message || String(err);
        const isUserCancelCode = err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request';
        
        // We only silent-ignore cancellation if it is on WEB and not an APK.
        // On APK, "cancelled" or "cancel" can be thrown by the Credential Manager on Android if there is a SHA-1 fingerprint or Client ID mismatch!
        if (!isMobileApk && (
          errMsg.includes('cancelled') || 
          errMsg.includes('cancel') || 
          errMsg.includes('closed') ||
          isUserCancelCode
        )) {
          setLoginError(null);
        } else {
          const code = err?.code || err?.statusCode || '';
          let detailStr = `🚨 FIREBASE/GOOGLE AUTH FAIL:\n`;
          detailStr += `• Code: ${code || 'N/A'}\n`;
          detailStr += `• Message: ${errMsg}\n`;
          try {
            detailStr += `• Full Exception Details: ${JSON.stringify(err)}\n`;
          } catch (_) {
            detailStr += `• Full Exception Details: ${String(err)}\n`;
          }
          detailStr += `• Error Keys: ${JSON.stringify(Object.keys(err || {}))}\n`;
          detailStr += `\n🔍 TROUBLESHOOTING ACTIONS:`;
          
          const lowerMsg = errMsg.toLowerCase();
          const lowerCode = String(code).toLowerCase();
          
          if (lowerMsg.includes('cancelled') || lowerMsg.includes('canceled') || lowerMsg.includes('cancel') || lowerMsg.includes('closed')) {
            detailStr += `\n\n⚠️ NOTE ON ANDROID 'CANCELLED' ERRORS:`;
            detailStr += `\nOn Android, Google Credential Manager aborts and throws a generic "cancelled" or "cancel" exception if any of these configuration details are mismatched:`;
            detailStr += `\n1. SHA-1/SHA-256 Fingerprint: Make sure the Release and Debug SHA fingerprints of your APK keystore are added inside your Firebase Project Settings -> Android App.`;
            detailStr += `\n2. Google Play Console: If you use Google Play App Signing, make sure you copy the SHA-1 from Play Console and add it to Firebase.`;
            detailStr += `\n3. Web Client ID: Ensure VITE_GOOGLE_CLIENT_ID matches the CLIENT ID of type "Web Application" (not Android client) in the Google Cloud/Firebase console.`;
          } else if (lowerMsg.includes('developer_error') || lowerMsg.includes('10') || lowerMsg.includes('12500') || lowerCode.includes('developer_error')) {
            detailStr += `\n1. SHA-1 Fingerprint mismatch. Ensure both the Release AND Debug SHA-1 keystore fingerprints are registered in your Firebase Android App settings.\n`;
            detailStr += `2. Google Cloud OAuth settings must match. Ensure the OAuth 2.0 Client ID of type "Web Application" in your Google Cloud Console has the correct configuration and that VITE_GOOGLE_CLIENT_ID matches it exactly.\n`;
            detailStr += `3. Confirm that google-services.json matches your Firebase app and is updated in your android/app directory.`;
          } else if (lowerMsg.includes('invalid-credential') || lowerCode.includes('invalid-credential') || lowerMsg.includes('invalid_grant')) {
            detailStr += `\n1. Web Client ID mismatch. Ensure VITE_GOOGLE_CLIENT_ID matches the correct client ID configured as web client in Firebase.\n`;
            detailStr += `2. Make sure the API key used in firebase initialization matches the Android app bundle identifier.`;
          } else {
            detailStr += `\n1. Ensure the SHA-1 fingerprints for this build are uploaded in Firebase.\n`;
            detailStr += `2. Double check if Google Play App Signing is enabled, and if so, copy the SHA-1 fingerprint from Play Console to your Firebase console.\n`;
            detailStr += `3. Ensure VITE_GOOGLE_CLIENT_ID is correct (Web Client ID, not Android Client ID).`;
          }
          
          setLoginError(detailStr);
        }
      } finally {
        setAuthLoading(false);
        setIsCheckingUser(false);
      }
      return;
    }

    if (!isRealFirebase || !auth || !googleProvider) {
      console.log('Detected unconfigured Firebase environment. Secure authenticated logins require a valid Firebase setup.');
      setLoginError('Firebase is currently unconfigured or unavailable. Only authenticated secure Google logins can be processed.');
      return;
    }

    try {
      setIsCheckingUser(true);
      
      // Force sign-out before triggering key authentication to prevent auto-reusing credentials
      try {
        await signOut(auth);
        console.log('[FIREBASE AUDIT] Pre-login web session signed out successfully.');
      } catch (soErr) {
        console.warn('[FIREBASE AUDIT] Pre-login web signout error bypassed:', soErr);
      }

      // Configure Google Auth provider to always force Google Account selection
      googleProvider.setCustomParameters({
        prompt: 'select_account'
      });

      console.log('Initiating Google Login via popup with forced select_account prompt...');
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        const userObj: User = {
          uid: result.user.uid,
          displayName: result.user.displayName,
          email: result.user.email,
          photoURL: result.user.photoURL
        };
        onLogin(userObj);
        console.log('Firebase Google auth successful:', result.user.email);
        
        // Trigger highly visible "LOGIN successful" popup toast
        setSuccessToast("LOGIN successful");
        setTimeout(() => {
          setSuccessToast(null);
        }, 5000);
      }
    } catch (err: any) {
      console.error('Firebase Auth error context details:', err);
      
      const errCode = err?.code || '';
      const errMsg = err?.message || '';
      
      if (
        errCode === 'auth/popup-closed-by-user' || 
        errCode === 'auth/cancelled-popup-request' ||
        errMsg.includes('popup-closed-by-user') ||
        errMsg.includes('cancelled-popup-request')
      ) {
        // Quietly fail or reset, do not show any warnings to the user
        setLoginError(null);
      } else {
        setLoginError(err?.message || 'Google Sign-In failed. Please try again.');
        // Auto-dismiss the error box after 6 seconds
        setTimeout(() => {
          setLoginError(null);
        }, 6000);
      }
    } finally {
      setIsCheckingUser(false);
    }
  };

  const handleLogoutAction = async () => {
    if (currentUser && isRealFirebase && auth) {
      try {
        await signOut(auth);
      } catch (e) {
        console.error('Error signing out:', e);
      }
    }
    localStorage.removeItem('sumora_user');
    onLogout();
  };

  const handleSaveUsername = async () => {
    if (!tempUsername.trim()) {
      setUsernameMessage("Username cannot be empty!");
      return;
    }
    setIsSavingUsername(true);
    setUsernameMessage(null);
    try {
      const cleanedName = tempUsername.trim();
      const generatedUsername = cleanedName.toLowerCase().replace(/[^a-z0-9]/g, '');

      // 1. Sync User data to Firestore users/{uid}
      if (isRealFirebase && db && currentUser) {
        const userRef = doc(db, 'users', currentUser.uid);
        await setDoc(userRef, {
          name: cleanedName,
          username: generatedUsername,
          hasSetCustomUsername: true
        }, { merge: true });
        console.log("Successfully updated custom user profile inside users/{uid} in Firestore.");
      }

      // 2. Update active Firebase Auth database if currentUser exists (e.g. on web)
      if (isRealFirebase && auth && auth.currentUser) {
        await updateProfile(auth.currentUser, {
          displayName: cleanedName
        });
      }

      // 3. Sync local state
      const updatedUser = {
        ...currentUser!,
        displayName: cleanedName
      };
      // Save revised user back to localStorage for APK local persistence
      localStorage.setItem('sumora_user', JSON.stringify(updatedUser));
      onLogin(updatedUser);

      setIsEditingUsername(false);
      setUsernameMessage("Username saved successfully!");
      setTimeout(() => setUsernameMessage(null), 4000);
    } catch (err: any) {
      console.error('Error updating profile displayName:', err);
      setUsernameMessage(`Error: ${err.message || String(err)}`);
    } finally {
      setIsSavingUsername(false);
    }
  };

  const handleAddNewCategoryConfirm = () => {
    const cleaned = newCategoryTyped.trim();
    if (!cleaned) {
      alert("Please enter a category name!");
      return;
    }
    const formatted = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    onAddCustomCategory(formatted);
    setPubCategory(formatted);
    setIsAddingCustomCategory(false);
    setNewCategoryTyped('');
  };

  const validateImageUrl = (url: string): boolean => {
    if (!url) return false;
    const trimmed = url.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      return false;
    }
    
    // Check path for standard image extensions (.jpg, .jpeg, .png, .webp, .gif, .svg, .avif etc)
    const cleanPath = trimmed.split('?')[0].split('#')[0].toLowerCase();
    const endsWithExt = /\.(jpg|jpeg|png|webp|gif|svg|bmp|tiff|avif)$/i.test(cleanPath);
    
    // Check URL queries or parameter contents
    const containsExt = trimmed.toLowerCase().includes('.jpg') || 
                        trimmed.toLowerCase().includes('.jpeg') || 
                        trimmed.toLowerCase().includes('.png') || 
                        trimmed.toLowerCase().includes('.webp') ||
                        trimmed.toLowerCase().includes('format=jpg') ||
                        trimmed.toLowerCase().includes('format=jpeg') ||
                        trimmed.toLowerCase().includes('format=png') ||
                        trimmed.toLowerCase().includes('format=webp');
                        
    // Reliable remote direct image CDNs
    const containsDirectCDN = trimmed.includes('images.unsplash.com') || 
                              trimmed.includes('unsplash.com/photo-') || 
                              trimmed.includes('googleusercontent.com') ||
                              trimmed.includes('storage.googleapis.com') ||
                              trimmed.includes('firebaseapp.com');

    return endsWithExt || containsExt || containsDirectCDN;
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubImageUrl.trim() || !pubTitle.trim()) {
      alert("Image URL and Title are required!");
      return;
    }

    if (!validateImageUrl(pubImageUrl)) {
      alert("Validation Error: Please provide a valid direct image URL (extension .jpg, .jpeg, .png, .webp required)!");
      return;
    }

    setIsPublishing(true);
    setPubSuccess(false);

    const tagsArray = pubTags
      .split(',')
      .map(tag => tag.trim().toLowerCase())
      .filter(tag => tag !== '');

    const newPin: Pin = {
      id: `custom-pin-${Date.now()}`,
      title: pubTitle.trim(),
      description: pubCaption.trim() || 'No caption description provided.',
      imageUrl: pubImageUrl.trim(),
      thumbnailUrl: getCloudinaryThumbnailUrl(pubImageUrl.trim()),
      category: pubCategory,
      aspectRatio: 'aspect-[3/4]',
      likesCount: 0,
      comments: [],
      author: {
        name: currentUser?.displayName || 'System Admin',
        avatar: currentUser?.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
        email: currentUser?.email || ''
      },
      tags: tagsArray.length ? tagsArray : [pubCategory.toLowerCase()]
    };

    // Delegate all post saving work to parent onAddPin to centralize database logic
    if (onAddPin) {
      onAddPin(newPin);
    }

    // Done! Successful notification
    setIsPublishing(false);
    setPubSuccess(true);
    setPubImageUrl('');
    setPubTitle('');
    setPubCaption('');
    setPubTags('');
    setAdminNotification(`Successfully published pin into Firestore 'posts' feed!`);

    setTimeout(() => {
      setPubSuccess(false);
    }, 5000);
  };

  // Saved pins selection from entire grid
  const savedPins = allPins.filter(pin => savedPinIds.includes(pin.id));
  const likedPins = allPins.filter(pin => userLikes && !!userLikes[pin.id]);

  // Determine current feed items based on subtab
  const feedItems = activeSubTab === 'saved' ? savedPins : likedPins;

  return (
    <div className={!currentUser ? "w-full max-w-sm mx-auto h-[calc(100vh-140px)] flex flex-col justify-center items-center overflow-hidden text-white" : "w-full max-w-5xl mx-auto py-6 px-4 text-white min-h-[75vh]"}>
      <AnimatePresence>
        {(isCheckingUser || authLoading) ? (
          /* PRECISE VERIFICATION CHECKING SCREEN */
          <motion.div
            key="checking-card"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center text-center w-full max-w-sm mx-auto bg-zinc-900/60 p-8 rounded-3xl border border-zinc-800 shadow-2xl overflow-hidden min-h-[300px]"
          >
            <div className="relative mb-6">
              <SumoraLogo className="w-16 h-16 animate-pulse" />
              <div className="absolute inset-0 rounded-full border-4 border-t-white border-zinc-850 animate-spin pointer-events-none" />
            </div>
            <h3 className="text-xl font-black tracking-tight text-white font-sans">
              Checking details...
            </h3>
            <p className="text-zinc-400 text-xs font-sans tracking-wide mt-2 leading-relaxed max-w-[245px] mx-auto">
              Verifying user profile and loading database credentials. Just a microsecond.
            </p>
          </motion.div>
        ) : !currentUser ? (
          /* LOGIN PROMPT SCREEN */
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center text-center w-full max-w-sm mx-auto bg-zinc-900/60 p-6 rounded-3xl border border-zinc-800 shadow-2xl overflow-hidden"
          >
            {/* SVG Logo and Brand name below it */}
            <div className="flex flex-col items-center mb-6">
              <SumoraLogo className="w-16 h-16 drop-shadow-xl mb-2" />
              <h2 className="text-3xl font-extrabold tracking-tight font-sans text-white">
                Sumora
              </h2>
              <p className="text-zinc-400 text-[10px] max-w-xs mt-1.5 leading-relaxed font-sans">
                Welcome! Sign in to view original curations, leave comments, and customize pins.
              </p>
            </div>

            <div className="flex items-center justify-center w-full">
              {/* Google Sign-In Button */}
              <button
                onClick={handleGoogleLogin}
                className="w-full px-6 py-2.5 rounded-xl bg-white hover:bg-zinc-100 text-black font-bold text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-transform active:scale-95 text-nowrap border border-zinc-200"
              >
                <svg className="w-4 h-4 mr-1" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.84z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
                </svg>
                <span>Login with Google</span>
              </button>
            </div>

            {/* Detailed login error helper block - Keeps login user informed if domain/key fails */}
            {loginError && (
              <div className="mt-4 p-3 bg-zinc-950/90 border border-zinc-700 rounded-2xl w-full text-left font-sans shadow-xl max-h-40 overflow-y-auto">
                <div className="flex gap-2 text-zinc-400 font-bold text-xs mb-1 items-center">
                  <AlertCircle className="w-4 h-4 text-white" />
                  <span>LOGIN SIGN-IN MESSAGE</span>
                </div>
                <p className="whitespace-pre-wrap font-mono text-[9px] text-zinc-350 break-words bg-zinc-900 px-2 py-2 rounded border border-zinc-850 leading-snug">
                  {loginError}
                </p>
                {(loginError.includes('unauthorized-domain') || loginError.includes('auth/unauthorized-domain') || loginError.toLowerCase().includes('unauthorized')) && (
                  <div className="text-[9px] text-zinc-450 leading-normal mt-2 space-y-1 flex flex-col">
                    <p>💡 <strong className="text-white">Authorized Domain Action Required:</strong> Add this domain in your Firebase console to enable Google integration:</p>
                    <div className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg font-mono text-[9px] text-white select-all text-center uppercase tracking-wider">
                      {window.location.hostname || 'ais-dev-x2lza6kwhtkp7u3w5ay3by-639646888966.asia-east1.run.app'}
                    </div>
                  </div>
                )}
                {(loginError.includes('popup-blocked') || loginError.includes('cancelled-popup-request') || loginError.toLowerCase().includes('pending promise')) && (
                  <p className="text-[9px] text-zinc-450 leading-normal mt-2">
                    💡 <strong>Iframe Popup Help:</strong> Popups are blocked in the inline workspace iframe wrapper. Click the <strong>↗ Open in new window</strong> button at the top-right of your screen to log in instantly.
                  </p>
                )}
              </div>
            )}


          </motion.div>
        ) : (showAdminPanel && currentUser?.isAdmin) ? (
          /* ADMIN DASHBOARD VIEWPORT */
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-2xl mx-auto space-y-6 text-left select-none selection:bg-white selection:text-black pb-12"
          >
            {/* Header row */}
            <div className="flex items-center justify-between border-b border-zinc-850 pb-5">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setShowAdminPanel(false);
                    setAdminNotification(null);
                  }}
                  className="w-10 h-10 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 rounded-full flex items-center justify-center transition-all cursor-pointer"
                  title="Go Back to Profile"
                >
                  <ArrowLeft className="w-4 h-4 text-white" />
                  <span className="text-zinc-200 font-extrabold text-sm ml-0.5">←</span>
                </button>
                <div>
                  <h2 className="text-2xl font-black text-white font-sans flex items-center gap-2 tracking-tight">
                    <ShieldCheck className="w-6 h-6 text-white stroke-[2.5px]" /> Admin Control center
                  </h2>
                  <p className="text-[10px] text-zinc-550 font-mono tracking-widest uppercase">SUMORA APPLICATION MANAGEMENT ENGINE</p>
                </div>
              </div>

              <button
                onClick={() => {
                  setShowAdminPanel(false);
                  setAdminNotification(null);
                }}
                className="px-4 py-2 bg-zinc-900 border border-zinc-800 rounded-full hover:bg-zinc-800 hover:text-white text-zinc-400 font-bold text-xs cursor-pointer transition-all"
              >
                Exit Console
              </button>
            </div>

            {/* Notification alert toast */}
            {adminNotification && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-3 bg-zinc-950 border border-zinc-800 text-zinc-300 font-mono text-[10px] rounded-xl flex items-center justify-between shadow-xl"
              >
                <span>🚀 ALERT: {adminNotification}</span>
                <button onClick={() => setAdminNotification(null)} className="p-1 hover:bg-zinc-900 rounded-full text-zinc-400">
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}

            {/* High Performance Analytics Row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-zinc-950 border border-zinc-900 rounded-2xl flex flex-col justify-between h-24 shadow-md">
                <span className="text-[9px] text-zinc-550 font-mono uppercase tracking-widest">Active Curations</span>
                <span className="text-3xl font-black text-white">{allPins.length}</span>
              </div>
              <div className="p-4 bg-zinc-950 border border-zinc-900 rounded-2xl flex flex-col justify-between h-24 shadow-md">
                <span className="text-[9px] text-zinc-550 font-mono uppercase tracking-widest">System Saves</span>
                <span className="text-3xl font-black text-white">{savedPinIds.length}</span>
              </div>
              <div className="p-4 col-span-2 sm:col-span-1 bg-zinc-950 border border-zinc-900 rounded-2xl flex flex-col justify-between h-24 shadow-md">
                <span className="text-[9px] text-zinc-550 font-mono uppercase tracking-widest">Node Engine Port</span>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-sm font-black text-zinc-200">PORT: 3000 (LIVE)</span>
                </div>
              </div>
            </div>

            {/* PENDING CURATIONS MODERATION QUEUE (ADMIN-ONLY) */}
            <div className="p-6 bg-zinc-950 border border-zinc-900 rounded-2xl space-y-4 shadow-xl text-left">
              <div className="border-b border-zinc-900 pb-2 flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2 font-sans">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 stroke-[2.5px]" /> Moderation Queue
                </h3>
                <span className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono px-2 py-0.5 rounded-full font-black uppercase tracking-wider">
                  {adminQueue.length} Pending Approval
                </span>
              </div>

              {adminQueue.length === 0 ? (
                <p className="text-zinc-500 text-xs text-center py-4 font-sans">
                  Hurray! There are no pending aesthetic submissions in the moderation queue.
                </p>
              ) : (
                <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
                  {adminQueue.map((item) => (
                    <div key={item.id} className="p-4 bg-zinc-900/50 border border-zinc-850 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-16 rounded-lg overflow-hidden bg-zinc-950 shrink-0">
                          <img src={(item.thumbnailUrl || item.imageUrl) || undefined} alt={item.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        </div>
                        <div>
                          <h4 className="text-xs font-extrabold text-white">{item.title}</h4>
                          <p className="text-[10px] text-zinc-500 font-mono mt-0.5">By {item.authorName || 'Sumora Creator'}</p>
                          <p className="text-[11px] text-zinc-400 line-clamp-1 mt-1 font-sans">{item.description}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                        <button
                          onClick={() => handleApproveUpload(item)}
                          className="flex-1 sm:flex-initial px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full font-black text-[10px] uppercase transition-all flex items-center justify-center gap-1 cursor-pointer border-0"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3px]" />
                          <span>Approve</span>
                        </button>
                        <button
                          onClick={() => handleRejectUpload(item.id)}
                          className="flex-1 sm:flex-initial px-3.5 py-2 bg-zinc-800 hover:bg-rose-950/40 hover:text-rose-400 text-zinc-400 border border-zinc-700/50 rounded-full font-black text-[10px] uppercase transition-all flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 stroke-[3px]" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* PUBLISH NEW PIN CURATION FORM */}
            <div className="p-6 bg-zinc-950 border border-zinc-900 rounded-2xl space-y-4 shadow-xl">
              <div className="border-b border-zinc-900 pb-2 flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-zinc-300 stroke-[3px]" /> Publish New Curation
                </h3>
                <span className="text-[10px] text-zinc-550 font-mono uppercase tracking-widest">REAL-TIME FIRESTORE PUBLISHING</span>
              </div>

              <form onSubmit={handlePublishPost} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Title field */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Title *</label>
                    <input
                      type="text"
                      required
                      placeholder="Enter beautiful title..."
                      value={pubTitle}
                      onChange={(e) => setPubTitle(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                  </div>

                  {/* Image URL field */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Image URL *</label>
                    <input
                      type="url"
                      required
                      placeholder="https://images.unsplash.com/... or similar"
                      value={pubImageUrl}
                      onChange={(e) => setPubImageUrl(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                    {pubImageUrl && (
                      <div className="mt-1 flex items-center gap-1.5">
                        {validateImageUrl(pubImageUrl) ? (
                          <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Direct URL format valid
                          </span>
                        ) : (
                          <span className="text-[10px] text-rose-400 font-medium flex items-center gap-1">
                            <X className="w-3.5 h-3.5" /> Invalid Image URL (.jpg, .jpeg, .png, .webp required)
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Caption field */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Caption Description</label>
                  <textarea
                    placeholder="Describe this beautiful artwork or photograph for the community..."
                    rows={2}
                    value={pubCaption}
                    onChange={(e) => setPubCaption(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Category Selection Dropdown */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Category</label>
                    <select
                      value={pubCategory}
                      onChange={(e) => {
                        if (e.target.value === 'ADD_NEW_OPTION') {
                          setIsAddingCustomCategory(true);
                        } else {
                          setPubCategory(e.target.value);
                          setIsAddingCustomCategory(false);
                        }
                      }}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-xs focus:outline-hidden focus:border-white transition-all text-white appearance-none"
                    >
                      {allCategories.filter(c => c !== 'All').map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                      <option value="ADD_NEW_OPTION">+ Add Custom Category...</option>
                    </select>

                    {isAddingCustomCategory && (
                      <div className="mt-2 p-3.5 rounded-xl bg-zinc-950/95 border border-zinc-900 space-y-2 animate-fadeIn">
                        <label className="text-[9px] font-bold text-zinc-400 font-mono uppercase tracking-wider block">Create New Category</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="e.g. Minimalist, 3D Render"
                            value={newCategoryTyped}
                            onChange={(e) => setNewCategoryTyped(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddNewCategoryConfirm();
                              }
                            }}
                            className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-hidden focus:border-zinc-700"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={handleAddNewCategoryConfirm}
                            className="px-3 py-1.5 rounded-lg bg-white text-black font-black text-[10px] hover:bg-zinc-200 transition-all cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsAddingCustomCategory(false);
                              setNewCategoryTyped('');
                              const fallback = allCategories.filter(c => c !== 'All')[0] || 'Spiritual';
                              setPubCategory(fallback);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-[10px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Tags input string */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Tags (Comma-separated)</label>
                    <input
                      type="text"
                      placeholder="e.g. spiritual, krishnalove, modern"
                      value={pubTags}
                      onChange={(e) => setPubTags(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                  </div>
                </div>

                {/* Real-time image URL preview box */}
                {pubImageUrl && (
                  <div className="space-y-2.5 p-4 bg-zinc-950/80 rounded-2xl border border-zinc-900 shadow-inner">
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                      <span className="text-zinc-500 uppercase tracking-widest">LIVE DISCOVER WORKSPACE PREVIEW</span>
                      {validateImageUrl(pubImageUrl) ? (
                        <span className="text-emerald-400 flex items-center gap-1.5 px-2 py-0.5 bg-emerald-950/30 border border-emerald-900 rounded-md">
                          <Check className="w-3 h-3 stroke-[3.5px]" /> FORMAT VALID
                        </span>
                      ) : (
                        <span className="text-rose-400 flex items-center gap-1.5 px-2 py-0.5 bg-rose-950/30 border border-rose-900 rounded-md">
                          <X className="w-3 h-3 stroke-[3.5px]" /> DIRECT IMAGE EXTENSION REQUIRED
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4.5 items-start pt-1">
                      {/* Interactive dynamic preview card */}
                      <div className="relative w-full sm:w-40 bg-zinc-900 rounded-xl overflow-hidden border border-zinc-850 flex-shrink-0 shadow-md">
                        <img
                          src={pubImageUrl || undefined}
                          alt="Curation Live Preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-auto block object-cover max-h-64 sm:max-h-56"
                          onLoad={(e) => {
                            const img = e.currentTarget;
                            const w = img.naturalWidth;
                            const h = img.naturalHeight;
                            setImageMeta({ width: w, height: h, ratio: (w / h).toFixed(2) });
                            setPreviewLoaded(true);
                          }}
                          onError={() => {
                            setPreviewLoaded(false);
                            setImageMeta(null);
                          }}
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/90 to-transparent p-2">
                          <span className="bg-white/95 text-zinc-950 text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase scale-90 inline-block">{pubCategory}</span>
                        </div>
                      </div>

                      {/* Dimensions Metadata & Live Text Details */}
                      <div className="flex-1 space-y-2.5 min-w-0">
                        <div>
                          <h4 className="text-xs font-black text-white truncate">{pubTitle || 'Curation Title placeholder'}</h4>
                          <p className="text-[10.5px] text-zinc-400 line-clamp-2 mt-0.5 leading-relaxed">{pubCaption || 'No caption description provided.'}</p>
                        </div>
                        
                        {pubTags && (
                          <div className="flex flex-wrap gap-1">
                            {pubTags.split(',').map((tag, idx) => (
                              tag.trim() && (
                                <span key={idx} className="bg-zinc-900 text-zinc-400 text-[9px] px-2 py-0.5 rounded-md font-mono border border-zinc-850/50">
                                  #{tag.trim().toLowerCase()}
                                </span>
                              )
                            ))}
                          </div>
                        )}

                        {/* Image Geometry Info Badge */}
                        {previewLoaded && imageMeta ? (
                          <div className="pt-2 border-t border-zinc-900 space-y-1.5">
                            <div className="text-[9px] font-mono text-zinc-550 uppercase tracking-wider">NATURAL LOADED SIZE:</div>
                            <div className="inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 bg-zinc-900 border border-zinc-850 rounded-lg text-[9.5px] font-mono text-zinc-200">
                              <span className="text-emerald-400 font-black">{imageMeta.width}w</span> 
                              <span className="text-zinc-650">x</span> 
                              <span className="text-emerald-400 font-black">{imageMeta.height}h</span>
                              <span className="text-zinc-600">|</span>
                              <span className="text-zinc-400">Ratio: <strong className="text-white">{imageMeta.ratio}</strong></span>
                            </div>
                            <p className="text-[9px] text-zinc-500 italic mt-1 leading-normal">
                              🎯 Real-time render preserves native proportions without stretch or cropping.
                            </p>
                          </div>
                        ) : (
                          <div className="pt-2 text-[9px] text-zinc-550 italic font-sans flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse"></span>
                            Waiting for image resolution metadata... Ensure image is a valid direct link.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Form submit/Publish buttons row */}
                <div className="flex items-center justify-end pt-2 border-t border-zinc-900 gap-3">
                  {pubSuccess && (
                    <span className="text-[10px] font-bold text-emerald-400 font-mono mr-auto flex items-center gap-1 bg-emerald-950/40 border border-emerald-900 px-3 py-1.5 rounded-lg">
                      <Check className="w-3.5 h-3.5" /> Published successfully!
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={isPublishing || !pubTitle.trim() || !pubImageUrl.trim()}
                    className="px-5 py-2.5 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-black text-xs transition-all flex items-center gap-1 cursor-pointer active:scale-97"
                  >
                    {isPublishing ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-spin" /> Publishing...
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5 stroke-[3px]" /> Publish Pin
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* BROADCAST PUSH NOTIFICATION (FCM) FORM */}
            <div className="p-6 bg-zinc-950 border border-zinc-900 rounded-2xl space-y-4 shadow-xl">
              <div className="border-b border-zinc-900 pb-2 flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-zinc-300" /> Broadcast Push Notification (FCM)
                </h3>
                <span className="text-[10px] text-zinc-550 font-mono uppercase tracking-widest">PRODUCTION FCM MULTICAST BROADCASTER</span>
              </div>

              <form onSubmit={handleSendFcmBroadcast} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Notification Title */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Notification Title *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. New spiritual curation uploaded!"
                      value={pushTitle}
                      onChange={(e) => setPushTitle(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                  </div>

                  {/* Optional Image Url */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Notification Image URL (Optional)</label>
                    <input
                      type="text"
                      placeholder="https://images.unsplash.com/... or blank"
                      value={pushImageUrl}
                      onChange={(e) => setPushImageUrl(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white"
                    />
                  </div>
                </div>

                {/* Message Body */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Message Description *</label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Type the message body to push on all devices..."
                    value={pushMessage}
                    onChange={(e) => setPushMessage(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs focus:outline-hidden focus:border-white focus:ring-1 focus:ring-white transition-all text-white resize-none"
                  />
                </div>

                {/* Deep-Linked post picker */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-400 font-mono uppercase tracking-wider">Post Link Tapping Redirection (Optional)</label>
                  <select
                    value={pushPostId}
                    onChange={(e) => setPushPostId(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-xs focus:outline-hidden focus:border-white transition-all text-white"
                  >
                    <option value="">No redirect (Opens standard App layout)</option>
                    {allPins.map(pin => (
                      <option key={pin.id} value={pin.id}>
                        {pin.title ? `"${pin.title}" (${pin.category || 'All'})` : `Post ID: ${pin.id}`}
                      </option>
                    ))}
                  </select>
                  <p className="text-[9.5px] text-zinc-550 leading-relaxed">
                    💡 Clicking the notification on device will instantly pop up details for this selected curation post.
                  </p>
                </div>

                {/* Error/Success Feedbacks */}
                {pushResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-4 rounded-2xl border text-xs leading-relaxed space-y-2 ${
                      !pushResult.success
                        ? 'bg-rose-950/30 border-rose-900/60 text-rose-300'
                        : pushResult.simulated
                          ? 'bg-amber-950/20 border-amber-900/50 text-amber-300'
                          : 'bg-emerald-950/30 border-emerald-900/60 text-emerald-300'
                    }`}
                  >
                    <div className="flex gap-2 items-start">
                      {!pushResult.success ? (
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
                      ) : pushResult.simulated ? (
                        <Sparkles className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-400" />
                      ) : (
                        <Check className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-400" />
                      )}
                      <div>
                        <p className="font-extrabold font-sans tracking-wide uppercase text-[10.5px]">
                          {!pushResult.success 
                            ? 'Transmission Failed' 
                            : pushResult.simulated 
                              ? 'Sandbox Mode Active' 
                              : 'Real Broadcast Dispatched!'}
                        </p>
                        <p className="text-[11px] mt-1 font-medium leading-relaxed">
                          {pushResult.message}
                        </p>
                      </div>
                    </div>

                    {/* Step-by-step guidance block for sandbox simulation configuration */}
                    {pushResult.success && pushResult.simulated && !pushResult.isConfigured && (
                      <div className="mt-3 pt-3 border-t border-amber-900/30 bg-black/40 p-3 rounded-xl space-y-2 text-[10px] text-zinc-300 font-sans">
                        <p className="font-bold text-amber-400">💡 Mobile Push Se Real Notification Kaise Bhejein:</p>
                        <ol className="list-decimal list-inside space-y-1.5 text-zinc-400 font-medium">
                          <li>Head to <a href="https://console.firebase.google.com/" target="_blank" rel="noreferrer" className="text-white underline hover:text-amber-400">Firebase Console</a>, aur apna project <span className="text-white font-semibold">vedo-6afb8</span> select karein.</li>
                          <li><span className="text-white font-semibold">Project Settings ➔ Service Accounts</span> tab par jayein.</li>
                          <li><span className="text-white font-semibold">"Generate New Private Key"</span> button par click karke JSON credential file download karein.</li>
                          <li>Us JSON file ka pura content copy karein.</li>
                          <li>AI Studio panel me upar right side me <span className="text-white font-semibold">Settings / Environment Variables</span> me jayein.</li>
                          <li>Naya variable add karein: Name: <code className="bg-zinc-900 text-amber-400 px-1 py-0.5 rounded font-mono text-[9px]">FIREBASE_SERVICE_ACCOUNT_KEY</code>, aur Value me copy kiya hua JSON paste karke save karein.</li>
                        </ol>
                        <p className="text-[9px] text-amber-500/80 font-medium italic mt-1">
                          Note: Settings me value save karne ke baad, aapka preview app direct aapke real devices par real push notifications bhejne lagega!
                        </p>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Cancel/Submit actions row */}
                <div className="flex items-center justify-end pt-2 border-t border-zinc-900">
                  <button
                    type="submit"
                    disabled={sendingPush || !pushTitle.trim() || !pushMessage.trim()}
                    className="px-5 py-2.5 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-black text-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-97"
                  >
                    {sendingPush ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-spin" /> Broadcasting...
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" /> Broadcast Push Notification
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Curation Moderation Board */}
            <div className="space-y-3 pt-2">
              <div className="flex items-baseline justify-between border-b border-zinc-900 pb-2.5">
                <h3 className="font-extrabold text-xs text-zinc-400 font-mono uppercase tracking-widest">System Pins Directory</h3>
                <span className="text-[9px] text-zinc-550 font-mono">{allPins.length} curations online</span>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {allPins.length === 0 ? (
                  <p className="text-zinc-650 text-xs italic py-6 text-center">No catalog elements online. Seed or upload custom pins!</p>
                ) : (
                  allPins.map(pin => {
                    const isPinEditing = editingPinId === pin.id;
                    return (
                      <div key={pin.id} className="bg-zinc-950/70 border border-zinc-900 p-4 rounded-2xl hover:border-zinc-800 transition-all">
                        {isPinEditing ? (
                          <div className="space-y-3.5">
                            <div className="flex items-center gap-3">
                              <img
                                src={(pin.thumbnailUrl || pin.imageUrl) || undefined}
                                alt={pin.title}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-xl object-cover"
                              />
                              <span className="text-[10px] font-mono text-zinc-500 uppercase">Updating Pin: {pin.id}</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="text-[9px] font-mono text-zinc-450 block mb-1">TITLE</label>
                                <input
                                  type="text"
                                  value={editTitle}
                                  onChange={(e) => setEditTitle(e.target.value)}
                                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                />
                              </div>
                              <div>
                                <label className="text-[9px] font-mono text-zinc-450 block mb-1">CATEGORY</label>
                                <input
                                  type="text"
                                  value={editCategory}
                                  onChange={(e) => setEditCategory(e.target.value)}
                                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="text-[9px] font-mono text-zinc-450 block mb-1">DESCRIPTION</label>
                              <textarea
                                value={editDesc}
                                onChange={(e) => setEditDesc(e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white min-h-12"
                              />
                            </div>
                            <div className="flex gap-2 justify-end pt-1">
                              <button
                                onClick={() => {
                                  if (!editTitle.trim()) {
                                    alert("Title cannot be empty!");
                                    return;
                                  }
                                  if (onEditPin) {
                                    onEditPin(pin.id, {
                                      title: editTitle.trim(),
                                      description: editDesc.trim(),
                                      category: editCategory.trim()
                                    });
                                    setEditingPinId(null);
                                    setAdminNotification(`Successfully updated Pin [ID: ${pin.id}]!`);
                                  }
                                }}
                                className="px-3.5 py-1.5 rounded-full bg-white text-zinc-950 font-black text-[10px] uppercase cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingPinId(null)}
                                className="px-3.5 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-450 font-bold text-[10px] uppercase cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex gap-4 items-center justify-between w-full">
                            <div className="flex gap-3.5 items-center min-w-0 flex-1">
                              <img
                                src={(pin.thumbnailUrl || pin.imageUrl) || undefined}
                                alt={pin.title}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-xl object-cover bg-zinc-900 border border-zinc-850 flex-shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <h4 className="font-bold text-xs truncate text-zinc-200">{pin.title}</h4>
                                <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[9.5px] font-mono text-zinc-500">
                                  <span className="bg-zinc-900 px-2 py-0.5 rounded-md border border-zinc-850 uppercase text-[8px] font-sans font-bold text-zinc-400">{pin.category}</span>
                                  <span>Curated by: {pin.author.name}</span>
                                </div>
                                <div className="mt-1.5 flex items-center gap-1.5 max-w-md">
                                  <span className="text-[9px] font-mono text-zinc-550 uppercase flex-shrink-0">URL:</span>
                                  <input
                                    type="text"
                                    readOnly
                                    value={pin.imageUrl}
                                    onClick={(e) => {
                                      const inputEl = e.currentTarget;
                                      inputEl.select();
                                      if (navigator.clipboard) {
                                        navigator.clipboard.writeText(pin.imageUrl);
                                      }
                                    }}
                                    className="text-[9px] font-mono text-zinc-400 bg-zinc-900 border border-zinc-850 px-2 py-0.5 rounded w-full select-all focus:outline-hidden focus:border-zinc-700 focus:text-white cursor-pointer truncate"
                                    title="Click to copy Image URL"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex gap-2 flex-shrink-0">
                              <button
                                onClick={() => {
                                  setEditingPinId(pin.id);
                                  setEditTitle(pin.title);
                                  setEditDesc(pin.description || '');
                                  setEditCategory(pin.category);
                                }}
                                className="px-3 py-1.5 rounded-full bg-zinc-90 w bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-350 font-bold text-[10px] uppercase cursor-pointer transition-all flex items-center gap-1"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => {
                                  if (onDeletePin) {
                                    onDeletePin(pin.id);
                                    setAdminNotification(`Successfully removed Pin [ID: ${pin.id}] from feed.`);
                                  } else {
                                    alert("Delete trigger missed.");
                                  }
                                }}
                                className="px-3 py-1.5 rounded-full bg-zinc-900 hover:bg-white hover:text-black border border-zinc-800 text-zinc-300 font-bold text-[10px] uppercase cursor-pointer transition-all flex items-center gap-1"
                                title="Moderate Curation"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Quick Seeds Suggestions block */}
            <div className="p-4 bg-zinc-950 border border-zinc-880 rounded-2xl space-y-3.5 shadow-xl">
              <div>
                <h3 className="font-extrabold text-xs text-white font-sans flex items-center gap-1">
                  <Sparkles className="w-4 h-4 text-zinc-300" /> Administrative Notice
                </h3>
                <p className="text-[10px] text-zinc-500 font-sans mt-0.5 leading-relaxed">
                  Sumora application console is active and fully managed. System seeds and pin libraries are safely synchronized with the secure default Firebase Cloud Firestore database.
                </p>
              </div>
            </div>

          </motion.div>
        ) : (
          /* PROFILE DETAILS SCREEN */
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center"
          >
            {/* User Details box */}
            <div className="flex flex-col items-center text-center mb-8 relative max-w-md">
              <div className="relative mb-4 group select-none">
                {currentUser.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt={currentUser.displayName || ''}
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 rounded-full object-cover border-4 border-zinc-800 shadow-2xl"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-zinc-800 text-white flex items-center justify-center font-black text-3xl border-4 border-zinc-855 shadow-2xl">
                    {currentUser.displayName?.charAt(0) || currentUser.email?.charAt(0).toUpperCase() || 'S'}
                  </div>
                )}

              </div>

              {isEditingUsername ? (
                <div className="w-full max-w-xs mt-2 px-4 py-3 bg-zinc-950/60 border border-zinc-850 rounded-2xl flex flex-col items-center gap-2.5 shadow-xl">
                  <div className="flex items-center gap-2 text-zinc-400 self-start text-[10px] font-bold uppercase tracking-wider font-mono">
                    <UserIcon className="w-3 h-3 text-white" />
                    <span>Set Your Username</span>
                  </div>
                  
                  <input
                    type="text"
                    value={tempUsername}
                    onChange={(e) => setTempUsername(e.target.value)}
                    placeholder="Enter username..."
                    disabled={isSavingUsername}
                    className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-800 focus:border-white focus:outline-hidden rounded-xl text-xs font-sans font-medium text-white transition-all text-center placeholder-zinc-650"
                    maxLength={30}
                    autoFocus
                  />

                  {usernameMessage && (
                    <p className="text-[10px] text-zinc-350 bg-zinc-900 border border-zinc-800 px-2.5 py-1 rounded-lg font-medium self-start">
                      {usernameMessage}
                    </p>
                  )}

                  <div className="flex items-center gap-2 w-full pt-1">
                    {currentUser.displayName && (
                      <button
                        type="button"
                        onClick={() => {
                          setTempUsername(currentUser.displayName || '');
                          setIsEditingUsername(false);
                          setUsernameMessage(null);
                        }}
                        disabled={isSavingUsername}
                        className="flex-1 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 font-bold text-[11px] cursor-pointer transition-colors"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveUsername}
                      disabled={isSavingUsername}
                      className="flex-1 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black font-black text-[11px] cursor-pointer transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-1 shadow-md"
                    >
                      {isSavingUsername ? (
                        <span>Saving...</span>
                      ) : (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Save</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center relative">
                  <div className="flex items-center gap-2 justify-center">
                    <h2 className="text-3xl font-black tracking-tight mb-0.5 text-zinc-100 font-sans">
                      {dbUserProfile?.name || currentUser.displayName || 'Sumora Explorer'}
                    </h2>
                    <button
                      onClick={() => {
                        setTempUsername(dbUserProfile?.name || currentUser.displayName || '');
                        setIsEditingUsername(true);
                      }}
                      title="Edit Username"
                      className="p-1.5 text-zinc-500 hover:text-white hover:bg-zinc-950/40 rounded-lg cursor-pointer transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {dbUserProfile?.username && (
                    <span className="text-xs font-mono text-white/50 tracking-wide select-all bg-zinc-950/40 px-2 py-0.5 rounded border border-zinc-900 mb-1">
                      @{dbUserProfile.username}
                    </span>
                  )}
                  {usernameMessage && (
                    <p className="text-[10.5px] text-zinc-400 font-bold mt-1 text-center bg-zinc-950/40 border border-zinc-850 px-2 py-0.5 rounded-md">
                      {usernameMessage}
                    </p>
                  )}
                </div>
              )}
              <p className="text-zinc-500 text-xs font-mono mt-1 mb-4">
                {dbUserProfile?.email || currentUser.email || 'explorer@sumora.in'}
              </p>

              {/* Simple aesthetic bio stats showing live counts from Firestore */}
              <div className="flex items-center gap-6 py-2.5 px-6 bg-zinc-950/40 rounded-full border border-zinc-850 mb-6 text-zinc-300 font-mono text-xs">
                <div>
                  <span className="font-bold text-white mr-1">{dbSavedCount}</span> Saved
                </div>
                <div className="w-1.5 h-1.5 rounded-full bg-zinc-700" />
                <div>
                  <span className="font-bold text-white mr-1">{dbLikedCount}</span> Liked
                </div>
                <div className="w-1.5 h-1.5 rounded-full bg-zinc-700" />
                <div>
                  <span className="font-bold text-white mr-1">{createdPins.length}</span> Created
                </div>
              </div>

              {/* Action Buttons row */}
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={handleLogoutAction}
                  className="px-5 py-2.5 rounded-full border border-zinc-800 hover:border-white bg-zinc-950 hover:bg-white/5 text-zinc-400 hover:text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
                {currentUser?.isAdmin && (
                  <button
                    onClick={() => setShowAdminPanel(true)}
                    className="px-5 py-2.5 rounded-full border border-zinc-850 bg-white hover:bg-zinc-200 text-zinc-950 font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Admin Panel</span>
                  </button>
                )}
              </div>
            </div>

            {/* TAB SELECTOR: Saved vs Liked vs Uploads */}
            <div className="flex items-center justify-center gap-6 border-b border-zinc-850 w-full mb-8">
              <button
                onClick={() => setActiveSubTab('saved')}
                className={`pb-3 font-sans font-bold text-sm transition-all focus:outline-hidden relative cursor-pointer ${
                  activeSubTab === 'saved' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Saved Photos
                {activeSubTab === 'saved' && (
                  <motion.div layoutId="profileTabs" className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                )}
              </button>

              <button
                onClick={() => setActiveSubTab('liked')}
                className={`pb-3 font-sans font-bold text-sm transition-all focus:outline-hidden relative cursor-pointer ${
                  activeSubTab === 'liked' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Liked Photos
                {activeSubTab === 'liked' && (
                  <motion.div layoutId="profileTabs" className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                )}
              </button>

              <button
                onClick={() => setActiveSubTab('uploads')}
                className={`pb-3 font-sans font-bold text-sm transition-all focus:outline-hidden relative cursor-pointer flex items-center gap-1.5 ${
                  activeSubTab === 'uploads' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <span>My Uploads</span>
                {myUploads.length > 0 && (
                  <span className="bg-zinc-800 text-[10px] text-zinc-300 px-1.5 py-0.5 rounded-full font-mono font-bold">
                    {myUploads.length}
                  </span>
                )}
                {activeSubTab === 'uploads' && (
                  <motion.div layoutId="profileTabs" className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                )}
              </button>
            </div>

            {/* MASONRY FEED OF SELECTED SUBTAB */}
            {activeSubTab === 'uploads' ? (
              myUploads.length === 0 ? (
                <div className="text-center py-12 px-4 bg-zinc-950/20 border border-zinc-850 rounded-3xl w-full">
                  <ImageIcon className="w-8 h-8 text-zinc-700 mx-auto mb-3" />
                  <p className="text-zinc-400 font-bold mb-1">No uploads yet</p>
                  <p className="text-zinc-600 text-xs max-w-sm mx-auto">
                    Submit your creative aesthetic works on the upload tab! Once approved, they'll become public posts.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:gap-3 md:gap-4 w-full text-left">
                  {myUploads.map((up) => {
                    const fileSize = getSimulatedFileSize(up.id);
                    return (
                      <div
                        key={up.id}
                        className="group relative aspect-square rounded-2xl sm:rounded-[1.25rem] md:rounded-[1.5rem] overflow-hidden bg-zinc-900 border border-zinc-850/50 shadow-md hover:shadow-xl transition-all duration-350 cursor-pointer"
                      >
                        <img
                          src={(up.thumbnailUrl || up.imageUrl) || undefined}
                          alt={up.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                        />

                        {/* Translucent File Size Overlay at top-right (Matches User's Android Gallery Screenshot) */}
                        <div className="absolute top-2 right-2.5 sm:top-3 sm:right-3.5 z-10">
                          <span className="text-white/65 group-hover:text-white/90 text-[10px] sm:text-xs md:text-sm font-bold tracking-tight select-none transition-colors drop-shadow-md">
                            {fileSize}
                          </span>
                        </div>

                        {/* Status Badge overlay on top-left */}
                        <div className="absolute top-2 left-2 z-10">
                          <span className={`px-2 py-0.5 rounded-md text-[8px] sm:text-[9px] font-mono uppercase tracking-wider font-black select-none ${
                            up.moderationStatus === 'pending' ? 'bg-amber-500/80 text-black font-black' :
                            up.moderationStatus === 'approved' ? 'bg-emerald-500/80 text-white font-bold' :
                            'bg-rose-500/80 text-white font-bold'
                          }`}>
                            {up.moderationStatus || 'pending'}
                          </span>
                        </div>

                        {/* Micro Overlays on Hover */}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-all duration-200 flex flex-col justify-between p-2 sm:p-3">
                          <div className="flex justify-between items-start">
                            <div />
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteUpload(up.id);
                              }}
                              className="p-1.5 sm:p-2 bg-black/60 hover:bg-rose-950/80 hover:text-rose-400 text-zinc-300 rounded-full transition-all active:scale-90 border border-zinc-800/40 cursor-pointer"
                              title="Delete Upload Submission"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="min-w-0">
                            <h4 className="font-bold text-white text-[10px] sm:text-xs truncate leading-snug drop-shadow-sm">{up.title}</h4>
                            <p className="text-zinc-300 text-[8px] sm:text-[9px] truncate drop-shadow-sm leading-normal">
                              {up.description || 'No description'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : feedItems.length === 0 ? (
              <div className="text-center py-12 px-4 bg-zinc-950/20 border border-zinc-850 rounded-3xl w-full">
                {activeSubTab === 'saved' ? (
                  <>
                    <Bookmark className="w-8 h-8 text-zinc-700 mx-auto mb-3" />
                    <p className="text-zinc-400 font-bold mb-1">No saved photos yet</p>
                    <p className="text-zinc-600 text-xs max-w-sm mx-auto">
                      Explore the main feed and click the "Save" overlay action to compile collections here!
                    </p>
                  </>
                ) : (
                  <>
                    <Heart className="w-8 h-8 text-zinc-700 mx-auto mb-3" />
                    <p className="text-zinc-400 font-bold mb-1">No liked photos yet</p>
                    <p className="text-zinc-600 text-xs max-w-sm mx-auto">
                      Browse your favorite collections in the feed and hit Like to see them listed here!
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:gap-3 md:gap-4 w-full text-left">
                {feedItems.map((pin) => {
                  const fileSize = getSimulatedFileSize(pin.id);
                  return (
                    <div
                      key={pin.id}
                      onClick={() => onSelectPin(pin)}
                      className="group cursor-pointer relative aspect-square rounded-2xl sm:rounded-[1.25rem] md:rounded-[1.5rem] overflow-hidden bg-zinc-900 border border-zinc-850/50 shadow-md hover:shadow-xl transition-all duration-350"
                    >
                      <img
                        src={pin.thumbnailUrl || pin.imageUrl}
                        alt={pin.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-550 ease-out group-hover:scale-105"
                      />

                      {/* Translucent File Size Overlay at top-right (Matches User's Android Gallery Screenshot) */}
                      <div className="absolute top-2 right-2.5 sm:top-3 sm:right-3.5 z-10">
                        <span className="text-white/65 group-hover:text-white/90 text-[10px] sm:text-xs md:text-sm font-bold tracking-tight select-none transition-colors drop-shadow-md">
                          {fileSize}
                        </span>
                      </div>

                      {/* Micro Overlays on Hover */}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-all duration-200 flex flex-col justify-between p-2 sm:p-3">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (activeSubTab === 'liked') {
                              if (onToggleLike) onToggleLike(pin.id, e);
                            } else {
                              onToggleSave(pin.id, e);
                            }
                          }}
                          className="self-end p-1.5 sm:p-2 rounded-full bg-black/60 hover:bg-black/95 text-white/90 hover:text-white transition-all active:scale-90 border border-zinc-800/40 cursor-pointer"
                          title={activeSubTab === 'liked' ? "Unlike Photo" : "Unsave Photo"}
                        >
                          <X className="w-3.5 h-3.5 stroke-[2.5px]" />
                        </button>
                        
                        <div className="min-w-0">
                          <p className="text-white text-[10px] sm:text-xs font-bold truncate leading-snug drop-shadow-sm">{pin.title}</p>
                          <p className="text-zinc-300 text-[8px] sm:text-[9px] truncate drop-shadow-sm leading-normal">{pin.author.name}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Alert pop-up */}
      <AnimatePresence>
        {successToast && (
          <motion.div
            initial={{ opacity: 0, y: -40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-[9999] px-5 py-3.5 bg-emerald-950/95 border border-emerald-500/30 backdrop-blur-md rounded-2xl flex items-center gap-3 shadow-2xl shadow-emerald-950/40 text-left min-w-[280px]"
          >
            <div className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
              <Check className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-black tracking-wider text-emerald-300 uppercase font-sans">
                {successToast}
              </p>
              <p className="text-[9px] text-emerald-400 font-medium font-sans">
                Welcome back to Sumora!
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
