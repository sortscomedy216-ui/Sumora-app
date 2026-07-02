import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Home, Search as SearchIcon, User as UserIcon, Plus, Bell, MessageSquare, ArrowLeft, X, Sparkles, Filter, Code, LogOut, Settings, RefreshCw, WifiOff, Check } from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Pin, User } from './types';
import { INITIAL_PINS, CATEGORIES } from './data';
import Splash from './components/Splash';
import PinCard from './components/PinCard';
import PinDetailModal from './components/PinDetailModal';
import AddPinModal from './components/AddPinModal';
import ProfileTab from './components/ProfileTab';
import SearchTabContent from './components/SearchTabContent';
import UploadTab from './components/UploadTab';
import SettingsDrawer, { 
  renderLightPrivacyPolicy, 
  renderLightTermsOfService, 
  renderLightVersion, 
  renderLightDeveloper, 
  renderLightWebsite, 
  renderLightFaq, 
  renderLightSupport 
} from './components/SettingsDrawer';
import { auth, isRealFirebase, db, handleFirestoreError, OperationType } from './firebase';
import { onAuthStateChanged, signOut, deleteUser, signInWithCustomToken } from 'firebase/auth';

import { doc, getDoc, collection, getDocs, query, orderBy, deleteDoc, setDoc, addDoc, updateDoc, increment, serverTimestamp, onSnapshot, where, startAfter, limit } from 'firebase/firestore';
import SumoraLogo from './components/SumoraLogo';
import StableMasonryGrid from './components/StableMasonryGrid';
import SkeletonFeed from './components/SkeletonFeed';
import { setupPushNotificationsAtStartup, requestPushPermissionAndRegister, syncFcmTokenWithUser } from './utils/pushNotifications';
import { getCloudinaryThumbnailUrl } from './utils/cloudinary';
import { recordPinView, sortPinsByPersonalizedViews } from './utils/personalization';
import { getApiUrl } from './utils/api';

const getDocSectionFromHash = (hash: string) => {
  const cleanHash = hash.replace(/^#\/?/, '').toLowerCase();
  if (cleanHash === 'privacy-policy' || cleanHash === 'privacy_policy' || cleanHash === 'privacy') return 'privacy_policy';
  if (cleanHash === 'terms-of-service' || cleanHash === 'terms_of_service' || cleanHash === 'terms' || cleanHash === 'conditions') return 'terms';
  if (cleanHash === 'faq' || cleanHash === 'help' || cleanHash === 'faq-page') return 'help_faq';
  if (cleanHash === 'support' || cleanHash === 'contact') return 'help_support';
  if (cleanHash === 'developer' || cleanHash === 'dev') return 'about_dev';
  if (cleanHash === 'website' || cleanHash === 'web') return 'about_web';
  if (cleanHash === 'version') return 'about_version';
  return null;
};

const preloadPinImages = async (pinsList: Pin[]) => {
  const targetPins = pinsList.slice(0, 20);
  const urls = targetPins.map(p => p.thumbnailUrl || p.imageUrl).filter(Boolean) as string[];
  if (urls.length === 0) return;

  await new Promise<void>((resolve) => {
    let loadedCount = 0;
    const totalCount = urls.length;
    let resolved = false;

    // Safety timeout of 6 seconds so the app never hangs indefinitely on slow network
    const timeoutId = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        console.log('[Preload] Timeout reached. Showing feed.');
        resolve();
      }
    }, 6000);

    const handleImageOutcome = () => {
      if (resolved) return;
      loadedCount++;
      if (loadedCount >= totalCount) {
        resolved = true;
        clearTimeout(timeoutId);
        console.log('[Preload] Preloaded all initial pin thumbnails successfully.');
        resolve();
      }
    };

    urls.forEach(url => {
      const img = new Image();
      img.src = url;
      img.onload = handleImageOutcome;
      img.onerror = handleImageOutcome;
    });
  });
};

