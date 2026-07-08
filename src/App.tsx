import logoImg from './assets/logo.svg';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Home, Search as SearchIcon, User as UserIcon, Plus, Bell, MessageSquare, ArrowLeft, X, Sparkles, Filter, Code, LogOut, Settings, RefreshCw, WifiOff, Check, Download, Loader2, AlertTriangle } from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Pin, User } from './types';
import { INITIAL_PINS, CATEGORIES } from './data';
import Splash from './components/Splash';
import AuthScreen from './components/AuthScreen';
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
  renderLightSupport,
  renderCustomDbPage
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

const getDocSectionFromUrl = (pathname: string, hash: string) => {
  const cleanPath = pathname.replace(/^\//, '').replace(/\/$/, '').trim().toLowerCase();
  
  // Check pathname first
  if (cleanPath === 'privacy-policy' || cleanPath === 'privacy_policy' || cleanPath === 'privacy') return 'privacy_policy';
  if (cleanPath === 'terms-of-service' || cleanPath === 'terms_of_service' || cleanPath === 'terms' || cleanPath === 'conditions') return 'terms';
  if (cleanPath === 'faq' || cleanPath === 'help' || cleanPath === 'faq-page') return 'help_faq';
  if (cleanPath === 'support' || cleanPath === 'contact' || cleanPath === 'contact-support') return 'help_support';
  if (cleanPath === 'developer' || cleanPath === 'dev') return 'about_dev';
  if (cleanPath === 'website' || cleanPath === 'web') return 'about_web';
  if (cleanPath === 'version') return 'about_version';

  // Check hash as fallback
  const cleanHash = hash.replace(/^#\/?/, '').toLowerCase();
  if (cleanHash === 'privacy-policy' || cleanHash === 'privacy_policy' || cleanHash === 'privacy') return 'privacy_policy';
  if (cleanHash === 'terms-of-service' || cleanHash === 'terms_of_service' || cleanHash === 'terms' || cleanHash === 'conditions') return 'terms';
  if (cleanHash === 'faq' || cleanHash === 'help' || cleanHash === 'faq-page') return 'help_faq';
  if (cleanHash === 'support' || cleanHash === 'contact' || cleanHash === 'contact-support') return 'help_support';
  if (cleanHash === 'developer' || cleanHash === 'dev') return 'about_dev';
  if (cleanHash === 'website' || cleanHash === 'web') return 'about_web';
  if (cleanHash === 'version') return 'about_version';

  // Support custom db page slugs
  if (cleanPath && !cleanPath.includes('.') && cleanPath !== 'home' && cleanPath !== 'search' && cleanPath !== 'upload' && cleanPath !== 'profile' && cleanPath !== 'admin') {
    return 'db_page_' + cleanPath;
  }
  if (cleanHash && !cleanHash.includes('.')) {
    return 'db_page_' + cleanHash;
  }

  return null;
};

const getDocIdFromUrl = (pathname: string, hash: string): string | null => {
  const docSection = getDocSectionFromUrl(pathname, hash);
  if (!docSection) return null;

  const SECTION_TO_DOC_ID: Record<string, string> = {
    'privacy_policy': 'privacy-policy',
    'terms': 'terms-of-service',
    'about_version': 'version',
    'about_dev': 'developer',
    'about_web': 'website',
    'help_faq': 'faq',
    'help_support': 'contact-support'
  };

  let docId = SECTION_TO_DOC_ID[docSection];
  if (!docId && docSection && typeof docSection === 'string' && docSection.startsWith('db_page_')) {
    docId = docSection.replace('db_page_', '');
  }
  return docId || null;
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

  const [showDownloadBanner, setShowDownloadBanner] = useState(false);

  useEffect(() => {
    const isNativeApp = isMobileApk || Capacitor.isNativePlatform();
    if (typeof window !== 'undefined' && !isNativeApp) {
      const timer = setTimeout(() => {
        setShowDownloadBanner(true);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [isMobileApk]);

  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window !== 'undefined') {
      if (window.location.search.includes('token=')) {
        return false;
      }
      if (getDocSectionFromUrl(window.location.pathname, window.location.hash)) {
        return false;
      }
    }
    return true;
  });

  const [isInitiallyLoading, setIsInitiallyLoading] = useState(() => {
    if (typeof window !== 'undefined') {
      if (window.location.search.includes('token=')) {
        return false;
      }
      if (getDocSectionFromUrl(window.location.pathname, window.location.hash)) {
        return false;
      }
      // If we have cached feed, skip initial full-screen skeleton!
      const cached = localStorage.getItem('sumora_cached_feed');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return false;
          }
        } catch (e) {}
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
  const [autoOpenAdmin, setAutoOpenAdmin] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showSearchTabSuggestions, setShowSearchTabSuggestions] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsNavHistory, setSettingsNavHistory] = useState<any[]>(['main']);
  const settingsNavHistoryRef = useRef<any[]>(['main']);
  const isSettingsOpenRef = useRef(false);

  // Authentication states
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [isAuthLoaded, setIsAuthLoaded] = useState(false);

  // Modals management
  const [selectedPin, setSelectedPin] = useState<Pin | null>(null);
  
  // Custom Pins state (loaded from local state store)
  const [pins, setPins] = useState<Pin[]>(() => {
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem('sumora_cached_feed');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            console.log('[Feed Cache] Loaded initial 10 cached posts instantly from Local Cache.');
            return parsed;
          }
        } catch (e) {
          console.error(e);
        }
      }
    }
    return [];
  });
  const [savedPinIds, setSavedPinIds] = useState<string[]>([]);
  const [inAppToast, setInAppToast] = useState<{
    title: string;
    message: string;
    imageUrl?: string;
    postId?: string;
  } | null>(null);

  const [deleteStatus, setDeleteStatus] = useState<{
    state: 'idle' | 'deleting' | 'success' | 'error';
    message?: string;
  }>({ state: 'idle' });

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
  const [visiblePinsCount, setVisiblePinsCount] = useState(10);
  const [lastVisibleDoc, setLastVisibleDoc] = useState<any>(null);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [customCategories, setCustomCategories] = useState<string[]>([]);

  // URL Hash/Path Routing state for page redirect links (Privacy Policy, Terms of Service, FAQ, Support, etc.)
  const [urlHash, setUrlHash] = useState(window.location.hash);
  const [currentPath, setCurrentPath] = useState(window.location.pathname);
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(null);
  const [hashPageData, setHashPageData] = useState<{ title: string; content: string; version: string; published: boolean } | null>(() => {
    if (typeof window !== 'undefined') {
      const docId = getDocIdFromUrl(window.location.pathname, window.location.hash);
      if (docId) {
        const cached = localStorage.getItem(`cached_page_${docId}`);
        if (cached) {
          try {
            return JSON.parse(cached);
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  });
  const [hashPageLoading, setHashPageLoading] = useState(() => {
    if (typeof window !== 'undefined') {
      const docId = getDocIdFromUrl(window.location.pathname, window.location.hash);
      if (docId) {
        const cached = localStorage.getItem(`cached_page_${docId}`);
        return !cached;
      }
    }
    return false;
  });

  const [authSheetAction, setAuthSheetAction] = useState<'like' | 'save' | null>(null);
  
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

  // ==========================================
  // SMART PREDICTIVE FEED CACHE & USER SIGNAL TRACKING
  // ==========================================
  const detailOpenTimeRef = useRef<number>(0);
  const highestTriggeredIndexRef = useRef<number>(0);
  const isPrefetchingFeedRef = useRef<boolean>(false);
  const scrollTrackerRef = useRef<{ lastScrollTop: number; lastScrollTime: number; speedSamples: number[] }>({
    lastScrollTop: 0,
    lastScrollTime: Date.now(),
    speedSamples: []
  });

  const getLocalSignals = useCallback((): any => {
    try {
      const raw = localStorage.getItem('sumora_user_signals');
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error(e);
    }
    return {
      viewDurations: {},
      scrollSpeed: 0,
      savedPinIds: [],
      downloadedPinIds: [],
      sharedPinIds: [],
      openedPinIds: [],
      categoryClicks: {},
      tagClicks: {},
      searchQueries: [],
      recentActivities: []
    };
  }, []);

  const saveLocalSignals = useCallback((signals: any) => {
    try {
      localStorage.setItem('sumora_user_signals', JSON.stringify(signals));
    } catch (e) {
      console.error(e);
    }
  }, []);

  const trackUserSignal = useCallback((type: string, value: any) => {
    const sigs = getLocalSignals();
    if (type === 'viewDuration') {
      const { pinId, duration } = value;
      sigs.viewDurations[pinId] = (sigs.viewDurations[pinId] || 0) + duration;
    } else if (type === 'scrollSpeed') {
      sigs.scrollSpeed = Math.round(value);
    } else if (type === 'save') {
      if (!sigs.savedPinIds.includes(value)) sigs.savedPinIds.push(value);
    } else if (type === 'download') {
      if (!sigs.downloadedPinIds.includes(value)) sigs.downloadedPinIds.push(value);
    } else if (type === 'share') {
      if (!sigs.sharedPinIds.includes(value)) sigs.sharedPinIds.push(value);
    } else if (type === 'openDetail') {
      if (!sigs.openedPinIds.includes(value)) sigs.openedPinIds.push(value);
      sigs.recentActivities = [value, ...sigs.recentActivities.filter((x: string) => x !== value)].slice(0, 10);
    } else if (type === 'category') {
      sigs.categoryClicks[value] = (sigs.categoryClicks[value] || 0) + 1;
    } else if (type === 'tag') {
      sigs.tagClicks[value] = (sigs.tagClicks[value] || 0) + 1;
    } else if (type === 'search') {
      sigs.searchQueries = [value, ...sigs.searchQueries.filter((x: string) => x !== value)].slice(0, 5);
    }
    saveLocalSignals(sigs);
  }, [getLocalSignals, saveLocalSignals]);

  // Method to fetch next recommended posts in the background from our memory-cached server API
  const prefetchNextPosts = useCallback(async (currentPins: Pin[], limit: number = 4) => {
    if (isPrefetchingFeedRef.current) return;
    isPrefetchingFeedRef.current = true;
    console.log(`[Smart Feed Cache] Initiating background prefetch of next ${limit} posts...`);
    
    try {
      const signals = getLocalSignals();
      const excludeIds = currentPins.map(p => p.id);
      
      const response = await fetch('/api/user-interest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.uid || 'anonymous',
          signals,
          excludePinIds: excludeIds
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && Array.isArray(data.recommendedFeed)) {
          const freshPosts = data.recommendedFeed.filter((p: any) => !excludeIds.includes(p.id));
          const nextBatch = freshPosts.slice(0, limit);
          if (nextBatch.length > 0) {
            console.log(`[Smart Feed Cache] Prefetched ${nextBatch.length} fresh posts in the background.`);
            // Update pins state without flickering or resetting anything
            setPins(prev => {
              const uniquePrev = prev.filter(p => p && p.id);
              const nextBatchFiltered = nextBatch.filter((b: Pin) => !uniquePrev.some(p => p.id === b.id));
              return [...uniquePrev, ...nextBatchFiltered];
            });
            // Update visible counts
            setVisiblePinsCount(prev => prev + nextBatch.length);
          } else {
            console.log('[Smart Feed Cache] No new recommendations available, keeping current feed.');
          }
        }
      }
    } catch (err) {
      console.error('[Smart Feed Cache] Background prefetch failed:', err);
    } finally {
      isPrefetchingFeedRef.current = false;
    }
  }, [getLocalSignals, currentUser]);

  // App Backgrounding Handler to download and prepare a brand-new recommended feed of 10 posts
  const downloadAndCacheFeedForNextLaunch = useCallback(async () => {
    console.log('[Smart Feed Cache] Preparing recommended feed for next launch in the background...');
    try {
      const signals = getLocalSignals();
      const response = await fetch('/api/user-interest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.uid || 'anonymous',
          signals
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && Array.isArray(data.recommendedFeed) && data.recommendedFeed.length > 0) {
          const top10 = data.recommendedFeed.slice(0, 10);
          localStorage.setItem('sumora_cached_feed', JSON.stringify(top10));
          console.log('[Smart Feed Cache] Successfully saved 10 new predictive thumbnail posts to localStorage.');
        }
      }
    } catch (e) {
      console.error('[Smart Feed Cache] Background cache generation failed, older cache remains intact:', e);
    }
  }, [getLocalSignals, currentUser]);

  // Handle Capacitor & Visibility state changes to generate cache when app is backgrounded
  useEffect(() => {
    let appStateListener: any = null;

    const initLifecycleListeners = async () => {
      // 1. Web visibilitychange event fallback
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          console.log('[App Lifecycle] Visibility hidden detected. Writing cache...');
          downloadAndCacheFeedForNextLaunch();
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);

      // 2. Capacitor App State Change listener (for Android / iOS native apps)
      if (typeof window !== 'undefined' && (window as any).Capacitor) {
        try {
          const { App: CapApp } = await import('@capacitor/app');
          appStateListener = await CapApp.addListener('appStateChange', (state) => {
            if (!state.isActive) {
              console.log('[Capacitor App State] App minimized/backgrounded. Writing cache...');
              downloadAndCacheFeedForNextLaunch();
            }
          });
        } catch (e) {
          console.log('[Capacitor App Listener] Error or CapApp not present:', e);
        }
      }

      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        if (appStateListener) {
          appStateListener.remove();
        }
      };
    };

    const cleanupPromise = initLifecycleListeners();
    return () => {
      cleanupPromise.then(cleanup => {
        if (cleanup) cleanup();
      });
    };
  }, [downloadAndCacheFeedForNextLaunch]);

  // Tracks view duration when selectedPin changes
  useEffect(() => {
    const startTime = Date.now();
    const activePin = selectedPin;

    if (activePin) {
      trackUserSignal('openDetail', activePin.id);
      if (activePin.category) trackUserSignal('category', activePin.category);
      if (activePin.tags && Array.isArray(activePin.tags)) {
        activePin.tags.forEach(t => trackUserSignal('tag', t));
      }
    }

    return () => {
      if (activePin) {
        const duration = Date.now() - startTime;
        if (duration > 500) {
          console.log(`[User Interest Tracking] Tracked view duration for pin ${activePin.id}: ${duration}ms`);
          trackUserSignal('viewDuration', { pinId: activePin.id, duration });
        }
      }
    };
  }, [selectedPin, trackUserSignal]);

  // Tracks search query submissions (debounced)
  useEffect(() => {
    if (!searchQuery) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    const timer = setTimeout(() => {
      console.log(`[User Interest Tracking] Tracked search query signal: "${trimmed}"`);
      trackUserSignal('search', trimmed);
    }, 1500);

    return () => clearTimeout(timer);
  }, [searchQuery, trackUserSignal]);

  // Tracks category clicks
  useEffect(() => {
    if (selectedCategory && selectedCategory !== 'All') {
      console.log(`[User Interest Tracking] Tracked category preference signal: "${selectedCategory}"`);
      trackUserSignal('category', selectedCategory);
    }
  }, [selectedCategory, trackUserSignal]);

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
      // Dampened elastical factor (scaled down and tighter)
      const distance = Math.min(60, diffY * 0.25);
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

    if (pullY >= 35) {
      setPullY(35); // Lock to active refresh state height (more compact)
      setIsManualRefreshing(true);
      try {
        await handleLoadInitialPins(true);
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

  useEffect(() => {
    const handleUrlChange = () => {
      setUrlHash(window.location.hash);
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('popstate', handleUrlChange);
    return () => {
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('popstate', handleUrlChange);
    };
  }, []);

  useEffect(() => {
    const docSection = getDocSectionFromUrl(currentPath, urlHash);
    if (!docSection) {
      setHashPageData(null);
      return;
    }

    const SECTION_TO_DOC_ID: Record<string, string> = {
      'privacy_policy': 'privacy-policy',
      'terms': 'terms-of-service',
      'about_version': 'version',
      'about_dev': 'developer',
      'about_web': 'website',
      'help_faq': 'faq',
      'help_support': 'contact-support'
    };

    let docId = SECTION_TO_DOC_ID[docSection];
    if (!docId && docSection && typeof docSection === 'string' && docSection.startsWith('db_page_')) {
      docId = docSection.replace('db_page_', '');
    }

    if (!docId) {
      setHashPageData(null);
      return;
    }

    let active = true;
    const fetchPage = async () => {
      const cached = localStorage.getItem(`cached_page_${docId}`);
      if (!cached) {
        setHashPageLoading(true);
      }
      try {
        const response = await fetch(getApiUrl(`/api/pages/${docId}`));
        if (response.ok && active) {
          const data = await response.json();
          const freshData = {
            title: data.title || '',
            content: data.content || '',
            version: data.version || '',
            published: data.published ?? true
          };
          setHashPageData(freshData);
          localStorage.setItem(`cached_page_${docId}`, JSON.stringify(freshData));
        } else {
          if (active) setHashPageData(null);
        }
      } catch (err) {
        console.warn("Could not load page from API inside App:", err);
        if (active) setHashPageData(null);
      } finally {
        if (active) setHashPageLoading(false);
      }
    };

    fetchPage();
    return () => {
      active = false;
    };
  }, [currentPath, urlHash]);

  // Background prefetch for all database pages to enable instant cached viewing on new tabs / pages
  useEffect(() => {
    const prefetchPages = async () => {
      try {
        const response = await fetch(getApiUrl('/api/pages'));
        if (response.ok) {
          const list = await response.json();
          list.forEach((page: any) => {
            const pageInfo = {
              title: page.title || '',
              content: page.content || '',
              version: page.version || '',
              published: page.published ?? true
            };
            localStorage.setItem(`cached_page_${page.id}`, JSON.stringify(pageInfo));
          });
          console.log("[Prefetch] Successfully preloaded and cached all database pages in localStorage from backend cache.");
        }
      } catch (err) {
        console.warn("[Prefetch] Failed to prefetch database pages from backend:", err);
      }
    };

    // Run prefetch after 1.5 seconds to avoid blocking main content loading
    const timer = setTimeout(prefetchPages, 1500);
    return () => clearTimeout(timer);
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
      
      // 1. Calculate and track Scroll Speed
      const now = Date.now();
      const deltaY = Math.abs(scrollTop - scrollTrackerRef.current.lastScrollTop);
      const deltaT = now - scrollTrackerRef.current.lastScrollTime;
      if (deltaT > 50) {
        const currentSpeed = (deltaY / deltaT) * 1000;
        scrollTrackerRef.current.speedSamples.push(currentSpeed);
        if (scrollTrackerRef.current.speedSamples.length >= 15) {
          const avgSpeed = scrollTrackerRef.current.speedSamples.reduce((a, b) => a + b, 0) / 15;
          trackUserSignal('scrollSpeed', avgSpeed);
          scrollTrackerRef.current.speedSamples = [];
        }
        scrollTrackerRef.current.lastScrollTop = scrollTop;
        scrollTrackerRef.current.lastScrollTime = now;
      }

      // 2. Progressive background prefetching of the next 4 recommended posts
      // Trigger when the user is scrolled past 60% of the currently rendered feed height (photo 6 or 7 out of 10)
      if (documentHeight > windowHeight && (scrollTop + windowHeight) >= (documentHeight * 0.6)) {
        if (highestTriggeredIndexRef.current < visiblePinsCount) {
          highestTriggeredIndexRef.current = visiblePinsCount;
          prefetchNextPosts(pins, 4);
        }
      }

      // 3. Fallback standard Infinite scroll pagination (when near the absolute bottom)
      if (documentHeight - windowHeight - scrollTop < 300) {
        setVisiblePinsCount(prev => prev + 20);
        handleLoadMorePins();
      }
    };
    
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activeTab, lastVisibleDoc, isLoadingMore, hasMore, visiblePinsCount, pins, prefetchNextPosts, trackUserSignal]);

  // Load initial currentUser from localStorage (for mobile app persistence across app shutdowns)
  useEffect(() => {
    if (!isRealFirebase) {
      localStorage.removeItem('sumora_user');
      setCurrentUser(null);
      setIsAuthLoaded(true);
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

          const isAtBaseline = activeTabRef.current === 'home' &&
                               !selectedPinRef.current &&
                               !showAddModalRef.current &&
                               !isSettingsOpenRef.current;

          if (isAtBaseline) {
            // Root home feed: minimize/exit the app from phone cleanly immediately without prompt
            NativeApp.exitApp();
          } else {
            // Trigger browser back stack programmatic navigation.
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
  const [pinHistory, setPinHistory] = useState<{ pin: Pin; scrollTop: number }[]>([]);
  const [showExitPrompt, setShowExitPrompt] = useState(false);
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

  // Intercept phone / browser back gestures for deep navigation
  useEffect(() => {
    // Inject custom home indicator token so popstate detects the home page back-press safely
    if (!window.history.state || !window.history.state.isRoot) {
      window.history.pushState({ isRoot: true }, '');
    }

    const handleBackIntercept = (e: PopStateEvent) => {
      const state = e.state;

      // 2. If browser popped back, let's check what state we landed on
      if (state) {
        if (state.isRoot) {
          // Return back to baseline home feed and close all overlays
          setActiveTab('home');
          setSelectedPin(null);
          setPinHistory([]);
          setShowAddModal(false);
          setIsSettingsOpen(false);
          setSettingsNavHistory(['main']);
          window.history.replaceState({ isRoot: true }, '', window.location.pathname);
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
        // state is null (popped past initialized stack), baseline reset cleanly without hijacking back button
        setActiveTab('home');
        setSelectedPin(null);
        setPinHistory([]);
        setShowAddModal(false);
        setIsSettingsOpen(false);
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
  const handleLoadInitialPins = async (isManualRefresh: boolean = false) => {
    let currentDeletedIds = [...deletedPinIds];

    if (isRealFirebase && db) {
      try {
        setIsLoadingMore(true);
        const signals = getLocalSignals();
        const response = await fetch('/api/user-interest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser?.uid || 'anonymous',
            signals,
            refresh: isManualRefresh
          })
        });

        if (response.ok) {
          const data = await response.json().catch(() => ({}));
          if (data.success && Array.isArray(data.recommendedFeed) && data.recommendedFeed.length > 0) {
            console.log('[Smart Feed] Successfully loaded smart personalized feed', isManualRefresh ? '(Manual Refresh)' : '');
            
            // Filter out any deleted pin IDs
            const filtered = data.recommendedFeed.filter((p: any) => !currentDeletedIds.includes(p.id));
            const mapped = filtered.map((p: any) => ({
              ...p,
              thumbnailUrl: p.thumbnailUrl || getCloudinaryThumbnailUrl(p.imageUrl)
            }));

            setPins(mapped);
            // Reset progressive loading limits to initial 10
            setVisiblePinsCount(Math.min(10, mapped.length));
            
            // Save this to local cache so next cold start has it!
            localStorage.setItem('sumora_cached_feed', JSON.stringify(mapped.slice(0, 10)));
            
            await preloadPinImages(mapped.slice(0, 10));
            setIsInitiallyLoading(false);
            setIsLoadingMore(false);
            return;
          }
        }
      } catch (apiErr) {
        console.warn('[Smart Feed] Backend recommended feed fetch failed, falling back to Firestore query:', apiErr);
      }
    }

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
    let unsubscribeUploads: (() => void) | undefined;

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
        
        // Write the collection back to the users collection as requested
        try {
          const userRef = doc(db, 'users', currentUser.uid);
          updateDoc(userRef, { savedCollection: savesList }).catch(() => {});
        } catch (e) {
          // ignore
        }
      }, (error) => {
        console.error("Error subscribing to user saved posts:", error);
      });
      
      // Subscribe to user's uploaded pins to write them to the users collection
      const qUploads = query(collection(db, 'upload_queue'), where('uid', '==', currentUser.uid));
      unsubscribeUploads = onSnapshot(qUploads, (snapshot) => {
        const uploadsList = snapshot.docs.map(docSnap => docSnap.id);
        try {
          const userRef = doc(db, 'users', currentUser.uid);
          updateDoc(userRef, { myUploadsCollection: uploadsList }).catch(() => {});
        } catch (e) {
          // ignore
        }
      }, (error) => {});
      
    } else {
      // Reset if logged out
      setUserLikes({});
    }

    return () => {
      if (unsubscribeLikes) unsubscribeLikes();
      if (unsubscribeSaves) unsubscribeSaves();
      if (unsubscribeUploads) unsubscribeUploads();
    };
  }, [currentUser, isRealFirebase, db]);

  // 3. Real Firebase Authentication listener with Admin Access role check & automatic user validation checking
  useEffect(() => {
    let unsubscribeAdmin: (() => void) | null = null;

    if (isRealFirebase && auth) {
      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        setIsAuthLoaded(true);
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
              
              let requiresUsernameSetup = false;

              if (!userSnap.exists()) {
                console.warn("[Auth] User document not found in Firestore. Recreating it to restore user collection data...");
                // Recreate the missing user document
                const defaultUsername = firebaseUser.displayName ? firebaseUser.displayName.toLowerCase().replace(/[^a-z0-9_.]/g, '') + Math.floor(Math.random() * 1000) : "user_" + Math.floor(Math.random() * 100000);
                
                const newUserDoc = {
                  uid: firebaseUser.uid,
                  username: defaultUsername,
                  email: firebaseUser.email,
                  emailVerified: firebaseUser.emailVerified || true,
                  displayName: firebaseUser.displayName || defaultUsername,
                  photoURL: firebaseUser.photoURL || "",
                  bio: "",
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                  lastLoginAt: serverTimestamp(),
                  accountStatus: "active",
                  hasSetCustomUsername: true,
                  fcmToken: cachedToken || null,
                  fcmTokenUpdatedAt: cachedToken ? serverTimestamp() : null,
                  loginProvider: "restored"
                };
                
                await setDoc(userRef, newUserDoc);
                console.log("[Auth] Restored user document in users collection.");
                
                // Set username mapping just in case
                const usernameRef = doc(db, 'usernames', defaultUsername);
                await setDoc(usernameRef, { uid: firebaseUser.uid }, { merge: true });
                
                if (cachedToken) {
                  await syncFcmTokenWithUser(firebaseUser.uid);
                }
              } else {
                console.log("[Auth] Firestore user verified - doc already exists in users/{uid} collection for:", firebaseUser.uid);
                
                const userData = userSnap.data();
                if (!userData.username || userData.hasSetCustomUsername === false) {
                  requiresUsernameSetup = true;
                }
                
                if (cachedToken) {
                  await syncFcmTokenWithUser(firebaseUser.uid);
                  console.log("User FCM Token synced into existing users/{uid} document and fcm_tokens/{token} directly during login/startup.");
                }
              }

              if (requiresUsernameSetup) {
                console.log("Username setup required but modal removed");
              }
            } catch (err: any) {
              console.log('Firestore administrative collection check bypassed silently for uid:', firebaseUser.uid, err?.message);
            }
          }

          let isAdmin = false;
          let isSuperAdmin = false;

          // Verify Admin Access via secure backend API
          try {
             const token = await firebaseUser.getIdToken();
             const res = await fetch(`${getApiUrl('/api/auth/verify-admin')}`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
             });
             if (res.ok) {
                const data = await res.json();
                isAdmin = data.isAdmin;
                isSuperAdmin = data.isSuperAdmin;
             } else {
                const errorData = await res.json().catch(() => ({}));
                console.warn(`[Admin Verification] Server returned ${res.status}:`, errorData);
             }
          } catch (err: any) {
             console.error("[Admin Verification] Error occurred. Stack trace:\n", err.stack || err);
          }

          const userObj: User = {
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName,
            email: firebaseUser.email,
            photoURL: firebaseUser.photoURL,
            isAdmin,
            isSuperAdmin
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
          // Keep persistent custom session if on mobile APK or if there is a valid user restored from localStorage on web.
          // This prevents premature logout / redirection to auth screen on refresh due to Firebase Auth delay.
          const savedUser = localStorage.getItem('sumora_user');
          if (!isMobileApk && !savedUser) {
            console.log("onAuthStateChanged triggered null user on web - clearing session.");
            setCurrentUser(null);
            setPermissionError(null);
            if (activeTabRef.current === 'upload') {
              setActiveTab('home');
            }
          } else {
            console.log("onAuthStateChanged triggered null - preserving synced session.");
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
      return;
    }

    if (!savedPinIds.includes(pinId)) {
      trackUserSignal('save', pinId);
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
        const token = await auth.currentUser?.getIdToken();
        const res = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/admin/create-pin`, {
           method: 'POST',
           headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
           body: JSON.stringify({ newPin })
        });
        if (!res.ok) throw new Error("API failed");
        const data = await res.json();
        
        console.log("Post Created - doc added to posts with ID:", data.id);
        const addedCard: Pin = {
          id: data.id,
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

        if (submitResult.docId) {
          savedId = submitResult.docId;
        } else if (submitResult.id) {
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
      let isSuperAdminValue = user.isSuperAdmin || false;
      try {
        // Sync user document
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
          console.error("User doc not found in handleLoginUser for:", user.uid);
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

      } catch (err: any) {
        console.error('Firestore user login configuration check failed:', err?.message);
      }
      setCurrentUser({ ...user, isAdmin: isAdminValue, isSuperAdmin: isSuperAdminValue });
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
        const idToken = await auth.currentUser.getIdToken(true);
        const response = await fetch('/api/user/delete-account-completely', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${idToken}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData?.error || 'Failed to delete account completely on the backend.');
        }

        console.log('[Delete Account] Backend data successfully purged.');
        await auth.signOut();
      }
    } catch (err: any) {
      console.error('[Delete Account] Failed to delete account completely:', err);
      let friendlyMessage = err?.message || "Failed to delete account from backend. Please try again.";
      if (String(err).includes('requires-recent-login') || err?.code === 'auth/requires-recent-login') {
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
    
    // Also clear all client-side local storages
    localStorage.removeItem('sumora_cached_feed');
    localStorage.removeItem('sumora_user_signals');
    localStorage.removeItem('sumora_deleted_pin_ids');
    localStorage.removeItem('sumora_custom_created_pins');
  };

  const handleDeletePin = async (pinId: string, isQueueItem?: boolean) => {
    // Show deleting loader
    setDeleteStatus({ state: 'deleting' });

    // Check if this is an upload queue item
    const isUploadQueue = isQueueItem ||
                          pins.find(p => p.id === pinId)?.isUploadQueueItem || 
                          (selectedPin?.id === pinId && (selectedPin?.isUploadQueueItem || selectedPin?.moderationStatus === 'pending' || selectedPin?.moderationStatus === 'rejected'));

    // Save current states for a potential rollback
    const originalPins = [...pins];
    const originalDeletedPinIds = [...deletedPinIds];

    try {
      if (isUploadQueue) {
        if (isRealFirebase && db) {
          await deleteDoc(doc(db, 'upload_queue', pinId));
          console.log(`Successfully deleted pending upload ${pinId} from upload_queue`);
        } else {
          const localItems = JSON.parse(localStorage.getItem('sumora_mock_upload_queue') || '[]');
          const updatedQueue = localItems.filter((item: any) => item.id !== pinId);
          localStorage.setItem('sumora_mock_upload_queue', JSON.stringify(updatedQueue));
        }
      } else {
        if (isRealFirebase && db) {
          if (currentUser?.isAdmin) {
            // Delete from 'posts' collection directly as admin
            const docRef = doc(db, 'posts', pinId);
            await deleteDoc(docRef);
            console.log(`Successfully deleted post ${pinId} from Firestore 'posts' collection as Admin`);
            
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
          } else {
            // Regular user deleting their own post
            const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
            const response = await fetch(getApiUrl('/api/user/delete-own-post'), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${idToken}`
              },
              body: JSON.stringify({ postId: pinId })
            });
            if (!response.ok) {
              const errData = await response.json().catch(() => ({}));
              throw new Error(errData.error || 'Failed to delete your post.');
            }
            console.log(`Successfully deleted own post ${pinId} via secure API`);
          }
        }
      }

      // Filter out of active local list (for both queue items and posts)
      const updated = pins.filter(p => p.id !== pinId);
      setPins(updated);

      // Track in deleted list persistently so it never returns (critical for preloaded INITIAL_PINS)
      setDeletedPinIds(prev => {
        const next = [...new Set([...prev, pinId])];
        localStorage.setItem('sumora_deleted_pin_ids', JSON.stringify(next));
        return next;
      });

      const customCreated = updated.filter(p => p && p.id && typeof p.id === 'string' && p.id.startsWith('custom-pin-'));
      localStorage.setItem('sumora_custom_created_pins', JSON.stringify(customCreated));

      // 1. Success feedback
      setDeleteStatus({ state: 'success' });

      // 2. Automatically close pin detail modal if it was open
      if (selectedPin?.id === pinId) {
        handleClosePinDetail();
      }

      // 3. Automatically dismiss popup after 1 second
      setTimeout(() => {
        setDeleteStatus({ state: 'idle' });
      }, 1000);

    } catch (err: any) {
      console.error("Firestore delete failed. Reverting local changes. Error:", err);
      
      // Rollback local states
      setPins(originalPins);
      setDeletedPinIds(originalDeletedPinIds);
      localStorage.setItem('sumora_deleted_pin_ids', JSON.stringify(originalDeletedPinIds));
      const originalCustomCreated = originalPins.filter(p => p && p.id && typeof p.id === 'string' && p.id.startsWith('custom-pin-'));
      localStorage.setItem('sumora_custom_created_pins', JSON.stringify(originalCustomCreated));
      
      setDeleteStatus({ state: 'error', message: err?.message || "Permission denied or database error." });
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

  const handleSplashComplete = async () => {
    setShowSplash(false);
  };

  const docSection = getDocSectionFromUrl(currentPath, urlHash);
  if (docSection) {
    const getDocName = (section: string) => {
      switch (section) {
        case 'privacy_policy': return 'Privacy Policy';
        case 'terms': return 'Terms of Service';
        case 'about_version': return 'Version';
        case 'about_dev': return 'Developer';
        case 'about_web': return 'Website';
        case 'help_faq': return 'FAQ';
        case 'help_support': return 'Support';
        default: {
          if (section.startsWith('db_page_')) {
            return 'Document';
          }
          return 'Information';
        }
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
        default: {
          if (section.startsWith('db_page_')) {
            return 'Document';
          }
          return 'Sumora Ecosystem';
        }
      }
    };

    const getDocSub = (section: string) => {
      switch (section) {
        case 'privacy_policy': return 'Latest Revision: September 2025';
        case 'terms': return 'Effective Date: September 2025';
        case 'about_version': return 'V1.0.0 Stable';
        case 'about_dev': return 'Vedoworld Inc.';
        case 'about_web': return 'sumora.vedoworld.in';
        case 'help_faq': return 'Questions & Answers';
        case 'help_support': return '24/7 Assistance Desk';
        default: return 'Official Documentation';
      }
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
      let changed = false;
      if (window.location.pathname !== '/') {
        window.history.pushState(null, '', '/');
        changed = true;
      }
      if (window.location.hash) {
        window.location.hash = '';
        changed = true;
      }
      if (changed) {
        window.dispatchEvent(new PopStateEvent('popstate'));
      } else {
        setCurrentPath('/');
        setUrlHash('');
      }
    };

    return (
      <div
        className="fixed inset-0 bg-white text-zinc-900 z-[9999] flex flex-col overflow-hidden selection:bg-purple-500/10 selection:text-purple-900 font-sans"
        style={{ animation: 'none', transition: 'none' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 shrink-0 bg-white select-none">
          <div className="flex items-center gap-2">
            <SumoraLogo className="w-8 h-8 text-purple-600" />
            <span className="text-[20px] font-extrabold text-zinc-950 tracking-tight leading-none">
              {hashPageData && hashPageData.published ? hashPageData.title : getDocName(docSection)}
            </span>
          </div>
          
          <button 
            onClick={handleCloseDoc}
            className="p-2 rounded-full hover:bg-zinc-100 active:scale-95 text-zinc-805 hover:text-black cursor-pointer bg-transparent border-0 font-bold"
            style={{ transition: 'none' }}
          >
            <X className="w-6 h-6 text-zinc-800" strokeWidth={1.5} />
          </button>
        </div>

        {/* Decorative Table of Contents Bar */}
        <div className="border-b border-zinc-100 px-6 py-3.5 flex items-center justify-between text-zinc-950 bg-zinc-50/50 shrink-0 select-none">
          <span className="text-sm font-semibold tracking-tight text-zinc-700">Table of contents</span>
          <button className="w-6 h-6 flex items-center justify-center text-zinc-650 hover:text-black rounded-full hover:bg-zinc-200/50" style={{ transition: 'none' }}>
            <span className="text-xl font-light leading-none">+</span>
          </button>
        </div>

        {/* Scrollable Doc content */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-12 py-10">
          <div className="max-w-3xl mx-auto w-full">
            <div className="text-center my-8 sm:my-14 space-y-4">
              <h1 className="text-[44px] sm:text-[56px] font-black text-zinc-950 tracking-tighter leading-none" style={{ animation: 'none', transition: 'none' }}>
                {hashPageData && hashPageData.published ? hashPageData.title : getDocHeroTitle(docSection)}
              </h1>
              <p className="text-xs sm:text-sm font-semibold tracking-wider text-zinc-450 uppercase font-mono">
                {hashPageData && hashPageData.published && hashPageData.version ? `Document Version: ${hashPageData.version}` : getDocSub(docSection)}
              </p>
            </div>

            {hashPageLoading ? (
              <div className="flex flex-col items-center justify-center py-20 space-y-3">
                <div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-800 rounded-full animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
                <span className="text-xs font-mono text-zinc-400">Loading live page...</span>
              </div>
            ) : hashPageData && hashPageData.published ? (
              renderCustomDbPage(hashPageData.title, hashPageData.content, hashPageData.version)
            ) : (
              <div className="text-center py-16 px-4 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-center mx-auto text-zinc-400">
                  <Code className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-zinc-900">No content published</h3>
                  <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                    This page content has not been set in the database yet. Authenticated administrators can configure this page dynamically in the Admin Panel.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (showSplash || !isAuthLoaded) {
    return <Splash onComplete={handleSplashComplete} />;
  }

  if (!currentUser) {
    return <AuthScreen onLoginSuccess={(data) => {
      if (data?.isAdmin) {
        setAutoOpenAdmin(true);
        setActiveTab('profile');
      } else {
        setActiveTab('home');
      }
    }} />;
  }

  if (isInitiallyLoading) {
    return <SkeletonFeed />;
  }

  return (
    <div 
      className="min-h-screen bg-zinc-950 text-white font-sans selection:bg-purple-600 selection:text-white flex flex-col justify-between overflow-x-hidden"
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
            <SumoraLogo className="w-9 h-9 drop-shadow-lg transition-transform duration-300 group-hover:scale-105" />
            <span className="text-xl font-black font-sans tracking-tight text-white select-none transition-colors duration-200 group-hover:text-purple-500">
              Sumora
            </span>
          </div>

          {/* Desktop Direct Search query box with dynamic autocomplete suggestions */}
          <div className="hidden md:flex flex-1 max-w-lg items-center bg-zinc-900 border border-zinc-800 rounded-full px-4.5 py-2 group focus-within:border-purple-600 focus-within:ring-1 focus-within:ring-purple-600 transition-all relative">
            <SearchIcon className="w-4 h-4 text-zinc-550 mr-2.5 group-focus-within:text-purple-500" />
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
                className="w-9.5 h-9.5 rounded-full bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 flex items-center justify-center text-zinc-100 hover:text-purple-500 hover:scale-105 active:scale-95 transition-all cursor-pointer"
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
              className="space-y-6 relative min-h-[500px]"
            >
              {/* PULL TO REFRESH INTERACTIVE PROGRESS ENGINE (Sleek Purple 3-Dots Overlay) */}
              <AnimatePresence>
                {(pullY > 0 || isManualRefreshing) && (
                  <motion.div 
                    initial={{ y: -30, opacity: 0, scale: 0.8 }}
                    animate={{ 
                      y: pullY > 0 ? Math.min(25, pullY) : 12, 
                      opacity: pullY > 0 ? Math.min(1, pullY / 25) : 1,
                      scale: 1
                    }}
                    exit={{ y: -30, opacity: 0, scale: 0.8 }}
                    transition={{ type: 'spring', stiffness: 350, damping: 25 }}
                    className="absolute left-1/2 -translate-x-1/2 top-0 z-50 cursor-pointer pointer-events-auto"
                    onClick={async () => {
                      if (isManualRefreshing) return;
                      setIsManualRefreshing(true);
                      setPullY(35);
                      try {
                        await handleLoadInitialPins(true);
                      } catch (e) {
                        console.error(e);
                      } finally {
                        setTimeout(() => {
                          setIsManualRefreshing(false);
                          setPullY(0);
                        }, 800);
                      }
                    }}
                  >
                    <div className="flex items-center gap-1 px-3 py-2 bg-zinc-950/90 border border-purple-500/35 backdrop-blur-md rounded-full shadow-[0_0_12px_rgba(147,51,234,0.25)] select-none">
                      {/* 3 Purple Dots with staggered bouncing animation */}
                      <motion.span 
                        animate={isManualRefreshing ? { y: [0, -4, 0] } : { y: 0 }}
                        transition={{ repeat: Infinity, duration: 0.6, ease: "easeInOut", delay: 0 }}
                        className="w-1.5 h-1.5 rounded-full bg-purple-500"
                      />
                      <motion.span 
                        animate={isManualRefreshing ? { y: [0, -4, 0] } : { y: 0 }}
                        transition={{ repeat: Infinity, duration: 0.6, ease: "easeInOut", delay: 0.15 }}
                        className="w-1.5 h-1.5 rounded-full bg-purple-500"
                      />
                      <motion.span 
                        animate={isManualRefreshing ? { y: [0, -4, 0] } : { y: 0 }}
                        transition={{ repeat: Infinity, duration: 0.6, ease: "easeInOut", delay: 0.3 }}
                        className="w-1.5 h-1.5 rounded-full bg-purple-500"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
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
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-ping"></span>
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
                autoOpenAdmin={autoOpenAdmin}
                setAutoOpenAdmin={setAutoOpenAdmin}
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

            {/* Moving purple progress line during upload at the absolute bottom */}
            {uploadStatus.status === 'uploading' && (
              <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-zinc-900 overflow-hidden">
                <motion.div 
                  className="h-full bg-purple-600 rounded-full"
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
          title="Search"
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
            onDownload={(pinId) => trackUserSignal('download', pinId)}
            onShare={(pinId) => trackUserSignal('share', pinId)}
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
                    imageUrl: inAppToast.imageUrl || logoImg,
                    thumbnailUrl: inAppToast.imageUrl || logoImg,
                    category: "General",
                    aspectRatio: "aspect-[2/3]",
                    tags: [],
                    author: { name: "Broadcaster", avatar: logoImg },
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
                src={inAppToast.imageUrl || undefined}
                alt="Notification thumbnail"
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-cover rounded-xl border border-zinc-850 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 bg-zinc-900 flex items-center justify-center rounded-xl border border-zinc-850 text-purple-500 shrink-0">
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
                <span className="inline-block text-[10px] font-bold text-purple-500 font-mono mt-1.5 hover:underline">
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
          const docSection = getDocSectionFromUrl(currentPath, urlHash);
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
              default: {
                if (section.startsWith('db_page_')) {
                  return 'Document';
                }
                return 'Information';
              }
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
              default: {
                if (section.startsWith('db_page_')) {
                  return 'Document';
                }
                return 'Sumora Ecosystem';
              }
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
            let changed = false;
            if (window.location.pathname !== '/') {
              window.history.pushState(null, '', '/');
              changed = true;
            }
            if (window.location.hash) {
              window.location.hash = '';
              changed = true;
            }
            if (changed) {
              window.dispatchEvent(new PopStateEvent('popstate'));
            } else {
              // Direct state clear if no URL change was made but state was mismatching
              setCurrentPath('/');
              setUrlHash('');
            }
          };

          return (
            <div
              className="fixed inset-0 bg-white text-zinc-900 z-[9999] flex flex-col overflow-hidden selection:bg-purple-500/10 selection:text-purple-900 font-sans"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 shrink-0 bg-white select-none">
                <div className="flex items-center gap-2">
                  <SumoraLogo className="w-8 h-8 text-purple-600" />
                  <span className="text-[20px] font-extrabold text-zinc-950 tracking-tight leading-none">
                    {hashPageData && hashPageData.published ? hashPageData.title : getDocName(docSection)}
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
                      {hashPageData && hashPageData.published ? hashPageData.title : getDocHeroTitle(docSection)}
                    </h1>
                    <p className="text-xs sm:text-sm font-semibold tracking-wider text-zinc-450 uppercase font-mono">
                      {hashPageData && hashPageData.published && hashPageData.version ? `Document Version: ${hashPageData.version}` : getDocSub(docSection)}
                    </p>
                  </div>

                  {hashPageLoading ? (
                    <div className="flex flex-col items-center justify-center py-20 space-y-3">
                      <div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-800 rounded-full animate-spin" />
                      <span className="text-xs font-mono text-zinc-400">Loading live page...</span>
                    </div>
                  ) : hashPageData && hashPageData.published ? (
                    renderCustomDbPage(hashPageData.title, hashPageData.content, hashPageData.version)
                  ) : (
                    <div className="text-center py-16 px-4 space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-center mx-auto text-zinc-400">
                        <Code className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-zinc-900">No content published</h3>
                        <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                          This page content has not been set in the database yet. Authenticated administrators can configure this page dynamically in the Admin Panel.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* WEB DOWNLOAD APP BANNER POP-UP */}
      <AnimatePresence>
        {showDownloadBanner && (
          <motion.div
            initial={{ opacity: 0, y: 150 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 150 }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="fixed bottom-0 left-0 right-0 md:bottom-6 md:left-1/2 md:-translate-x-1/2 md:max-w-md bg-white border-t md:border border-zinc-200/80 shadow-[0_-10px_40px_rgba(0,0,0,0.12)] md:rounded-3xl p-5 z-[50] select-none text-zinc-900"
          >
            {/* Close Button X (top right) */}
            <button
              onClick={() => {
                setShowDownloadBanner(false);
              }}
              className="absolute top-4 right-4 p-2 hover:bg-zinc-100/80 rounded-full text-zinc-400 hover:text-zinc-700 transition-all cursor-pointer border border-transparent"
              title="Dismiss"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Content Area */}
            <div className="flex items-start gap-4 pr-8">
              {/* App Icon (Squircle shape, premium style) */}
              <div className="w-14 h-14 bg-purple-50 border border-purple-100 flex items-center justify-center rounded-2xl shrink-0 shadow-sm">
                <SumoraLogo className="w-9 h-9 text-purple-600" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-extrabold text-zinc-900 tracking-tight">
                  Sumora Android App
                </h4>
                <p className="text-xs text-zinc-500 font-semibold leading-relaxed">
                  Better experience ke liye Sumora App download karein
                </p>
              </div>
            </div>

            {/* Download Button (placed below) */}
            <div className="mt-5">
              <a
                href="https://github.com/sortscomedy216-ui/Sumora-app/releases/download/v1.0.0/Sumora-v1.1.0-release.apk"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-center gap-2 py-3.5 bg-purple-600 hover:bg-purple-700 active:scale-[0.98] text-white text-sm font-bold rounded-2xl shadow-[0_4px_18px_rgba(124,58,237,0.3)] transition-all cursor-pointer text-center"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                Download App
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DELETE STATUS MODAL OVERLAY */}
      <AnimatePresence>
        {deleteStatus.state !== 'idle' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-[9999]"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 max-w-sm w-11/12 shadow-[0_20px_50px_rgba(0,0,0,0.5)] text-center flex flex-col items-center justify-center gap-4"
            >
              {deleteStatus.state === 'deleting' && (
                <>
                  <div className="w-16 h-16 bg-zinc-800/80 rounded-2xl flex items-center justify-center animate-pulse">
                    <Loader2 className="w-8 h-8 text-purple-500 animate-spin" />
                  </div>
                  <h3 className="text-lg font-bold text-white tracking-tight mt-2">
                    Deleting...
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Puri app aur database se photo delete ho rahi hai
                  </p>
                </>
              )}

              {deleteStatus.state === 'success' && (
                <>
                  <motion.div
                    initial={{ scale: 0.5 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', damping: 15 }}
                    className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-center text-emerald-500"
                  >
                    <Check className="w-8 h-8 stroke-[3]" />
                  </motion.div>
                  <h3 className="text-lg font-bold text-emerald-400 tracking-tight mt-2">
                    Deleted
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Photo kamyabi se delete ho chuki hai
                  </p>
                </>
              )}

              {deleteStatus.state === 'error' && (
                <>
                  <div className="w-16 h-16 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center justify-center text-rose-500">
                    <AlertTriangle className="w-8 h-8 stroke-[2.5]" />
                  </div>
                  <h3 className="text-lg font-bold text-rose-400 tracking-tight mt-2">
                    Delete Failed
                  </h3>
                  <p className="text-xs text-zinc-400 max-h-24 overflow-y-auto">
                    {deleteStatus.message || "Unknown error occurred"}
                  </p>
                  <button
                    onClick={() => setDeleteStatus({ state: 'idle' })}
                    className="mt-2 px-5 py-2 bg-zinc-800 hover:bg-zinc-700 active:scale-[0.98] rounded-xl text-zinc-300 text-xs font-bold transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