export default function App() {
  const isMobileApk = typeof window !== 'undefined' && (
    window.location.origin.includes('capacitor://') || 
    (window.location.origin.includes('localhost') && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent))
  );

  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window !== 'undefined') {
      if (window.location.search.includes('token=')) {
        return false;
      }
      if (window.location.hash) {
        if (getDocSectionFromHash(window.location.hash)) {
          return false;
        }
      }
    }
    return true;
  });

  const [isInitiallyLoading, setIsInitiallyLoading] = useState(() => {
    if (typeof window !== 'undefined') {
      if (window.location.search.includes('token=')) {
        return false;
      }
      if (window.location.hash) {
        if (getDocSectionFromHash(window.location.hash)) {
          return false;
        }
      }
    }
    return true;
  });

  const [activeTab, setActiveTab] = useState<'home' | 'search' | 'upload' | 'profile'>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('token=')) {
      return 'profile';
    }
    return 'home';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showSearchTabSuggestions, setShowSearchTabSuggestions] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsNavHistory, setSettingsNavHistory] = useState<any[]>(['main']);
  const settingsNavHistoryRef = useRef<any[]>(['main']);
  const isSettingsOpenRef = useRef(false);
  
  // Custom Pins state (loaded from local state store)
  const [pins, setPins] = useState<Pin[]>([]);
  const [savedPinIds, setSavedPinIds] = useState<string[]>([]);
  const [inAppToast, setInAppToast] = useState<{
    title: string;
    message: string;
    imageUrl?: string;
    postId?: string;
  } | null>(null);

  // Session-uploaded pins state (kept in sessionStorage to clear when user closes the app)
  const [sessionUploadedPins, setSessionUploadedPins] = useState<Pin[]>(() => {
    try {
      const saved = sessionStorage.getItem('sumora_session_uploaded_pins');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Upload progress notification status state
  const [uploadStatus, setUploadStatus] = useState<{
    status: 'idle' | 'uploading' | 'success' | 'error';
    title: string;
    thumbnailUrl?: string;
    errorMsg?: string;
  } | null>(null);

  // Administrative Deleted Pins receipts synchronization
  const [deletedPinIds, setDeletedPinIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('sumora_deleted_pin_ids');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });


  // Infinite scrollpagination states
  const [visiblePinsCount, setVisiblePinsCount] = useState(20);
  const [lastVisibleDoc, setLastVisibleDoc] = useState<any>(null);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [customCategories, setCustomCategories] = useState<string[]>([]);

  // URL Hash Routing state for page redirect links (Privacy Policy, Terms of Service, FAQ, Support, etc.)
  const [urlHash, setUrlHash] = useState(window.location.hash);
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(null);

  // Bottom Sheet state for prompt when not logged in
  const [showLoginBottomSheet, setShowLoginBottomSheet] = useState(false);
  const [authSheetAction, setAuthSheetAction] = useState<'like' | 'save' | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  
  // Tracing logs for debugging Android OAuth flow
  const [tracingLogs, setTracingLogs] = useState<string[]>([]);
  
  useEffect(() => {
    const handleTrace = (e: Event) => {
      const msg = (e as CustomEvent).detail;
      setTracingLogs(prev => [...prev, `${new Date().toISOString().split('T')[1].substring(0,12)} - ${msg}`]);
    };
    window.addEventListener('runtime-trace', handleTrace);
    return () => window.removeEventListener('runtime-trace', handleTrace);
  }, []);
  
  const addTrace = (msg: string) => {
    console.log('[Runtime Trace]', msg);
    window.dispatchEvent(new CustomEvent('runtime-trace', { detail: msg }));
  };

  // Pull to refresh states
  const [pullY, setPullY] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const pullStartRef = useRef<{ x: number; y: number } | null>(null);

  const startPulling = (clientX: number, clientY: number) => {
    if (window.scrollY === 0 && activeTab === 'home') {
      pullStartRef.current = { x: clientX, y: clientY };
    }
  };

  const movePulling = (clientX: number, clientY: number, preventFn?: () => void) => {
    if (!pullStartRef.current || isManualRefreshing) return;

    const diffX = clientX - pullStartRef.current.x;
    const diffY = clientY - pullStartRef.current.y;

    if (diffY > 0 && Math.abs(diffY) > Math.abs(diffX) && window.scrollY === 0) {
      setIsPulling(true);
      // Dampened elastical factor
      const distance = Math.min(100, diffY * 0.35);
      setPullY(distance);
      if (distance > 10 && preventFn) {
        preventFn();
      }
    }
  };

  const endPulling = async () => {
    if (!pullStartRef.current) return;
    pullStartRef.current = null;
    setIsPulling(false);

    if (pullY >= 60) {
      setPullY(60); // Lock to active refresh state height
      setIsManualRefreshing(true);
      try {
        await handleLoadInitialPins();
      } catch (err) {
        console.error('[Refresh] Failed to reload pins:', err);
      } finally {
        setTimeout(() => {
          setIsManualRefreshing(false);
          setPullY(0);
        }, 800);
      }
    } else {
      setPullY(0);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    startPulling(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    movePulling(e.touches[0].clientX, e.touches[0].clientY, () => {
      if (e.cancelable) e.preventDefault();
    });
  };

  const handleTouchEnd = () => {
    endPulling();
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    startPulling(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    movePulling(e.clientX, e.clientY, () => {
      e.preventDefault();
    });
  };

  const handleMouseUp = () => {
    endPulling();
  };

  // Deep link interceptor for Server-Side Google OAuth Login
  useEffect(() => {
    const handleDeepLink = async (urlStr: string) => {
      console.log('[AppUrlOpen] Received deep link:', urlStr);
      window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `appUrlOpen fired with: ${urlStr}` }));
      
      try {
        let token: string | null = null;
        
        try {
          const parsedUrl = new URL(urlStr);
          // Check if it's our auth callback (e.g. in.vedoworld.sumora://auth?token=...)
          if (parsedUrl.searchParams.has('token')) {
            token = parsedUrl.searchParams.get('token');
          } else if (parsedUrl.hash.includes('token=')) {
            const hashParams = new URLSearchParams(parsedUrl.hash.replace('#', '?'));
            token = hashParams.get('token');
          }
        } catch (e) {
          console.log('[AppUrlOpen] new URL() parsing failed, falling back to regex.');
        }

        if (!token) {
          const tokenMatch = urlStr.match(/[?&#]token=([^&#]+)/);
          token = tokenMatch ? tokenMatch[1] : null;
        }

        if (token) {
          console.log('[AppUrlOpen] Token extracted successfully.');
          window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `Token extracted successfully` }));
          
          // Lock the OAuth flow state so browserFinished doesn't cancel loading
          (window as any).isOAuthHandling = true;

          // Fire and forget Browser.close() so it NEVER blocks sign in
          Browser.close().then(() => {
            console.log('[AppUrlOpen] Closed browser.');
            window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `Browser.close() executed` }));
          }).catch((e) => {
            console.log('[AppUrlOpen] Browser close ignored or failed.');
            window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `Browser.close() failed/ignored: ${String(e)}` }));
          });

          try {
            console.log('[AppUrlOpen] signInWithCustomToken started...');
            window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `Calling signInWithCustomToken...` }));
            setLoginLoading(true);
            if (auth) {
              await signInWithCustomToken(auth, token);
              console.log('[AppUrlOpen] signInWithCustomToken success!');
              window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `signInWithCustomToken success!` }));
              setShowLoginBottomSheet(false);
              setActiveTab('home'); // Rule: Navigation always goes to the Home screen after successful login
              console.log('[AppUrlOpen] Navigation to Home complete.');
              const toastEvent = new CustomEvent('show-in-app-notification', {
                detail: { title: 'Login Successful', message: 'Welcome to Sumora!' }
              });
              window.dispatchEvent(toastEvent);
              requestPushPermissionAndRegister();
            }
          } catch (e) {
            console.error('[AppUrlOpen] Failed to sign in with custom token:', e);
            window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `signInWithCustomToken failed: ${String(e)}` }));
            setLoginError('Failed to sign in via Server OAuth flow.');
          } finally {
            setLoginLoading(false);
            (window as any).isOAuthHandling = false;
            console.log('[AppUrlOpen] Loading finished.');
            window.dispatchEvent(new Event('oauth-flow-finished'));
          }
        } else {
          console.error('[AppUrlOpen] Token was missing in the parsed URL.');
          window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `Token missing in URL` }));
        }
      } catch (err) {
        console.error('[AppUrlOpen] Failed to process URL:', err);
        window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `Failed to process URL: ${String(err)}` }));
      }
    };

    // 1. Check for initial launch URL (Cold Start)
    CapApp.getLaunchUrl().then((launchData) => {
      if (launchData && launchData.url) {
        console.log('[AppUrlOpen] Found launch URL on startup:', launchData.url);
        window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `getLaunchUrl found: ${launchData.url}` }));
        handleDeepLink(launchData.url);
      }
    }).catch(err => console.error('[AppUrlOpen] Error getting launch URL:', err));

    // 2. Listen for URLs while app is running (Warm Start)
    window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `Registering appUrlOpen listener` }));
    const listener = CapApp.addListener('appUrlOpen', async (data) => {
      handleDeepLink(data.url);
    });
    
    // 3. Register global browserFinished listener ONLY ONCE
    window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `Registering browserFinished listener` }));
    const browserListener = Browser.addListener('browserFinished', () => {
      console.log('[Browser] User closed browser');
      window.dispatchEvent(new CustomEvent('runtime-trace', { detail: 'Global browserFinished event fired' }));
      if (!(window as any).isOAuthHandling) {
        window.dispatchEvent(new Event('oauth-browser-closed'));
      }
    });

    return () => {
      listener.then(l => l.remove());
      browserListener.then(l => l.remove());
    };
  }, []);

  // Listen for Browser close to reset loading state
  useEffect(() => {
    const handleBrowserClosed = () => {
      setLoginLoading(false);
    };
    window.addEventListener('oauth-browser-closed', handleBrowserClosed);
    return () => window.removeEventListener('oauth-browser-closed', handleBrowserClosed);
  }, []);

  // Web fallback interceptor for Server-Side Google OAuth Login (when redirect returns to browser)
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || window.location.origin.includes('localhost') || window.location.origin.includes('sumora.vedoworld.in')) {
      const urlParams = new URLSearchParams(window.location.search);
      const token = urlParams.get('token');
      if (token && auth) {
        console.log('[Web OAuth] Found token in URL, authenticating...');
        signInWithCustomToken(auth, token).then(() => {
          setShowLoginBottomSheet(false);
          setActiveTab('home'); // Rule: Navigation always goes to the Home screen after successful login
          const toastEvent = new CustomEvent('show-in-app-notification', {
            detail: { title: 'Login Successful', message: 'Welcome to Sumora!' }
          });
          window.dispatchEvent(toastEvent);
          requestPushPermissionAndRegister();
          console.log('[Web OAuth] Authenticated successfully!');
          // Remove token from URL to avoid leaking or re-triggering
          window.history.replaceState({}, document.title, window.location.pathname);
        }).catch((e) => {
          console.error('[Web OAuth] Failed to sign in:', e);
          setLoginError('Failed to sign in via Web Server OAuth flow.');
        });
      }
    }
  }, [auth]);

  useEffect(() => {
    const handleHashChange = () => {
      setUrlHash(window.location.hash);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Run Push Notifications initialization on App start
  useEffect(() => {
    setupPushNotificationsAtStartup();
  }, []);

  // Set up live Firestore listener for the 'notifications' collection to achieve real-time Web alerts (strictly on Android native)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      console.log("[Notification Listener] Web platform. Skipping live Firestore notifications listener as per user request.");
      return;
    }

    if (!isRealFirebase || !db) {
      console.log("[Notification Listener] Offline or Simulated mode. Real-time Firebase listeners disabled.");
      return;
    }

    const appLoadTime = new Date();
    console.log("[Notification Listener] Activating live snapshot listener on 'notifications' collection...");

    const q = query(
      collection(db, 'notifications'),
      orderBy('createdAt', 'desc'),
      limit(5)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data();
          const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : null;
          
          // Only fire for notifications created after the user booted the application
          if (createdAt && createdAt.getTime() > appLoadTime.getTime() - 5000) {
            console.log("[Notification Listener] Live alert fetched!", data);

            // Dispatch custom event to trigger beautiful in-app toast (no native browser prompts/popups)
            const toastEvent = new CustomEvent('show-in-app-notification', {
              detail: {
                title: data.title,
                message: data.message,
                imageUrl: data.imageUrl,
                postId: data.postId
              }
            });
            window.dispatchEvent(toastEvent);
          }
        }
      });
    }, (err) => {
      console.warn("[Notification Listener] Subscription failed/unauthorized:", err?.message || err);
    });

    return () => unsubscribe();
  }, []);

  // Bind custom listener for in-app toast alerts
  useEffect(() => {
    const handleToastEvent = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent && customEvent.detail) {
        setInAppToast(customEvent.detail);
        
        // Auto-dismiss in-app toast after 6 seconds
        setTimeout(() => {
          setInAppToast(prev => {
            if (prev && prev.title === customEvent.detail.title && prev.message === customEvent.detail.message) {
              return null;
            }
            return prev;
          });
        }, 6000);
      }
    };

    window.addEventListener('show-in-app-notification', handleToastEvent);
    return () => window.removeEventListener('show-in-app-notification', handleToastEvent);
  }, []);

  // Load custom categories from localStorage or dynamic storage
  useEffect(() => {
    const saved = localStorage.getItem('sumora_custom_categories');
    if (saved) {
      try {
        setCustomCategories(JSON.parse(saved));
      } catch (err) {
        console.error("Failed to parse custom categories:", err);
      }
    }
  }, []);

  const handleAddCustomCategory = (newCat: string) => {
    const cleaned = newCat.trim();
    if (!cleaned) return;
    const formatted = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    
    setCustomCategories(prev => {
      if (prev.includes(formatted) || CATEGORIES.includes(formatted)) {
        return prev;
      }
      const updated = [...prev, formatted];
      localStorage.setItem('sumora_custom_categories', JSON.stringify(updated));
      return updated;
    });
  };

  // Combine static and custom/extracted categories dynamically!
  const allCategories = Array.from(new Set([
    ...CATEGORIES, 
    ...customCategories, 
    ...pins.map(p => p.category)
  ])).filter(c => c && c.trim() !== '');

  // Reset infinite scroll pagination back to default limit on search filter query alteration
  useEffect(() => {
    setVisiblePinsCount(20);
  }, [selectedCategory, searchQuery]);

  // Handle document scrolling down trigger to add more active pins
  useEffect(() => {
    const handleScroll = () => {
      if (activeTab !== 'home') return;
      const windowHeight = window.innerHeight;
      const documentHeight = document.documentElement.scrollHeight;
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      
      // Infinite scroll listener triggers when user is within 300px of page end
      if (documentHeight - windowHeight - scrollTop < 300) {
        setVisiblePinsCount(prev => prev + 20);
        handleLoadMorePins();
      }
    };
    
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activeTab, lastVisibleDoc, isLoadingMore, hasMore]);

  // Authentication states
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  // Load initial currentUser from localStorage (for mobile app persistence across app shutdowns)
  useEffect(() => {
    if (!isRealFirebase) {
      localStorage.removeItem('sumora_user');
      setCurrentUser(null);
      return;
    }
    const savedUser = localStorage.getItem('sumora_user');
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        if (parsed && (parsed.isMock || parsed.uid === 'mock-uid')) {
          localStorage.removeItem('sumora_user');
          console.log("Purged legacy mock session from localStorage.");
        } else {
          setCurrentUser(parsed);
          console.log("Restored persisted user session from localStorage:", parsed.email);
        }
      } catch (err) {
        console.error("Failed to parse persisted local user session:", err);
      }
    }
  }, [isRealFirebase]);

  // Native hardware back button support for Android (Capacitor)
  useEffect(() => {
    let appBackButtonListener: any;
    
    const initNativeBackButton = async () => {
      const isCapacitor = typeof window !== 'undefined' && (window as any).Capacitor !== undefined;
      if (isCapacitor) {
        console.log("Android native back button integration initialized");
        const { App: NativeApp } = await import('@capacitor/app');
        appBackButtonListener = await NativeApp.addListener('backButton', () => {
          console.log("Capacitor android hardware backButton tapped!");
          
          if (showExitPromptRef.current) {
            // Already showing exit prompt, minimize/exit the app from phone cleanly
            NativeApp.exitApp();
            return;
          }

          const isAtBaseline = activeTabRef.current === 'home' &&
                               !selectedPinRef.current &&
                               !showAddModalRef.current &&
                               !isSettingsOpenRef.current;

          if (isAtBaseline) {
            // Root home feed: trigger elegant premium exit confirmation prompt dialog modal
            setShowExitPrompt(true);
            showExitPromptRef.current = true;
          } else {
            // Trigger browser back stack programmatic navigation.
            // Since Capacitor intercepts the system back button, calling history.back()
            // manually triggers popstate, which executes state synchronization cleanly and stays 100% in sync!
            window.history.back();
          }
        });
      }
    };

    initNativeBackButton();

    return () => {
      if (appBackButtonListener) {
        appBackButtonListener.remove();
      }
    };
  }, []);
  
  // Modals management
  const [selectedPin, setSelectedPin] = useState<Pin | null>(null);
  const [pinHistory, setPinHistory] = useState<{ pin: Pin; scrollTop: number }[]>([]);
  const [showExitPrompt, setShowExitPrompt] = useState(false);
  const [isExited, setIsExited] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  const pinHistoryRef = useRef<{ pin: Pin; scrollTop: number }[]>([]);
  const selectedPinRef = useRef<Pin | null>(null);
  const showExitPromptRef = useRef(false);
  const showAddModalRef = useRef(false);
  const isBackNavigatingRef = useRef(false);
  const checkedUrlPinIdRef = useRef<string | null>(null);

  const activeTabRef = useRef<'home' | 'search' | 'upload' | 'profile'>('home');
  const pinsRef = useRef<Pin[]>([]);
  const lastDetailScrollPositionsRef = useRef<Record<string, number>>({});

  // Sync refs so popstate always accesses the latest actual stack and modal states instantly
  useEffect(() => {
    pinHistoryRef.current = pinHistory;
    selectedPinRef.current = selectedPin;
    showExitPromptRef.current = showExitPrompt;
    showAddModalRef.current = showAddModal;
    activeTabRef.current = activeTab;
    pinsRef.current = pins;
    settingsNavHistoryRef.current = settingsNavHistory;
    isSettingsOpenRef.current = isSettingsOpen;
  }, [pinHistory, selectedPin, showExitPrompt, showAddModal, activeTab, pins, settingsNavHistory, isSettingsOpen]);

  // Intercept phone / browser back gestures for deep navigation & exit warning
  useEffect(() => {
    // Inject custom home indicator token so popstate detects the home page back-press safely
    if (!window.history.state || !window.history.state.isRoot) {
      window.history.pushState({ isRoot: true }, '');
    }

    const handleBackIntercept = (e: PopStateEvent) => {
      // 1. If Exit Prompt is open, close it cleanly
      if (showExitPromptRef.current) {
        setShowExitPrompt(false);
        showExitPromptRef.current = false;
        return;
      }

      const state = e.state;

      // 2. If browser popped back, let's check what state we landed on
      if (state) {
        if (state.isRoot) {
          // We went back all the way to the root state!
          // If they are on home tab, with no open states, prompt for exit
          if (activeTabRef.current === 'home' && !selectedPinRef.current && !showAddModalRef.current && !isSettingsOpenRef.current) {
            setShowExitPrompt(true);
            showExitPromptRef.current = true;
            // Lock the back key until option selected
            window.history.pushState({ isRoot: true }, '');
          } else {
            // Return back to baseline home feed
            setActiveTab('home');
            setSelectedPin(null);
            setPinHistory([]);
            setShowAddModal(false);
            setIsSettingsOpen(false);
            setSettingsNavHistory(['main']);
            window.history.replaceState({ isRoot: true }, '', window.location.pathname);
          }
        } else {
          // We popped to a valid previous application state! Restore it perfectly
          setActiveTab(state.tab || 'home');
          
          if (state.selectedPinId !== undefined) {
            if (state.selectedPinId) {
              const foundPin = pinsRef.current.find(p => p.id === state.selectedPinId);
              setSelectedPin(foundPin || null);
              window.history.replaceState(state, '', `?pin=${state.selectedPinId}`);

              // Re-populate pinHistory mapped from pinHistoryIds
              if (state.pinHistoryIds) {
                const restoredHistory = state.pinHistoryIds.map((h: any) => {
                  const p = pinsRef.current.find(pin => pin.id === h.pinId);
                  return p ? { pin: p, scrollTop: h.scrollTop } : null;
                }).filter(Boolean);
                setPinHistory(restoredHistory);
              } else {
                setPinHistory([]);
              }

              // Restore scroll position
              const savedScroll = lastDetailScrollPositionsRef.current[state.selectedPinId];
              if (savedScroll !== undefined) {
                setTimeout(() => {
                  const container = document.getElementById('pin-detail-fullscreen-scroll');
                  if (container) container.scrollTop = savedScroll;
                }, 15);
              }
            } else {
              setSelectedPin(null);
              setPinHistory([]);
              window.history.replaceState(state, '', window.location.pathname);
            }
          }

          setShowAddModal(!!state.showAddModal);

          // Synchronize Settings Drawer state and section nesting history
          if (state.showSettings) {
            setIsSettingsOpen(true);
            if (state.settingsSectionStack) {
              setSettingsNavHistory(state.settingsSectionStack);
            }
          } else {
            setIsSettingsOpen(false);
            setSettingsNavHistory(['main']);
          }
        }
      } else {
        // state is null (e.g. popped past our initialized stack), prompt exit and secure root state
        setShowExitPrompt(true);
        showExitPromptRef.current = true;
        window.history.pushState({ isRoot: true }, '');
      }
    };

    window.addEventListener('popstate', handleBackIntercept);
    return () => window.removeEventListener('popstate', handleBackIntercept);
  }, []);

  const handleSelectPin = (pin: Pin) => {
    isBackNavigatingRef.current = false;
    const currentPinVal = selectedPin;
    
    // Record view in personalization history
    if (pin) {
      recordPinView(pin.id, pin.category || 'All', pin.tags);
    }
    
    // Smoothly measure current scroll depth before transitioning to the newer detail card
    const container = document.getElementById('pin-detail-fullscreen-scroll');
    const currentScrollTop = container ? container.scrollTop : 0;

    let newHistory: { pin: Pin; scrollTop: number }[] = [];
    if (currentPinVal) {
      // Record leaving pin scroll top
      lastDetailScrollPositionsRef.current[currentPinVal.id] = currentScrollTop;
      newHistory = [...pinHistory, { pin: currentPinVal, scrollTop: currentScrollTop }];
      setPinHistory(newHistory);
    } else {
      setPinHistory([]);
    }
    
    setSelectedPin(pin);
    
    // Push new history state
    window.history.pushState({
      isRoot: false,
      tab: activeTab,
      selectedPinId: pin.id,
      pinHistoryIds: newHistory.map(h => ({ pinId: h.pin.id, scrollTop: h.scrollTop })),
      showAddModal: false
    }, '', `?pin=${pin.id}`);
  };

  const handleNavigateTab = (tab: 'home' | 'search' | 'upload' | 'profile') => {
    if (tab === 'upload' && !currentUser) {
      return;
    }
    if (activeTab === tab && !selectedPin && !showAddModal) return;
    
    window.history.pushState({
      isRoot: false,
      tab: tab,
      selectedPinId: null,
      showAddModal: false
    }, '');

    setActiveTab(tab);
    setSelectedPin(null);
    setPinHistory([]);
    setShowAddModal(false);
  };

  const handleClosePinDetail = () => {
    isBackNavigatingRef.current = true;
    window.history.back();
  };

  const handleOpenAddModal = () => {
    window.history.pushState({
      isRoot: false,
      tab: activeTab,
      selectedPinId: selectedPin ? selectedPin.id : null,
      pinHistoryIds: pinHistory.map(h => ({ pinId: h.pin.id, scrollTop: h.scrollTop })),
      showAddModal: true
    }, '');
    
    setShowAddModal(true);
  };

  const handleCloseAddModal = () => {
    window.history.back();
  };

  const handleCloseExitPrompt = () => {
    setShowExitPrompt(false);
    showExitPromptRef.current = false;
  };

  const handleOpenSettings = () => {
    const currentHist = ['main'];
    setSettingsNavHistory(currentHist);
    setIsSettingsOpen(true);
    
    window.history.pushState({
      isRoot: false,
      tab: activeTab,
      selectedPinId: selectedPin ? selectedPin.id : null,
      pinHistoryIds: pinHistory.map(h => ({ pinId: h.pin.id, scrollTop: h.scrollTop })),
      showAddModal: showAddModal,
      showSettings: true,
      settingsSectionStack: currentHist
    }, '');
  };

  const handleCloseSettings = () => {
    if (window.history.state && window.history.state.showSettings) {
      window.history.back();
    } else {
      setIsSettingsOpen(false);
      setSettingsNavHistory(['main']);
    }
  };

  const handlePushSettingsSection = (section: any) => {
    const nextHist = [...settingsNavHistory, section];
    setSettingsNavHistory(nextHist);
    
    window.history.pushState({
      isRoot: false,
      tab: activeTab,
      selectedPinId: selectedPin ? selectedPin.id : null,
      pinHistoryIds: pinHistory.map(h => ({ pinId: h.pin.id, scrollTop: h.scrollTop })),
      showAddModal: showAddModal,
      showSettings: true,
      settingsSectionStack: nextHist
    }, '');
  };

  const handlePopSettingsSection = () => {
    window.history.back();
  };

  // Dynamic search tab helper cards (Pinterest-like category suggestions)
  const trendingSearches = [
    { title: 'Lord Krishna Wallpapers', query: 'krishna', bg: 'https://images.unsplash.com/photo-1508193638397-1c4234db14d8?w=200' },
    { title: 'Productive UI/UX Screens', query: 'ui', bg: 'https://images.unsplash.com/photo-1581291518655-9523c9320951?w=200' },
    { title: 'Spiritual Flute Tattoos', query: 'tattoo', bg: 'https://images.unsplash.com/photo-1598454444314-28649fcaa0e9?w=200' },
    { title: 'Minimalist Workspaces', query: 'workspace', bg: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200' },
    { title: 'Epic Warrior Posters', query: 'karna', bg: 'https://images.unsplash.com/photo-1519074002996-a69e7ac46a42?w=200' },
    { title: 'Jaipur Heritage Palaces', query: 'jaipur', bg: 'https://images.unsplash.com/photo-1477584322813-f8524d776f80?w=200' }
  ];

  // Reusable utility to wrap Firestore promises with a customizable timeout
  const fetchWithTimeout = async <T,>(promise: Promise<T>, timeoutMs = 30000): Promise<T> => {
    let timeoutId: any;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    });
    try {
      const result = await Promise.race([promise, timeoutPromise]);
      clearTimeout(timeoutId);
      return result;
    } catch (err) {
      clearTimeout(timeoutId);
      throw err;
    }
  };

  // 1. Initial Data Setup (with fully dynamic Firestore Paginated queries)
  const handleLoadInitialPins = async () => {
    let currentDeletedIds = [...deletedPinIds];

    if (!isRealFirebase || !db) {
      // Load custom created pins (backup local representation)
      const localCustom = localStorage.getItem('sumora_custom_created_pins');
      let loadedPins: Pin[] = [];
      if (localCustom) {
        try {
          const parsedCustom = JSON.parse(localCustom);
          loadedPins = [...parsedCustom];
        } catch (e) {
          console.error(e);
        }
      }
      // Filter out deleted pins!
      const filtered = loadedPins.filter(p => !currentDeletedIds.includes(p.id)).map(p => ({
        ...p,
        thumbnailUrl: p.thumbnailUrl || getCloudinaryThumbnailUrl(p.imageUrl)
      }));
      const personalized = sortPinsByPersonalizedViews(filtered);
      setPins(personalized);
      setHasMore(false);
      console.log('[Feed] Initial 20 Posts Loaded (Local Fallback)');
      console.log('[Feed] Posts Loaded Count:', filtered.length);
      await preloadPinImages(personalized);
      setIsInitiallyLoading(false);
      return;
    }

    try {
      setIsLoadingMore(true);

      // Try to fetch administrative deleted pins receipt registry from Firestore (timeout in 15 seconds to prevent slow networks from blocking startup)
      try {
        const deletedSnapshot = await fetchWithTimeout(getDocs(collection(db, 'deleted_pins')), 15000);
        const firestoreDeletedIds = deletedSnapshot.docs.map(d => d.id);
        if (firestoreDeletedIds.length > 0) {
          console.log('[Firestore] Synced deleted pin receipt IDs:', firestoreDeletedIds);
          setDeletedPinIds(prev => {
            const next = [...new Set([...prev, ...firestoreDeletedIds])];
            localStorage.setItem('sumora_deleted_pin_ids', JSON.stringify(next));
            return next;
          });
          currentDeletedIds = [...new Set([...currentDeletedIds, ...firestoreDeletedIds])];
        }
      } catch (delErr) {
        console.warn("Failed to fetch deleted_pins receipts from Firestore:", delErr);
      }

      const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(20));
      
      // Implement a connection timeout race to prevent slow network blockups (using 35 seconds for stability)
      const querySnapshot = await fetchWithTimeout(getDocs(q), 35000);
      console.log('[Firestore] Query Success');
      
      const fbPins = querySnapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          title: data.title || '',
          description: data.caption || data.description || '',
          imageUrl: data.imageUrl || '',
          thumbnailUrl: data.thumbnailUrl || undefined,
          category: data.category || 'All',
          tags: data.tags || [],
          likesCount: data.likesCount || 0,
          comments: data.comments || [],
          author: data.author || {
            name: 'System Admin',
            avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
          },
          aspectRatio: data.aspectRatio || 'aspect-[3/4]',
          createdAt: data.createdAt
        } as Pin;
      });

      const lastDoc = querySnapshot.docs[querySnapshot.docs.length - 1] || null;
      setLastVisibleDoc(lastDoc);
      setHasMore(querySnapshot.docs.length === 20);

      const combined = [...fbPins];
      
      // Filter out deleted pins!
      const filtered = combined.filter(p => !currentDeletedIds.includes(p.id));

      const unique = filtered.filter((p, index, self) => 
        index === self.findIndex((t) => t.id === p.id)
      );

      const mappedUnique = unique.map(p => ({
        ...p,
        thumbnailUrl: p.thumbnailUrl || getCloudinaryThumbnailUrl(p.imageUrl)
      }));

      const personalized = sortPinsByPersonalizedViews(mappedUnique);
      setPins(personalized);
      console.log('[Feed] Initial 20 Posts Loaded');
      console.log('[Feed] Posts Loaded Count:', mappedUnique.length);
      await preloadPinImages(personalized);
      setIsInitiallyLoading(false);
    } catch (err) {
      console.error('[Firestore] Query Failed, falling back to local representation:', err);
      // Load custom created pins (backup local representation) when offline
      const localCustom = localStorage.getItem('sumora_custom_created_pins');
      let loadedPins: Pin[] = [];
      if (localCustom) {
        try {
          const parsedCustom = JSON.parse(localCustom);
          loadedPins = [...parsedCustom];
        } catch (e) {
          console.error(e);
        }
      }
      
      // Filter out deleted pins
      const filtered = loadedPins.filter(p => !currentDeletedIds.includes(p.id)).map(p => ({
        ...p,
        thumbnailUrl: p.thumbnailUrl || getCloudinaryThumbnailUrl(p.imageUrl)
      }));
      const personalized = sortPinsByPersonalizedViews(filtered);
      setPins(personalized);
      setHasMore(false);
      await preloadPinImages(personalized);
      setIsInitiallyLoading(false);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleLoadMorePins = async () => {
    if (isLoadingMore || !hasMore || !isRealFirebase || !db || !lastVisibleDoc) return;

    try {
      setIsLoadingMore(true);
      console.log('[Feed] Loading Next Page');
      const q = query(
        collection(db, 'posts'),
        orderBy('createdAt', 'desc'),
        startAfter(lastVisibleDoc),
        limit(20)
      );
      const querySnapshot = await fetchWithTimeout(getDocs(q), 30000);
      console.log('[Firestore] Query Success');

      const nextFB = querySnapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          title: data.title || '',
          description: data.caption || data.description || '',
          imageUrl: data.imageUrl || '',
          thumbnailUrl: data.thumbnailUrl || undefined,
          category: data.category || 'All',
          tags: data.tags || [],
          likesCount: data.likesCount || 0,
          comments: data.comments || [],
          author: data.author || {
            name: 'System Admin',
            avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
          },
          aspectRatio: data.aspectRatio || 'aspect-[3/4]',
          createdAt: data.createdAt
        } as Pin;
      });

      const lastDoc = querySnapshot.docs[querySnapshot.docs.length - 1] || null;
      setLastVisibleDoc(lastDoc);
      setHasMore(querySnapshot.docs.length === 20);

      setPins(prev => {
        const combined = [...prev, ...nextFB];
        const filtered = combined.filter(p => !deletedPinIds.includes(p.id));
        const unique = filtered.filter((p, index, self) => 
          index === self.findIndex((t) => t.id === p.id)
        );
        const mapped = unique.map(p => ({
          ...p,
          thumbnailUrl: p.thumbnailUrl || getCloudinaryThumbnailUrl(p.imageUrl)
        }));
        console.log('[Feed] Posts Loaded Count:', mapped.length);
        return mapped;
      });
    } catch (err) {
      console.error('[Firestore] Query Failed:', err);
    } finally {
      setIsLoadingMore(false);
    }
  };

  useEffect(() => {
    // Load saved pins list
    const localSaved = localStorage.getItem('sumora_saved_pin_ids');
    if (localSaved) {
      try {
        setSavedPinIds(JSON.parse(localSaved));
      } catch (e) {
        console.error(e);
      }
    }

    handleLoadInitialPins();
  }, [isRealFirebase, db]);

  // Deep-link check to load and auto-select a specific shared post from URL parameter
  useEffect(() => {
    const checkUrlDeepLink = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const sharedPinId = urlParams.get('pin');
      if (!sharedPinId || checkedUrlPinIdRef.current === sharedPinId) return;

      // Ensure pin array is loaded
      if (pins.length === 0) return;

      console.log("[Deep-Link] Match found for shared pin parameter in URL query:", sharedPinId);
      checkedUrlPinIdRef.current = sharedPinId;

      const matchedPin = pins.find(p => p.id === sharedPinId);
      if (matchedPin) {
        setSelectedPin(matchedPin);
        return;
      }

      // If not present in loaded feed list, fetch dynamically from Firestore database on demand
      if (isRealFirebase && db) {
        try {
          const docRef = doc(db, 'posts', sharedPinId);
          const docSnap = await fetchWithTimeout(getDoc(docRef), 8000);
          if (docSnap.exists()) {
            const data = docSnap.data();
            const pinObj: Pin = {
              id: docSnap.id,
              title: data.title || '',
              description: data.caption || data.description || '',
              imageUrl: data.imageUrl || '',
              thumbnailUrl: data.thumbnailUrl || undefined,
              category: data.category || 'All',
              tags: data.tags || [],
              likesCount: data.likesCount || 0,
              comments: data.comments || [],
              author: data.author || {
                name: 'System Admin',
                avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
              },
              aspectRatio: data.aspectRatio || 'aspect-[3/4]',
              createdAt: data.createdAt
            };

            setPins(prev => {
              if (!prev.some(p => p.id === pinObj.id)) {
                return [pinObj, ...prev];
              }
              return prev;
            });
            setSelectedPin(pinObj);
          }
        } catch (fetchErr) {
          console.error("[Deep-Link-Fetch] Failed to retrieve shared post:", fetchErr);
        }
      }
    };

    checkUrlDeepLink();
  }, [pins, isRealFirebase, db]);

  // Push Notification Tap Event Listener to open deep-linked post details modal
  useEffect(() => {
    const handleOpenPostPush = async (e: Event) => {
      const customEvent = e as CustomEvent;
      const postId = customEvent.detail?.postId;
      if (!postId) return;

      console.log("[PushNotifications] Received global open-post-from-push event for postId:", postId);

      // Check if we already have it in state
      const matched = pins.find(p => p.id === postId);
      if (matched) {
        setSelectedPin(matched);
        return;
      }

      // Otherwise fetch dynamically on demand
      if (isRealFirebase && db) {
        try {
          const docRef = doc(db, 'posts', postId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data();
            const pinObj: Pin = {
              id: docSnap.id,
              title: data.title || '',
              description: data.caption || data.description || '',
              imageUrl: data.imageUrl || '',
              thumbnailUrl: data.thumbnailUrl || undefined,
              category: data.category || 'All',
              tags: data.tags || [],
              likesCount: data.likesCount || 0,
              comments: data.comments || [],
              author: data.author || {
                name: 'System Admin',
                avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
              },
              aspectRatio: data.aspectRatio || 'aspect-[3/4]',
              createdAt: data.createdAt
            };

            setPins(prev => {
              if (!prev.some(p => p.id === pinObj.id)) {
                return [pinObj, ...prev];
              }
              return prev;
            });
            setSelectedPin(pinObj);
          }
        } catch (fetchErr) {
          console.error("[PushNotifications-Fetch] Failed to retrieve deep linked post:", fetchErr);
        }
      }
    };

    window.addEventListener('open-post-from-push', handleOpenPostPush);
    return () => window.removeEventListener('open-post-from-push', handleOpenPostPush);
  }, [pins, isRealFirebase, db]);

  // 2. Real-time User Likes map state
  const [userLikes, setUserLikes] = useState<Record<string, boolean>>({});

  // Real-time Likes and Saves subscriptions
  useEffect(() => {
    let unsubscribeLikes: (() => void) | undefined;
    let unsubscribeSaves: (() => void) | undefined;

    if (isRealFirebase && db && currentUser) {
      // Subscribe to likes
      const qLikes = query(collection(db, 'likes'), where('uid', '==', currentUser.uid));
      unsubscribeLikes = onSnapshot(qLikes, (snapshot) => {
        const likesMap: Record<string, boolean> = {};
        snapshot.docs.forEach(docSnap => {
          const data = docSnap.data();
          if (data.postId) {
            likesMap[data.postId] = true;
          }
        });
        setUserLikes(likesMap);
      }, (error) => {
        console.error("Error subscribing to user likes:", error);
      });

      // Subscribe to saved posts
      const qSaves = query(collection(db, 'saved_posts'), where('uid', '==', currentUser.uid));
      unsubscribeSaves = onSnapshot(qSaves, (snapshot) => {
        const savesList = snapshot.docs.map(docSnap => docSnap.data().postId).filter(Boolean);
        setSavedPinIds(savesList);
        localStorage.setItem('sumora_saved_pin_ids', JSON.stringify(savesList));
      }, (error) => {
        console.error("Error subscribing to user saved posts:", error);
      });
    } else {
      // Reset if logged out
      setUserLikes({});
    }

    return () => {
      if (unsubscribeLikes) unsubscribeLikes();
      if (unsubscribeSaves) unsubscribeSaves();
    };
  }, [currentUser, isRealFirebase, db]);

  // 3. Real Firebase Authentication listener with Admin Access role check & automatic user validation checking
  useEffect(() => {
    let unsubscribeAdmin: (() => void) | null = null;

    if (isRealFirebase && auth) {
      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        console.log("[Auth] Firebase Auth state changed:", firebaseUser ? `User ID ${firebaseUser.uid}` : "No user");
        window.dispatchEvent(new CustomEvent('runtime-trace', { detail: `onAuthStateChanged: ${firebaseUser ? firebaseUser.uid : 'null'}` }));
        // Clean up previous admin listener if any
        if (unsubscribeAdmin) {
          unsubscribeAdmin();
          unsubscribeAdmin = null;
        }

        if (firebaseUser) {
          const cachedToken = localStorage.getItem('sumora_fcm_token') || null;

          if (db) {
            try {
              // Sync/Create User ref in Firestore users/{uid}
              const userRef = doc(db, 'users', firebaseUser.uid);
              const userSnap = await getDoc(userRef);

              if (!userSnap.exists()) {
                await setDoc(userRef, {
                  uid: firebaseUser.uid,
                  name: firebaseUser.displayName || 'Sumora Explorer',
                  username: firebaseUser.email ? firebaseUser.email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '') : `user${Math.floor(100+Math.random()*900)}`,
                  email: firebaseUser.email || '',
                  photoURL: firebaseUser.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
                  createdAt: serverTimestamp(),
                  hasSetCustomUsername: false, // Flag to know if they set customized username!
                  fcmToken: cachedToken,
                  fcmTokenUpdatedAt: cachedToken ? serverTimestamp() : null
                });
                console.log("[Auth] User Registered - doc created inside users/{uid} collection for:", firebaseUser.uid);
              } else {
                console.log("[Auth] Firestore user verified - doc already exists in users/{uid} collection for:", firebaseUser.uid);
                
                // Update photo and email if they changed from Google
                const updates: any = {};
                if (firebaseUser.photoURL && userSnap.data().photoURL !== firebaseUser.photoURL) {
                  updates.photoURL = firebaseUser.photoURL;
                }
                if (firebaseUser.email && userSnap.data().email !== firebaseUser.email) {
                  updates.email = firebaseUser.email;
                }
                
                if (Object.keys(updates).length > 0) {
                  await setDoc(userRef, updates, { merge: true });
                }

                if (cachedToken) {
                  await syncFcmTokenWithUser(firebaseUser.uid);
                  console.log("User FCM Token synced into existing users/{uid} document and fcm_tokens/{token} directly during login/startup.");
                }
              }

              // Set up dynamic real-time admin sync
              const docRef = doc(db, 'admins', firebaseUser.uid);
              unsubscribeAdmin = onSnapshot(docRef, (docSnap) => {
                const exists = docSnap.exists();
                const dData = exists ? docSnap.data() : null;
                const rValue = dData?.role || 'none';
                const isAdminValue = exists && rValue === 'admin';

                console.log("[ADMIN_AUDIT] Real-time admin observer evaluation update:");
                console.log("AUTH_UID=" + firebaseUser.uid);
                console.log("ADMIN_DOC_PATH=admins/" + firebaseUser.uid);
                console.log("DOC_EXISTS=" + exists);
                console.log("ROLE_VALUE=" + rValue);
                console.log("IS_ADMIN_RESULT=" + isAdminValue);

                setCurrentUser(prev => {
                  if (prev && prev.uid === firebaseUser.uid) {
                    const updated = {
                      ...prev,
                      isAdmin: isAdminValue
                    };
                    localStorage.setItem('sumora_user', JSON.stringify(updated));
                    return updated;
                  }
                  return prev;
                });
              }, (snapErr) => {
                console.warn("Real-time admin subscription failed:", snapErr.message);
              });

            } catch (err: any) {
              console.log('Firestore administrative collection check bypassed silently for uid:', firebaseUser.uid, err?.message);
            }
          }

          const userObj: User = {
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName,
            email: firebaseUser.email,
            photoURL: firebaseUser.photoURL,
            isAdmin: false // will be updated immediately if the onSnapshot callback fires
          };
          setCurrentUser(userObj);
          localStorage.setItem('sumora_user', JSON.stringify(userObj));
          
          if (Capacitor.isNativePlatform()) {
            console.log("[PushNotifications] Google login detected on native Android. Generating FCM token now...");
            requestPushPermissionAndRegister();
            // Secure fallback: Sync existing/cached FCM token immediately with the new user ID
            syncFcmTokenWithUser(firebaseUser.uid);
          } else {
            // Securely sync the user's existing FCM Token to their Firestore document upon login
            syncFcmTokenWithUser(firebaseUser.uid);
          }
        } else {
          // Keep persistent custom session if on mobile APK since native Firebase Auth does not exist locally
          if (!isMobileApk) {
            console.log("onAuthStateChanged triggered null user on web - clearing session.");
            setCurrentUser(null);
            setPermissionError(null);
            if (activeTabRef.current === 'upload') {
              setActiveTab('home');
            }
          } else {
            console.log("onAuthStateChanged triggered null on mobile APK - preserving synced session.");
          }
        }
      });
      return () => {
        unsubscribe();
        if (unsubscribeAdmin) {
          unsubscribeAdmin();
        }
      };
    }
  }, []);

  // 4. Handle saving/unsaving a Pin (Firestore saved_posts synchronization)
  const handleToggleSavePin = async (pinId: string, event?: any) => {
    if (event) {
      event.stopPropagation();
    }
    
    if (!currentUser) {
      setAuthSheetAction('save');
      setShowLoginBottomSheet(true);
      return;
    }

    if (isRealFirebase && db) {
      const docId = `${currentUser.uid}_${pinId}`;
      const saveRef = doc(db, 'saved_posts', docId);

      try {
        if (savedPinIds.includes(pinId)) {
          await deleteDoc(saveRef);
          console.log("Post Unsaved - Firebase doc deleted:", docId);
        } else {
          await setDoc(saveRef, {
            uid: currentUser.uid,
            postId: pinId,
            createdAt: serverTimestamp()
          });
          console.log("Post Saved - Firebase doc created:", docId);
        }
      } catch (error) {
        console.error("Firestore error in handleToggleSavePin:", error);
      }
    } else {
      // Offline fallback state update
      let updatedIds = [...savedPinIds];
      if (updatedIds.includes(pinId)) {
        updatedIds = updatedIds.filter(id => id !== pinId);
      } else {
        updatedIds.push(pinId);
      }
      setSavedPinIds(updatedIds);
      localStorage.setItem('sumora_saved_pin_ids', JSON.stringify(updatedIds));
    }
  };

  // 5. Handle liking/unliking a Pin (Firestore likes & posts.likesCount decrement/increment atomic updates)
  const handleToggleLikePin = async (pinId: string, event?: any) => {
    if (event) {
      event.stopPropagation();
    }

    if (!currentUser) {
      setAuthSheetAction('like');
      setShowLoginBottomSheet(true);
      return;
    }

    const isAlreadyLiked = !!userLikes[pinId];

    if (isRealFirebase && db) {
      const docId = `${currentUser.uid}_${pinId}`;
      const docRef = doc(db, 'likes', docId);
      const postRef = doc(db, 'posts', pinId);

      try {
        if (isAlreadyLiked) {
          // Unlike (atomic decrement of post likesCount)
          await deleteDoc(docRef);
          console.log("Post Unliked - doc deleted:", docId);
          try {
            await updateDoc(postRef, {
              likesCount: increment(-1)
            });
          } catch (updateErr: any) {
            // Handle missing pre-seeded pins by seeding them on-demand in DB
            if (updateErr.code === 'not-found' || (updateErr.message && updateErr.message.includes('No document to update'))) {
              const currentPin = pins.find(p => p.id === pinId);
              if (currentPin) {
                await setDoc(postRef, {
                  imageUrl: currentPin.imageUrl,
                  title: currentPin.title,
                  caption: currentPin.description || '',
                  category: currentPin.category || 'All',
                  tags: currentPin.tags || [],
                  author: currentPin.author || { name: 'System Admin', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop' },
                  likesCount: Math.max(0, (currentPin.likesCount || 0) - 1),
                  comments: currentPin.comments || [],
                  aspectRatio: currentPin.aspectRatio || 'aspect-[3/4]',
                  createdAt: serverTimestamp()
                });
                console.log("Post created on-the-fly under 'posts' since it didn't exist when unliking:", pinId);
              }
            } else {
              throw updateErr;
            }
          }
        } else {
          // Like (atomic increment of post likesCount)
          await setDoc(docRef, {
            uid: currentUser.uid,
            postId: pinId,
            createdAt: serverTimestamp()
          });
          console.log("Post Liked - doc created:", docId);
          try {
            await updateDoc(postRef, {
              likesCount: increment(1)
            });
          } catch (updateErr: any) {
            // Handle missing pre-seeded pins by seeding them on-demand in DB
            if (updateErr.code === 'not-found' || (updateErr.message && updateErr.message.includes('No document to update'))) {
              const currentPin = pins.find(p => p.id === pinId);
              if (currentPin) {
                await setDoc(postRef, {
                  imageUrl: currentPin.imageUrl,
                  title: currentPin.title,
                  caption: currentPin.description || '',
                  category: currentPin.category || 'All',
                  tags: currentPin.tags || [],
                  author: currentPin.author || { name: 'System Admin', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop' },
                  likesCount: (currentPin.likesCount || 0) + 1,
                  comments: currentPin.comments || [],
                  aspectRatio: currentPin.aspectRatio || 'aspect-[3/4]',
                  createdAt: serverTimestamp()
                });
                console.log("Post created on-the-fly under 'posts' since it didn't exist when liking:", pinId);
              }
            } else {
              throw updateErr;
            }
          }
        }

        // Update local state is crucial for instant and responsive likesCount changes in the UI!
        setPins(prev => prev.map(p => {
          if (p.id === pinId) {
            return {
              ...p,
              likesCount: Math.max(0, (p.likesCount || 0) + (isAlreadyLiked ? -1 : 1))
            };
          }
          return p;
        }));
      } catch (error) {
        console.error("Firestore error in handleToggleLikePin:", error);
      }
    } else {
      // Offline fallback visual mock updates
      setUserLikes(prev => {
        const next = { ...prev };
        if (isAlreadyLiked) {
          delete next[pinId];
        } else {
          next[pinId] = true;
        }
        return next;
      });

      setPins(prev => prev.map(p => {
        if (p.id === pinId) {
          return {
            ...p,
            likesCount: Math.max(0, (p.likesCount || 0) + (isAlreadyLiked ? -1 : 1))
          };
        }
        return p;
      }));
    }
  };

  // 6. Handle creating/publishing a new Pin post (with auto check for categories existence)
  const handleAddPin = async (newPin: Pin) => {
    if (isRealFirebase && db && currentUser && currentUser.isAdmin) {
      try {
        // Ensure category exists or add to 'categories' collection dynamically first!
        if (newPin.category && newPin.category !== 'All') {
          const categoryId = newPin.category.trim();
          const categoryRef = doc(db, 'categories', categoryId);
          const catSnap = await getDoc(categoryRef);
          if (!catSnap.exists()) {
            await setDoc(categoryRef, {
              name: categoryId,
              createdAt: serverTimestamp()
            });
            console.log("Category Created - doc added to categories:", categoryId);
          }
        }

        const postData = {
          imageUrl: newPin.imageUrl || '',
          thumbnailUrl: newPin.thumbnailUrl || getCloudinaryThumbnailUrl(newPin.imageUrl || ''),
          title: newPin.title || 'Untitled Post',
          caption: newPin.description || '',
          category: newPin.category || 'All',
          tags: newPin.tags || [],
          author: {
            name: newPin.author?.name || 'Sumora Creator',
            avatar: newPin.author?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
            email: newPin.author?.email || ''
          },
          likesCount: 0,
          comments: [],
          aspectRatio: newPin.aspectRatio || 'aspect-[3/4]',
          moderationStatus: 'safe',
          createdAt: serverTimestamp()
        };

        const docRef = await addDoc(collection(db, 'posts'), postData);
        console.log("Post Created - doc added to posts with ID:", docRef.id);
        const addedCard: Pin = {
          id: docRef.id,
          title: newPin.title,
          description: newPin.description,
          imageUrl: newPin.imageUrl,
          thumbnailUrl: newPin.thumbnailUrl || getCloudinaryThumbnailUrl(newPin.imageUrl || ''),
          category: newPin.category,
          tags: newPin.tags,
          likesCount: 0,
          comments: [],
          author: newPin.author,
          aspectRatio: newPin.aspectRatio || 'aspect-[3/4]'
        };
        setPins(prev => [addedCard, ...prev]);
      } catch (error) {
        console.error("Firestore error in handleAddPin:", error);
      }
    } else {
      // Normal user local session preview / Offline local storage fallback
      const updated = [newPin, ...pins];
      setPins(updated);
      const customCreated = updated.filter(p => p && p.id && typeof p.id === 'string' && (p.id.startsWith('custom-pin-') || p.id.startsWith('temp-')));
      localStorage.setItem('sumora_custom_created_pins', JSON.stringify(customCreated));
    }
  };

  // Background Upload/Publish pin flow triggered from UploadTab
  const handlePublishBackground = async (payload: {
    title: string;
    description: string;
    tags: string[];
    file: File | null;
    previewUrl: string;
    compressedBase64: string;
  }) => {
    const tempId = `session-pin-${Date.now()}`;
    const initialStatus = {
      status: 'uploading' as const,
      title: payload.title,
      thumbnailUrl: payload.previewUrl,
    };
    setUploadStatus(initialStatus);
    
    // Switch immediately to home feed as requested by user
    setActiveTab('home');

    try {
      let finalImageUrl = payload.previewUrl;
      let fileDataToSend = '';

      if (payload.file) {
        fileDataToSend = payload.compressedBase64;
      } else if (payload.previewUrl.startsWith('data:')) {
        fileDataToSend = payload.previewUrl;
      } else if (payload.previewUrl.startsWith('blob:')) {
        try {
          const blobResponse = await fetch(payload.previewUrl);
          const blobData = await blobResponse.blob();
          
          // Helper to compress image
          const compressImageToDataUrlLocal = (file: Blob, maxDimension = 1200, quality = 0.8): Promise<string> => {
            return new Promise((resolve) => {
              const img = new Image();
              img.onload = () => {
                try {
                  const canvas = document.createElement('canvas');
                  let width = img.width;
                  let height = img.height;
                  if (width > maxDimension || height > maxDimension) {
                    if (width > height) {
                      height = Math.round((height * maxDimension) / width);
                      width = maxDimension;
                    } else {
                      width = Math.round((width * maxDimension) / height);
                      height = maxDimension;
                    }
                  }
                  canvas.width = width;
                  canvas.height = height;
                  const ctx = canvas.getContext('2d');
                  if (!ctx) { resolve(''); return; }
                  ctx.drawImage(img, 0, 0, width, height);
                  resolve(canvas.toDataURL('image/jpeg', quality));
                } catch {
                  resolve('');
                }
              };
              img.onerror = () => resolve('');
              img.src = URL.createObjectURL(file);
            });
          };
          fileDataToSend = await compressImageToDataUrlLocal(blobData, 1200, 0.8);
        } catch {
          // ignore
        }
      } else {
        fileDataToSend = payload.previewUrl;
      }

      if (!fileDataToSend) {
        throw new Error("No image data found. Please select a photo.");
      }

      console.log("[Background Upload] Uploading image to Cloudinary...");
      const response = await fetch(getApiUrl('/api/upload-to-cloudinary'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fileData: fileDataToSend }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        if (errorText.includes('<!DOCTYPE') || errorText.includes('<!doctype')) {
          throw new Error("Android App me Upload karne ke liye public VITE_API_URL set karein ya app ko Production me deploy karein. Private preview URLs APK me accessible nahi hoti hain.");
        }
        let errorData: any = {};
        try {
          errorData = JSON.parse(errorText);
        } catch {}
        throw new Error(errorData.error || `Upload failed with status ${response.status}`);
      }

      const responseText = await response.text();
      if (responseText.includes('<!DOCTYPE') || responseText.includes('<!doctype')) {
        throw new Error("Android App me Upload karne ke liye public VITE_API_URL set karein ya app ko Production me deploy karein. Private preview URLs APK me accessible nahi hoti hain.");
      }
      let data;
      try {
        data = JSON.parse(responseText);
      } catch {
        throw new Error("Invalid server response format. Expected JSON, got HTML/text.");
      }

      if (!data.secure_url) {
        throw new Error("Upload did not return secure URL from server.");
      }
      finalImageUrl = data.secure_url;
      const finalThumbnailUrl = getCloudinaryThumbnailUrl(finalImageUrl);

      let savedId = tempId;

      if (isRealFirebase && db && currentUser) {
        console.log("[Background Upload] Submitting metadata to secure backend submit-upload endpoint...");
        const idToken = auth.currentUser ? await auth.currentUser.getIdToken(true) : '';
        
        const submitResponse = await fetch(getApiUrl('/api/submit-upload'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${idToken}`
          },
          body: JSON.stringify({
            imageUrl: finalImageUrl,
            thumbnailUrl: finalThumbnailUrl,
            title: payload.title,
            description: payload.description,
            tags: payload.tags,
            category: 'Aesthetic'
          })
        });

        if (!submitResponse.ok) {
          const submitErrorText = await submitResponse.text().catch(() => '');
          if (submitErrorText.includes('<!DOCTYPE') || submitErrorText.includes('<!doctype')) {
            throw new Error("Database update fails: Private preview URLs are protected. Deploy the app to production to get a public VITE_API_URL.");
          }
          let errorData: any = {};
          try {
            errorData = JSON.parse(submitErrorText);
          } catch {}
          throw new Error(errorData.error || "Failed to submit metadata to database.");
        }

        const submitResponseText = await submitResponse.text();
        if (submitResponseText.includes('<!DOCTYPE') || submitResponseText.includes('<!doctype')) {
          throw new Error("Database update fails: Private preview URLs are protected. Deploy the app to production to get a public VITE_API_URL.");
        }
        let submitResult;
        try {
          submitResult = JSON.parse(submitResponseText);
        } catch {
          throw new Error("Failed to parse submit response JSON.");
        }

        if (submitResult.id) {
          savedId = submitResult.id;
        }
      } else {
        const mockQueueItem = {
          id: tempId,
          imageUrl: finalImageUrl,
          thumbnailUrl: finalThumbnailUrl,
          title: payload.title,
          description: payload.description,
          tags: payload.tags,
          uid: currentUser?.uid || 'guest',
          authorName: currentUser?.displayName || 'Guest User',
          moderationStatus: 'safe',
          createdAt: new Date().toISOString()
        };
        const existing = JSON.parse(localStorage.getItem('sumora_mock_upload_queue') || '[]');
        localStorage.setItem('sumora_mock_upload_queue', JSON.stringify([mockQueueItem, ...existing]));
      }

      const newPinObj: Pin = {
        id: savedId,
        title: payload.title,
        description: payload.description,
        imageUrl: finalImageUrl,
        thumbnailUrl: finalThumbnailUrl,
        category: 'Aesthetic',
        aspectRatio: 'aspect-[3/4]',
        likesCount: 0,
        comments: [],
        author: {
          name: currentUser?.displayName || 'Sumora Creator',
          avatar: currentUser?.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
          email: currentUser?.email || ''
        },
        tags: payload.tags
      };

      // Add to sessionUploadedPins
      setSessionUploadedPins(prev => {
        const next = [newPinObj, ...prev];
        sessionStorage.setItem('sumora_session_uploaded_pins', JSON.stringify(next));
        return next;
      });

      setUploadStatus({
        status: 'success',
        title: payload.title,
        thumbnailUrl: finalImageUrl,
      });

      // Clear the notification after 5 seconds automatically
      setTimeout(() => {
        setUploadStatus(prev => prev && prev.status === 'success' ? null : prev);
      }, 5000);

    } catch (err: any) {
      console.error("[Background Upload] Failed:", err);
      setUploadStatus({
        status: 'error',
        title: payload.title,
        thumbnailUrl: payload.previewUrl,
        errorMsg: err.message || "Failed to upload curation.",
      });
    }
  };

  // 7. Login/Logout triggers
  const handleLoginUser = async (user: User) => {
    if (isRealFirebase && db && user) {
      let isAdminValue = user.isAdmin || false;
      try {
        // Sync user document
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid: user.uid,
            name: user.displayName || 'Sumora Explorer',
            username: user.email ? user.email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '') : `user${Math.floor(100+Math.random()*900)}`,
            email: user.email || '',
            photoURL: user.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&auto=format&fit=crop',
            createdAt: serverTimestamp(),
            hasSetCustomUsername: false // Flag to know if they set customized username!
          });
          console.log("User Registered - doc created inside users/{uid} collection for:", user.uid);
        } else {
          console.log("User Verified - doc already exists in users/{uid} collection for:", user.uid);
          // Update photo and email if they changed from Google
          const updates: any = {};
          if (user.photoURL && userSnap.data().photoURL !== user.photoURL) {
            updates.photoURL = user.photoURL;
          }
          if (user.email && userSnap.data().email !== user.email) {
            updates.email = user.email;
          }
          if (Object.keys(updates).length > 0) {
            await setDoc(userRef, updates, { merge: true });
          }
        }

        const docRef = doc(db, 'admins', user.uid);
        const docSnap = await getDoc(docRef);
        const exists = docSnap.exists();
        const dData = exists ? docSnap.data() : null;
        const rValue = dData?.role || 'none';

        if (exists && rValue === 'admin') {
          isAdminValue = true;
        }

        console.log("[ADMIN_AUDIT] Custom login handler evaluation:");
        console.log("AUTH_UID=" + user.uid);
        console.log("ADMIN_DOC_PATH=admins/" + user.uid);
        console.log("DOC_EXISTS=" + exists);
        console.log("ROLE_VALUE=" + rValue);
        console.log("IS_ADMIN_RESULT=" + isAdminValue);
      } catch (err: any) {
        console.log('Firestore user/admin login configuration check bypassed silently for uid:', user.uid, err?.message);
        console.log("[ADMIN_AUDIT] Error during custom login handler evaluation:");
        console.log("AUTH_UID=" + user.uid);
        console.log("ADMIN_DOC_PATH=admins/" + user.uid);
        console.log("DOC_EXISTS=false");
        console.log("ROLE_VALUE=none");
        console.log("IS_ADMIN_RESULT=" + isAdminValue);
      }
      setCurrentUser({ ...user, isAdmin: isAdminValue });
    } else {
      console.error("Authentication rejected: Firebase must be fully configured to authorize sessions.");
      setCurrentUser(null);
    }
  };

  const handleLogoutUser = async () => {
    if (isRealFirebase && auth) {
      try {
        await signOut(auth);
      } catch (err) {
        console.error('[Firebase Auth] Signout Failed:', err);
      }
    }
    localStorage.removeItem('sumora_user');
    setCurrentUser(null);
    setPermissionError(null);
    setSavedPinIds([]);
    setUserLikes({});
    if (activeTabRef.current === 'upload') {
      setActiveTab('home');
    }
  };

  const handleDeleteAccountUser = async () => {
    if (!currentUser) return;

    try {
      if (isRealFirebase && db && auth?.currentUser) {
        const uid = auth.currentUser.uid;
        const userRef = doc(db, 'users', uid);
        
        // Backup the current user document data first for potential rollback in case auth deletion fails
        let userDocData: any = null;
        try {
          const userDocSnap = await getDoc(userRef);
          if (userDocSnap.exists()) {
            userDocData = userDocSnap.data();
          }
        } catch (fetchErr) {
          console.warn("[Firebase Auth] Could not fetch user data for backup:", fetchErr);
        }

        // Delete Firestore document first
        await deleteDoc(userRef);
        console.log('[Firebase Auth] Deleted user document from Firestore');

        try {
          // Attempt to delete user auth credentials
          await deleteUser(auth.currentUser);
          console.log('[Firebase Auth] Deleted user authentication credentials');
        } catch (authErr: any) {
          console.error('[Firebase Auth] deleteUser failed, rolling back Firestore user document:', authErr);
          // Rollback Firestore user document to preserve data integrity
          if (userDocData) {
            await setDoc(userRef, userDocData);
            console.log('[Firebase Auth] Successfully restored Firestore user document.');
          }
          throw authErr;
        }
      }
    } catch (err: any) {
      console.error('[Firebase Auth] Failed to delete account from backend:', err);
      let friendlyMessage = err?.message || "Failed to delete account from backend. Please try again.";
      if (err?.code === 'auth/requires-recent-login' || String(err).includes('requires-recent-login')) {
        friendlyMessage = "For security reasons, this sensitive action requires a recent login. Please log out and back in, then try again.";
      }
      alert(friendlyMessage);
      return; // Stop flow and prevent local purge
    }

    // Perform final client-side purge only if backend deletion succeeds
    setCurrentUser(null);
    setPermissionError(null);
    setSavedPinIds([]);
    setUserLikes({});
    setIsSettingsOpen(false);
  };

  const handleDeletePin = async (pinId: string) => {
    // Save current states for a potential rollback
    const originalPins = [...pins];
    const originalDeletedPinIds = [...deletedPinIds];

    // 1. Filter out of active local list
    const updated = pins.filter(p => p.id !== pinId);
    setPins(updated);

    // 2. Track in deleted list persistently so it never returns (critical for preloaded INITIAL_PINS)
    setDeletedPinIds(prev => {
      const next = [...new Set([...prev, pinId])];
      localStorage.setItem('sumora_deleted_pin_ids', JSON.stringify(next));
      return next;
    });

    const customCreated = updated.filter(p => p && p.id && typeof p.id === 'string' && p.id.startsWith('custom-pin-'));
    localStorage.setItem('sumora_custom_created_pins', JSON.stringify(customCreated));

    if (isRealFirebase && db) {
      try {
        // Delete from 'posts' collection
        const docRef = doc(db, 'posts', pinId);
        await deleteDoc(docRef);
        console.log(`Successfully deleted post ${pinId} from Firestore 'posts' collection`);
        
        // Let's also record this pin ID in a general 'deleted_pins' collection so other clients / admin syncs can filter it out
        try {
          const deleteRecordRef = doc(db, 'deleted_pins', pinId);
          await setDoc(deleteRecordRef, {
            deletedAt: serverTimestamp(),
            deletedBy: currentUser?.uid || 'unknown'
          });
          console.log(`Recorded deletion receipt for pin ${pinId} on Firestore`);
        } catch (recErr) {
          console.warn("Failed to write Firestore delete receipt (non-fatal):", recErr);
        }
      } catch (err: any) {
        console.error("Firestore delete failed. Reverting local changes. Error:", err);
        
        // Rollback local states
        setPins(originalPins);
        setDeletedPinIds(originalDeletedPinIds);
        localStorage.setItem('sumora_deleted_pin_ids', JSON.stringify(originalDeletedPinIds));
        const originalCustomCreated = originalPins.filter(p => p && p.id && typeof p.id === 'string' && p.id.startsWith('custom-pin-'));
        localStorage.setItem('sumora_custom_created_pins', JSON.stringify(originalCustomCreated));
        
        alert(`Failed to delete pin: ${err?.message || "Permission denied or database error."}`);
      }
    }
  };

  const handleEditPin = (pinId: string, updatedFields: Partial<Pin>) => {
    const updated = pins.map(p => {
      if (p.id === pinId) {
        return { ...p, ...updatedFields };
      }
      return p;
    });
    setPins(updated);
    const customCreated = updated.filter(p => p && p.id && typeof p.id === 'string' && p.id.startsWith('custom-pin-'));
    localStorage.setItem('sumora_custom_created_pins', JSON.stringify(customCreated));
  };

  // Semantic related terminology expands to map elements without titles or tags smoothly
  const SEMANTIC_EXPANSIONS: { [key: string]: string[] } = {
    'phone': ['ui', 'ux', 'dashboard', 'productivity', 'layout', 'workspace', 'design', 'device', 'mobile', 'screen'],
    'ui': ['phone', 'ux', 'dashboard', 'productivity', 'layout', 'design', 'screen', 'interface'],
    'ux': ['phone', 'ui', 'dashboard', 'productivity', 'layout', 'design', 'screen', 'interface'],
    'app': ['ui', 'ux', 'phone', 'device', 'screen', 'dashboard', 'productivity'],
    'krishna': ['god', 'lord', 'divine', 'spiritual', 'temple', 'sunset', 'clouds', 'flute', 'nature', 'peace', 'shree'],
    'god': ['krishna', 'lord', 'divine', 'spiritual', 'temple', 'peace'],
    'lord': ['krishna', 'god', 'divine', 'spiritual', 'temple', 'peace'],
    'spiritual': ['krishna', 'god', 'lord', 'divine', 'temple', 'flute', 'shree'],
    'tattoo': ['ink', 'pen', 'sketch', 'art', 'flute', 'drawing', 'symbol'],
    'ink': ['tattoo', 'sketch', 'art', 'flute', 'drawing', 'symbol'],
    'wallpaper': ['clouds', 'sunset', 'nature', 'mountains', 'scenery', 'spiritual', 'phone'],
    'palace': ['heritage', 'jaipur', 'culture', 'palaces', 'history', 'royal'],
    'jaipur': ['palace', 'heritage', 'culture', 'history', 'palaces', 'royal'],
    'workspace': ['desksetup', 'minimalist', 'productivity', 'office', 'interior', 'computer']
  };

  const getSearchSuggestions = (queryStr: string) => {
    const cleaned = queryStr.toLowerCase().trim();
    if (!cleaned) return [];
    const candidates = new Set<string>();

    pins.forEach(pin => {
      // Extract active tags present in the actual pins of the app
      pin.tags?.forEach(tag => {
        if (tag.toLowerCase().includes(cleaned)) {
          candidates.add(tag.toLowerCase().trim());
        }
      });
    });

    return Array.from(candidates).slice(0, 6);
  };

  // 6. Filtering variables with dynamic synonym and fallback redirect mapper
  const filteredPins = pins.filter(pin => {
    const matchesCategory = selectedCategory === 'All' || pin.category.toLowerCase() === selectedCategory.toLowerCase();
    
    const queryStr = searchQuery.toLowerCase().trim();
    if (queryStr === '') return matchesCategory;

    const queryParts = queryStr.split(/\s+/);
    const matchesSearch = queryParts.every(part => {
      const literalMatch = 
        pin.title.toLowerCase().includes(part) ||
        (pin.description || '').toLowerCase().includes(part) ||
        pin.category.toLowerCase().includes(part) ||
        (pin.tags || []).some(tag => tag.toLowerCase().includes(part));

      if (literalMatch) return true;

      const mappedSynonyms = SEMANTIC_EXPANSIONS[part] || [];
      if (mappedSynonyms.length > 0) {
        return mappedSynonyms.some(synonym => 
          pin.title.toLowerCase().includes(synonym) ||
          (pin.description || '').toLowerCase().includes(synonym) ||
          pin.category.toLowerCase().includes(synonym) ||
          (pin.tags || []).some(tag => tag.toLowerCase().includes(synonym))
        );
      }

      return false;
    });

    return matchesCategory && matchesSearch;
  });

  // Filter session uploaded pins so they match the active categories/filters
  const sessionUploadedFiltered = sessionUploadedPins.filter(pin => {
    const matchesCategory = selectedCategory === 'All' || pin.category.toLowerCase() === selectedCategory.toLowerCase();
    
    const queryStr = searchQuery.toLowerCase().trim();
    if (queryStr === '') return matchesCategory;

    const queryParts = queryStr.split(/\s+/);
    return queryParts.every(part => {
      const literalMatch = 
        pin.title.toLowerCase().includes(part) ||
        (pin.description || '').toLowerCase().includes(part) ||
        pin.category.toLowerCase().includes(part) ||
        (pin.tags || []).some(tag => tag.toLowerCase().includes(part));
      if (literalMatch) return true;

      const mappedSynonyms = SEMANTIC_EXPANSIONS[part] || [];
      if (mappedSynonyms.length > 0) {
        return mappedSynonyms.some(synonym => 
          pin.title.toLowerCase().includes(synonym) ||
          (pin.description || '').toLowerCase().includes(synonym) ||
          pin.category.toLowerCase().includes(synonym) ||
          (pin.tags || []).some(tag => tag.toLowerCase().includes(synonym))
        );
      }
      return false;
    });
  });

  // Since user requested photos should never be visible in the home feed until approved by an admin,
  // we do not show optimistic unapproved uploads here. They are visible in Profile Tab -> Uploads as "pending".
  const finalPinsFeed = filteredPins;

  // Calculate my created pins for profile tab
  const myCreatedPins = pins.filter(p => p && p.id && typeof p.id === 'string' && p.id.startsWith('custom-pin-'));

  if (isExited) {
    return (
      <div className="fixed inset-0 z-50 bg-black text-white flex flex-col items-center justify-center p-6 text-center">
        <SumoraLogo className="w-32 h-32 mb-6" />
        <h1 className="text-4xl font-extrabold tracking-tight mb-2 font-sans text-white">Thank you!</h1>
        <p className="text-zinc-500 text-xs max-w-xs mb-6 leading-relaxed font-sans">
          You have exited Sumora session cleanly. Refresh or reload this page to enter your creative discover workspace again.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="px-6 py-3 rounded-xl bg-red-600 hover:bg-red-750 text-white font-black text-xs cursor-pointer transition-all active:scale-95 tracking-wide"
        >
          RE-ENTER WORKSPACE
        </button>
      </div>
    );
  }

  const handleSplashComplete = async () => {
    setShowSplash(false);
  };

  if (showSplash) {
    return <Splash onComplete={handleSplashComplete} />;
  }

  if (isInitiallyLoading) {
    return <SkeletonFeed />;
  }

  return (
    <div 
      className="min-h-screen bg-zinc-950 text-white font-sans selection:bg-red-500 selection:text-white flex flex-col justify-between overflow-x-hidden"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      
      {/* 1. APP NAVBAR HEADER */}
      <header className="sticky top-0 z-30 bg-zinc-950/85 backdrop-blur-md border-b border-zinc-900 py-4 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          
          {/* Logo with Red badge */}
          <div className="flex items-center gap-2 cursor-pointer select-none group" onClick={() => { setSelectedCategory('All'); setSearchQuery(''); handleNavigateTab('home'); }}>
            <SumoraLogo className="w-8 h-8 drop-shadow-lg transition-transform duration-300 group-hover:scale-105" />
            <span className="text-xl font-black font-sans tracking-tight text-white select-none transition-colors duration-200 group-hover:text-red-500">
              Sumora
            </span>
          </div>

          {/* Desktop Direct Search query box with dynamic autocomplete suggestions */}
          <div className="hidden md:flex flex-1 max-w-lg items-center bg-zinc-900 border border-zinc-800 rounded-full px-4.5 py-2 group focus-within:border-red-600 focus-within:ring-1 focus-within:ring-red-600 transition-all relative">
            <SearchIcon className="w-4 h-4 text-zinc-550 mr-2.5 group-focus-within:text-red-500" />
            <input
              type="text"
              placeholder="Search wallpapers, tattoos, designs..."
              value={searchQuery}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                handleNavigateTab('home'); // dynamically route to feed on active query typing
                setShowSuggestions(true);
              }}
              className="w-full bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-hidden"
            />
            {searchQuery && (
              <button 
                onClick={() => {
                  setSearchQuery('');
                  setShowSuggestions(false);
                }} 
                className="p-0.5 rounded-full hover:bg-zinc-800 text-zinc-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Suggestions list popup */}
            {showSuggestions && searchQuery.trim() !== '' && (
              <div className="absolute top-11 left-0 right-0 bg-zinc-900/98 backdrop-blur-md border border-zinc-800 rounded-2xl shadow-2xl p-2 z-50 flex flex-col max-h-60 overflow-y-auto">
                <div className="p-1.5 px-2 border-b border-zinc-805/40 mb-1">
                  <p className="text-[9px] font-mono tracking-widest text-zinc-550 uppercase">Autocomplete Match</p>
                </div>
                {getSearchSuggestions(searchQuery).length === 0 ? (
                  <div className="p-2.5 text-[11px] text-zinc-500 font-mono">No direct matches. We will run custom semantic fallback search on enter.</div>
                ) : (
                  getSearchSuggestions(searchQuery).map(item => (
                    <button
                      key={item}
                      onClick={() => {
                        setSearchQuery(item);
                        setShowSuggestions(false);
                      }}
                      className="w-full text-left p-2 text-[11px] text-zinc-300 hover:bg-zinc-800 hover:text-white rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      <SearchIcon className="w-3 h-3 text-zinc-500" />
                      <span>{item}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Header Action controls matching the screenshot bells + plus */}
          <div className="flex items-center gap-3">
            {/* Create Pin symbol button: only show to authenticated admins */}
            {currentUser?.isAdmin && (
              <button
                onClick={() => {
                  if (!currentUser) {
                    alert('Please configure session or Sign-In inside the Profile section to create custom Pins!');
                    handleNavigateTab('profile');
                  } else {
                    handleOpenAddModal();
                  }
                }}
                title="Add New Curation"
                className="w-9.5 h-9.5 rounded-full bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 flex items-center justify-center text-zinc-100 hover:text-red-500 hover:scale-105 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-5 h-5 stroke-[2.5px]" />
              </button>
            )}

            {/* Settings gear button */}
            <button
              onClick={handleOpenSettings}
              title="Settings"
              className="w-9.5 h-9.5 rounded-full bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 flex items-center justify-center text-zinc-100 hover:text-white hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <Settings className="w-4.5 h-4.5 animate-spin-slow hover:rotate-45 duration-300" />
            </button>
          </div>

        </div>
      </header>

      {/* 2. DYNAMIC CONTENT AREA */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-24">
        <AnimatePresence mode="wait">
          
          {/* TAB 1: HOME PINS FEED */}
          {activeTab === 'home' && (
            <motion.div
              key="feed-tab"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* PULL TO REFRESH INTERACTIVE PROGRESS ENGINE */}
              {(pullY > 0 || isManualRefreshing) && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: pullY > 0 ? pullY : 56, opacity: 1 }}
                  onClick={async () => {
                    if (isManualRefreshing) return;
                    setIsManualRefreshing(true);
                    setPullY(60);
                    try {
                      await handleLoadInitialPins();
                    } catch (e) {
                      console.error(e);
                    } finally {
                      setTimeout(() => {
                        setIsManualRefreshing(false);
                        setPullY(0);
                      }, 800);
                    }
                  }}
                  className="w-full overflow-hidden flex items-center justify-center transition-all bg-zinc-950/20 border border-zinc-900 border-dashed rounded-2xl cursor-pointer p-1 active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5 px-4.5 py-2 bg-zinc-900/90 border border-zinc-800 rounded-full shadow-2xl select-none hover:bg-zinc-850">
                    <RefreshCw 
                      className={`w-3.5 h-3.5 text-red-500 duration-100 ${isManualRefreshing ? 'animate-spin' : ''}`}
                      style={{ transform: isManualRefreshing ? undefined : `rotate(${pullY * 5}deg)` }}
                    />
                    <span className="text-[10px] font-mono tracking-wider text-zinc-300 uppercase">
                      {isManualRefreshing 
                        ? 'Refreshing pins...' 
                        : pullY >= 60 
                          ? 'Release to load' 
                          : 'Pull down or tap to refresh'
                      }
                    </span>
                  </div>
                </motion.div>
              )}
              {/* Real-time description note indicator if filtered */}
              {(selectedCategory !== 'All' || searchQuery) && (
                <div className="flex items-center justify-between p-3.5 bg-zinc-900/60 border border-zinc-850 rounded-2xl">
                  <p className="text-xs text-zinc-400 font-mono">
                    Showing results for:{' '}
                    <span className="text-white font-bold font-sans">
                      {selectedCategory !== 'All' ? `[Category: ${selectedCategory}]` : ''}{' '}
                      {searchQuery ? `[Query: "${searchQuery}"]` : ''}
                    </span>
                  </p>
                  <button
                    onClick={() => {
                      setSelectedCategory('All');
                      setSearchQuery('');
                    }}
                    className="text-xs text-white bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-lg hover:underline"
                  >
                    Clear Filter
                  </button>
                </div>
              )}

              {/* MASONRY PIN BOARD GRID (Matches responsive column layout) */}
              {finalPinsFeed.length === 0 ? (
                <div className="text-center py-20 px-4 bg-zinc-900/35 border border-zinc-850 rounded-3xl">
                  <Sparkles className="w-12 h-12 text-zinc-750 mx-auto mb-4 animate-bounce" />
                  <p className="font-extrabold text-lg text-zinc-300">No curators match your search</p>
                  <p className="text-zinc-500 text-xs mt-1.5 max-w-sm mx-auto leading-relaxed">
                    We couldn't locate pins matching "{searchQuery || selectedCategory}". Try clear filter or post your own pin!
                  </p>
                  <button
                    onClick={() => {
                      setSelectedCategory('All');
                      setSearchQuery('');
                    }}
                    className="mt-6 px-5 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-xs transition-all cursor-pointer"
                  >
                    View All Pins
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  <StableMasonryGrid
                    items={finalPinsFeed.slice(0, visiblePinsCount)}
                    renderItem={(pin) => (
                      <PinCard
                        pin={pin}
                        onSelect={handleSelectPin}
                        isSavedGlobally={savedPinIds.includes(pin.id)}
                        onToggleSave={handleToggleSavePin}
                        isLikedGlobally={!!userLikes[pin.id]}
                        onToggleLike={handleToggleLikePin}
                      />
                    )}
                  />

                  {finalPinsFeed.length > visiblePinsCount && (
                    <div className="py-8 text-center flex flex-col items-center justify-center gap-2.5">
                      <div className="flex items-center gap-1.5 text-zinc-500 text-[10.5px] font-mono tracking-widest uppercase animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-650 animate-ping"></span>
                        Scroll to discover more... ({finalPinsFeed.length - visiblePinsCount} remaining)
                      </div>
                      <div className="h-0.5 w-16 bg-gradient-to-r from-transparent via-zinc-800 to-transparent"></div>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {/* TAB 2: EXPLORE / SEARCH CATEGORY HUB */}
          {activeTab === 'search' && (
            <motion.div
              key="search-tab"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
            >
              <SearchTabContent
                pins={pins}
                onSelectPin={handleSelectPin}
                savedPinIds={savedPinIds}
                onToggleSave={handleToggleSavePin}
                userLikes={userLikes}
                onToggleLike={handleToggleLikePin}
                allCategories={allCategories}
                setPins={setPins}
              />
            </motion.div>
          )}

          {/* TAB 3: USER PROFILE TABLET */}
          {activeTab === 'profile' && (
            <motion.div
              key="profile-tab"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <ProfileTab
                currentUser={currentUser}
                onLogin={handleLoginUser}
                onLogout={handleLogoutUser}
                savedPinIds={savedPinIds}
                createdPins={myCreatedPins}
                allPins={pins}
                onSelectPin={handleSelectPin}
                onToggleSave={handleToggleSavePin}
                onDeletePin={handleDeletePin}
                onEditPin={handleEditPin}
                onAddPin={handleAddPin}
                permissionError={permissionError}
                allCategories={allCategories}
                onAddCustomCategory={handleAddCustomCategory}
                userLikes={userLikes}
                onToggleLike={handleToggleLikePin}
              />
            </motion.div>
          )}

          {/* TAB: UPLOAD CREATIVITY CONTENT (Only for logged-in users) */}
          {activeTab === 'upload' && currentUser && (
            <motion.div
              key="upload-tab"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <UploadTab
                currentUser={currentUser}
                onNavigateTab={handleNavigateTab}
                onStartUpload={handlePublishBackground}
              />
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* PERSISTENT FLOATING BOTTOM UPLOAD PROGRESS TOAST */}
      <AnimatePresence>
        {uploadStatus && (
          <motion.div
            key="upload-status-toast"
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.95 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-35 bg-zinc-950/95 border border-zinc-850 rounded-2xl px-5 py-4 shadow-2xl backdrop-blur-xl flex items-center justify-between gap-4 max-w-sm w-[90%] overflow-hidden"
          >
            {uploadStatus.status === 'uploading' ? (
              // Uploading phase: ONLY show "Uploading..." and the red progress line at bottom
              <div className="w-full flex items-center justify-center py-1">
                <p className="text-sm font-semibold text-white tracking-wide animate-pulse">
                  Uploading...
                </p>
              </div>
            ) : (
              // Success/Error completed phase
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">
                      {uploadStatus.status === 'success' ? 'Uploaded' : 'Upload failed'}
                    </p>
                    {uploadStatus.status === 'error' && (
                      <p className="text-[10px] text-red-400 font-mono mt-1 leading-normal break-words">
                        {uploadStatus.errorMsg}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {uploadStatus.status === 'success' && (
                    <div className="w-5 h-5 bg-emerald-500/25 border border-emerald-500/40 rounded-full flex items-center justify-center text-emerald-400">
                      <Check className="w-3.5 h-3.5 stroke-[3px]" />
                    </div>
                  )}
                  <button
                    onClick={() => setUploadStatus(null)}
                    className="p-1.5 bg-zinc-900 hover:bg-zinc-850 text-zinc-400 hover:text-white rounded-full transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}

            {/* Moving red progress line during upload at the absolute bottom */}
            {uploadStatus.status === 'uploading' && (
              <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-zinc-900 overflow-hidden">
                <motion.div 
                  className="h-full bg-red-600 rounded-full"
                  initial={{ x: "-100%", width: "50%" }}
                  animate={{ x: "200%" }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. PERSISTENT COMFY FLOATING BOTTOM NAV BAR */}
      <footer className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 bg-zinc-950/80 border border-zinc-800/80 rounded-full px-5 py-3 shadow-2xl backdrop-blur-lg flex items-center justify-around gap-8 max-w-sm w-[90%]">
        {/* Navigation Home Icon */}
        <button
          onClick={() => { handleNavigateTab('home'); setSelectedCategory('All'); }}
          className={`flex flex-col items-center justify-center p-1.5 rounded-full transition-all cursor-pointer relative ${
            activeTab === 'home' ? 'text-white scale-110' : 'text-zinc-500 hover:text-zinc-400'
          }`}
          title="Curated Feed"
        >
          <Home className="w-5.5 h-5.5" />
          {activeTab === 'home' && (
            <motion.div layoutId="navMarker" className="absolute -bottom-1 w-1 h-1 bg-white rounded-full" />
          )}
        </button>

        {/* Navigation Search Icon */}
        <button
          onClick={() => handleNavigateTab('search')}
          className={`flex flex-col items-center justify-center p-1.5 rounded-full transition-all cursor-pointer relative ${
            activeTab === 'search' ? 'text-white scale-110' : 'text-zinc-500 hover:text-zinc-400'
          }`}
          title="Search category"
        >
          <SearchIcon className="w-5.5 h-5.5" />
          {activeTab === 'search' && (
            <motion.div layoutId="navMarker" className="absolute -bottom-1 w-1 h-1 bg-white rounded-full" />
          )}
        </button>

        {/* Navigation Upload Icon (Only for logged-in users) */}
        {currentUser && (
          <button
            onClick={() => handleNavigateTab('upload')}
            className={`flex flex-col items-center justify-center p-1.5 rounded-full transition-all cursor-pointer relative ${
              activeTab === 'upload' ? 'text-white scale-110' : 'text-zinc-500 hover:text-zinc-400'
            }`}
            title="Upload Curation"
          >
            <Plus className="w-5.5 h-5.5" />
            {activeTab === 'upload' && (
              <motion.div layoutId="navMarker" className="absolute -bottom-1 w-1 h-1 bg-white rounded-full" />
            )}
          </button>
        )}

        {/* Navigation Profile Icon */}
        <button
          onClick={() => handleNavigateTab('profile')}
          className={`flex flex-col items-center justify-center p-1.5 rounded-full transition-all cursor-pointer relative ${
            activeTab === 'profile' ? 'text-white scale-110 font-bold' : 'text-zinc-500 hover:text-zinc-400'
          }`}
          title="Profile Workspace"
        >
          <UserIcon className="w-5.5 h-5.5" />
          {activeTab === 'profile' && (
            <motion.div layoutId="navMarker" className="absolute -bottom-1 w-1 h-1 bg-white rounded-full" />
          )}
        </button>
      </footer>

      {/* 4. MODAL: DETAILED PIN EXPANSION VIEW */}
      <AnimatePresence>
        {selectedPin && (
          <PinDetailModal
            pin={pins.find(p => p.id === selectedPin.id) || selectedPin}
            allPins={pins}
            onClose={handleClosePinDetail}
            onSelectPin={handleSelectPin}
            isSavedGlobally={savedPinIds.includes(selectedPin.id)}
            onToggleSave={(pinId) => handleToggleSavePin(pinId)}
            currentUser={currentUser}
            onDeletePin={handleDeletePin}
            onEditPin={handleEditPin}
            isLikedGlobally={!!userLikes[selectedPin.id]}
            onToggleLike={handleToggleLikePin}
            autoScrollToTop={!isBackNavigatingRef.current}
          />
        )}
      </AnimatePresence>

      {/* 5. MODAL: CREATIVITY PIN COMPOSER */}
      <AnimatePresence>
        {showAddModal && (
          <AddPinModal
            onClose={handleCloseAddModal}
            onAddPin={handleAddPin}
            allCategories={allCategories}
          />
        )}
      </AnimatePresence>

      {/* 6. SYSTEM DIALOG: SYSTEM EXIT CONFIRMATION PROMPT */}
      <AnimatePresence>
        {showExitPrompt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 select-none">
            {/* Dark glass backdrop mask */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseExitPrompt}
              className="fixed inset-0 bg-black/80 backdrop-blur-md"
            />

            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative bg-zinc-900 border border-zinc-800 rounded-3xl p-6 w-full max-w-xs text-center z-10 shadow-2xl"
            >
              <SumoraLogo className="w-16 h-16 mx-auto mb-4" />
              <h3 className="text-xl font-extrabold text-white mb-2 font-sans tracking-tight font-sans">Do you want to exit Sumora?</h3>
              <p className="text-zinc-400 text-xs mb-6 leading-relaxed font-sans">
                Aapko Sumora app se bahar nikalna hai? Click "HA" to close.
              </p>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsExited(true)}
                  className="flex-1 py-3 bg-white hover:bg-zinc-200 text-black font-black text-xs rounded-xl cursor-pointer transition-all active:scale-95"
                >
                  HA (YES)
                </button>
                <button
                  onClick={handleCloseExitPrompt}
                  className="flex-1 py-3 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 font-bold text-xs rounded-xl cursor-pointer transition-all active:scale-95 border border-zinc-700"
                >
                  NAHI (NO)
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 8. IN-APP FLOATING NOTIFICATION TOAST */}
      <AnimatePresence>
        {inAppToast && (
          <motion.div
            initial={{ opacity: 0, y: -80, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -40, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 350 }}
            className="fixed top-4 left-4 right-4 md:left-auto md:right-4 md:w-96 bg-zinc-950 border border-zinc-850 shadow-2xl rounded-2xl p-4 z-[9999] flex items-start gap-3 cursor-pointer select-none"
            onClick={() => {
              if (inAppToast.postId) {
                // Find and load the pin details modal
                const matchedPin = pins.find(p => p.id === inAppToast.postId);
                if (matchedPin) {
                  setSelectedPin(matchedPin);
                  setPinHistory([matchedPin]);
                } else {
                  // Fallback: manually fetch and trigger open
                  const dummyPin: Pin = {
                    id: inAppToast.postId,
                    title: inAppToast.title,
                    description: inAppToast.message,
                    imageUrl: inAppToast.imageUrl || "/logo.svg",
                    thumbnailUrl: inAppToast.imageUrl || "/logo.svg",
                    category: "General",
                    aspectRatio: "aspect-[2/3]",
                    tags: [],
                    author: { name: "Broadcaster", avatar: "/logo.svg" },
                    likesCount: 0,
                    comments: [],
                    createdAt: new Date().toISOString()
                  };
                  setSelectedPin(dummyPin);
                  setPinHistory([dummyPin]);
                }
              }
              setInAppToast(null);
            }}
          >
            {inAppToast.imageUrl ? (
              <img
                src={inAppToast.imageUrl}
                alt="Notification thumbnail"
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-cover rounded-xl border border-zinc-850 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 bg-zinc-900 flex items-center justify-center rounded-xl border border-zinc-850 text-red-500 shrink-0">
                <Bell className="w-5 h-5" />
              </div>
            )}
            
            <div className="flex-1 min-w-0 pr-2">
              <h4 className="text-sm font-bold text-zinc-100 truncate">
                {inAppToast.title}
              </h4>
              <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                {inAppToast.message}
              </p>
              {inAppToast.postId && (
                <span className="inline-block text-[10px] font-bold text-red-500 font-mono mt-1.5 hover:underline">
                  TAP TO VIEW PIN →
                </span>
              )}
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                setInAppToast(null);
              }}
              className="p-1 hover:bg-zinc-900 rounded-full text-zinc-500 hover:text-zinc-300 transition-all border border-transparent outline-none cursor-pointer self-start"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 7. MODAL SLIDER: APP GLOBAL SETTINGS DRAWER */}
      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={handleCloseSettings}
        onLogout={handleLogoutUser}
        onDeleteAccount={handleDeleteAccountUser}
        navHistory={settingsNavHistory}
        setNavHistory={setSettingsNavHistory}
        onPushSection={handlePushSettingsSection}
        onPopSection={handlePopSettingsSection}
      />

      {/* Standalone URL Link Document Page Render Overlay */}
      <AnimatePresence>
        {(() => {
          const docSection = getDocSectionFromHash(urlHash);
          if (!docSection) return null;

          const getDocName = (section: string) => {
            switch (section) {
              case 'privacy_policy': return 'Privacy Policy';
              case 'terms': return 'Terms of Service';
              case 'about_version': return 'Version';
              case 'about_dev': return 'Developer';
              case 'about_web': return 'Website';
              case 'help_faq': return 'FAQ';
              case 'help_support': return 'Support';
              default: return 'Information';
            }
          };

          const getDocHeroTitle = (section: string) => {
            switch (section) {
              case 'privacy_policy': return 'Privacy Policy';
              case 'terms': return 'Terms of Service';
              case 'about_version': return 'Version';
              case 'about_dev': return 'Developer';
              case 'about_web': return 'Website';
              case 'help_faq': return 'Frequently Asked Questions';
              case 'help_support': return 'Contact Support';
              default: return 'Sumora Ecosystem';
            }
          };

          const getDocSub = (section: string) => {
            if (section === 'privacy_policy' || section === 'terms') {
              return 'Last Updated: June 2026';
            }
            if (section === 'help_faq' || section === 'help_support') {
              return 'Sumora Support Center';
            }
            return 'Sumora Ecosystem';
          };

          const renderDocContent = (section: string) => {
            switch (section) {
              case 'privacy_policy': return renderLightPrivacyPolicy();
              case 'terms': return renderLightTermsOfService();
              case 'about_version': return renderLightVersion();
              case 'about_dev': return renderLightDeveloper();
              case 'about_web': return renderLightWebsite();
              case 'help_faq': return renderLightFaq(expandedFaqIndex, setExpandedFaqIndex);
              case 'help_support': return renderLightSupport();
              default: return null;
            }
          };

          const handleCloseDoc = () => {
            window.location.hash = '';
          };

          return (
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
              className="fixed inset-0 bg-white text-zinc-900 z-[9999] flex flex-col overflow-hidden selection:bg-red-500/10 selection:text-red-900 font-sans"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 shrink-0 bg-white select-none">
                <div className="flex items-center gap-2">
                  <SumoraLogo className="w-7 h-7 text-red-650" />
                  <span className="text-[20px] font-extrabold text-zinc-950 tracking-tight leading-none">
                    {getDocName(docSection)}
                  </span>
                </div>
                
                <button 
                  onClick={handleCloseDoc}
                  className="p-2 rounded-full hover:bg-zinc-100 active:scale-95 transition-all text-zinc-805 hover:text-black cursor-pointer bg-transparent border-0 font-bold"
                >
                  <X className="w-6 h-6 text-zinc-800" strokeWidth={1.5} />
                </button>
              </div>

              {/* Decorative Table of Contents Bar */}
              <div className="border-b border-zinc-100 px-6 py-3.5 flex items-center justify-between text-zinc-950 bg-zinc-50/50 shrink-0 select-none">
                <span className="text-sm font-semibold tracking-tight text-zinc-700">Table of contents</span>
                <button className="w-6 h-6 flex items-center justify-center text-zinc-650 hover:text-black transition-colors rounded-full hover:bg-zinc-200/50">
                  <span className="text-xl font-light leading-none">+</span>
                </button>
              </div>

              {/* Scrollable Doc content */}
              <div className="flex-1 overflow-y-auto px-6 sm:px-12 py-10">
                <div className="max-w-3xl mx-auto w-full">
                  <div className="text-center my-8 sm:my-14 space-y-4">
                    <h1 className="text-[44px] sm:text-[56px] font-black text-zinc-950 tracking-tighter leading-none">
                      {getDocHeroTitle(docSection)}
                    </h1>
                    <p className="text-xs sm:text-sm font-semibold tracking-wider text-zinc-450 uppercase font-mono">
                      {getDocSub(docSection)}
                    </p>
                  </div>

                  {renderDocContent(docSection)}
                </div>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Login Bottom Sheet Overlay */}
      <AnimatePresence>
        {showLoginBottomSheet && (
          <>
            {/* Overlay backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLoginBottomSheet(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs z-[999] cursor-pointer"
            />

            {/* Bottom Sheet Modal */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="fixed bottom-0 left-0 right-0 sm:max-w-md sm:mx-auto bg-zinc-900 border-t border-zinc-800/80 rounded-t-[2.5rem] p-6 z-[1000] pb-10 shadow-3xl text-center font-sans"
            >
              {/* Top handle draggable bar */}
              <div className="w-12 h-1 bg-zinc-700/60 rounded-full mx-auto mb-6 cursor-pointer" onClick={() => setShowLoginBottomSheet(false)} />

              <div className="w-14 h-14 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500">
                <UserIcon className="w-6 h-6 stroke-[2.5px]" />
              </div>

              <h3 className="text-xl font-black text-white tracking-tight leading-none mb-2 select-none">
                Login First
              </h3>
              
              <p className="text-zinc-400 text-xs max-w-xs mx-auto mb-6 leading-relaxed select-none">
                {authSheetAction === 'like' 
                  ? 'Please login with your Google account to like and react to people’s creative inspirations.'
                  : 'Please login with your Google account to save Pins to your curated boards.'}
              </p>

              {loginError && (
                <div className="mb-4 text-red-400 text-[10px] font-mono whitespace-pre-wrap bg-zinc-950/80 border border-zinc-800 p-3 rounded-xl text-left max-h-40 overflow-y-auto leading-normal">
                  {loginError}
                </div>
              )}

              {/* Google log in option button */}
              <button
                onClick={async () => {
                  if (!isRealFirebase || !auth) {
                    setLoginError("Firebase parameters not fully configured.");
                    return;
                  }
                  try {
                    setLoginLoading(true);
                    setLoginError(null);

                    const isMobileApk = window.location.origin.includes('capacitor://') || 
                                        (window.location.origin.includes('localhost') && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

                    const apiUrl = (window.location.origin.includes('localhost') || isMobileApk) ? "https://api.sumora.vedoworld.in" : (import.meta.env.VITE_API_URL || "https://api.sumora.vedoworld.in");
                    const platformQuery = isMobileApk ? 'android' : 'web';
                    const authUrl = `${apiUrl.replace(/\/$/, '')}/api/auth/google/login?platform=${platformQuery}`;

                    if (isMobileApk) {
                      try {
                        console.log('[Native Google Sign-In] Redirecting to Web Portal OAuth page:', authUrl);
                        addTrace(`Calling Browser.open(${authUrl})...`);
                        
                        await Browser.open({ url: authUrl });
                        addTrace('Browser.open() completed');
                      } catch (err: any) {
                        console.error('[Native Google Sign-In] Browser open failed:', err);
                        addTrace(`Browser.open() failed: ${err?.message || String(err)}`);
                        setLoginError(`OAuth Redirect Error: ${err?.message || String(err)}`);
                        setLoginLoading(false);
                      }
                    } else {
                      window.location.href = authUrl;
                    }
                  } catch (err: any) {
                    console.error("Error signing in inside bottom sheet:", err);
                    setLoginError(err?.message || "Failed to sign in with Google.");
                    setLoginLoading(false);
                  }
                  // Do not put setLoginLoading(false) in a finally block here,
                  // because we want the spinner to persist while the external browser is open
                  // until either browserFinished or oauth-flow-finished fires.
                }}
                disabled={loginLoading}
                className="w-full flex items-center justify-center gap-3 py-3 px-5 rounded-2xl bg-white text-black hover:bg-zinc-100 font-bold text-sm tracking-tight transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 select-none shadow-md"
              >
                {/* Google Vector Icon */}
                <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v3.92h6.61c-.29 1.5-.1.14-.3 1.5-1.11 2.33-4.14 3.93-7.53 3.93a7.74 7.74 0 0 1-7.74-7.74 7.74 7.74 0 0 1 7.74-7.74c3.42 0 4.67 1.34 6.13 2.7l2.91-2.9C20.67 1.45 16.74 0 12.003 0a12 12 0 1 0 0 24c6.48 0 11.23-4.54 11.74-11.73z"
                  />
                </svg>
                <span>{loginLoading ? "Authorizing..." : "Login with Google"}</span>
              </button>

              <button
                onClick={() => setShowLoginBottomSheet(false)}
                className="text-zinc-500 hover:text-zinc-300 text-[11px] font-bold tracking-tight uppercase mt-5 block mx-auto cursor-pointer"
              >
                Dismiss
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Tracing Logs UI */}
      {tracingLogs.length > 0 && (
        <div className="fixed top-0 left-0 right-0 p-2 z-[9999] pointer-events-none">
          <div className="bg-black/80 backdrop-blur-md rounded-lg p-3 text-[10px] font-mono text-green-400 space-y-1 max-h-[50vh] overflow-y-auto border border-zinc-800 shadow-2xl pointer-events-auto">
            <div className="flex justify-between items-center mb-2 pb-2 border-b border-zinc-800">
              <span className="font-bold text-white">OAuth Trace</span>
              <button 
                onClick={() => setTracingLogs([])}
                className="text-zinc-400 hover:text-white px-2 py-1 rounded bg-zinc-800"
              >
                Clear
              </button>
            </div>
            {tracingLogs.map((log, i) => (
              <div key={i} className="break-all">{log}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
