import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Heart, Send, Check, Bookmark, MoreHorizontal, Edit2, Trash2, X, Download } from 'lucide-react';
import { Share } from '@capacitor/share';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Pin, Comment } from '../types';
import SumoraLogo from './SumoraLogo';
import StableMasonryGrid from './StableMasonryGrid';
import CachedImage from './CachedImage';

interface PinDetailModalProps {
  pin: Pin;
  allPins: Pin[];
  onClose: () => void;
  onSelectPin: (pin: Pin) => void;
  isSavedGlobally: boolean;
  onToggleSave: (pinId: string) => void;
  currentUser: any;
  onDeletePin?: (pinId: string, isQueueItem?: boolean) => void;
  onEditPin?: (pinId: string, updatedFields: Partial<Pin>) => void;
  isLikedGlobally?: boolean;
  onToggleLike?: (pinId: string) => void;
  autoScrollToTop?: boolean;
  onDownload?: (pinId: string) => void;
  onShare?: (pinId: string) => void;
}

const getAvatarBg = (name: string) => {
  const gradients = [
    'from-purple-600 to-pink-500',
    'from-emerald-600 to-teal-500',
    'from-blue-600 to-indigo-500',
    'from-amber-500 to-orange-600',
    'from-rose-600 to-pink-600',
    'from-cyan-500 to-blue-500',
    'from-fuchsia-600 to-purple-600',
    'from-violet-600 to-indigo-600'
  ];
  let hash = 0;
  const cleanName = name || 'Sumora Creator';
  for (let i = 0; i < cleanName.length; i++) {
    hash = cleanName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % gradients.length;
  return gradients[index];
};

export default function PinDetailModal({
  pin,
  allPins,
  onClose,
  onSelectPin,
  isSavedGlobally,
  onToggleSave,
  currentUser,
  onDeletePin,
  onEditPin,
  isLikedGlobally = false,
  onToggleLike,
  autoScrollToTop = true,
  onDownload,
  onShare
}: PinDetailModalProps) {
  const [likesCount, setLikesCount] = useState(pin.likesCount);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [longPressActive, setLongPressActive] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [showAppBanner, setShowAppBanner] = useState(false);
  const [instagramNotice, setInstagramNotice] = useState(false);
  const [showDeletePopover, setShowDeletePopover] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const isOwnPhoto = currentUser && (
    pin.isUploadQueueItem ||
    pin.author?.uid === currentUser.uid ||
    (pin.author?.email && pin.author.email === currentUser.email)
  );

  useEffect(() => {
    // Show banner if opening exactly on a shared pin URL parameter
    const params = new URLSearchParams(window.location.search);
    if (params.get('pin') === pin.id) {
      setShowAppBanner(true);
    }
  }, [pin.id]);

  const handleOpenInApp = () => {
    const isAndroid = /Android/i.test(navigator.userAgent);
    if (isAndroid) {
      // Android intent format for Sumora package
      const intentUrl = `intent://open?pin=${pin.id}#Intent;scheme=sumora;package=in.vedoworld.sumora;S.browser_fallback_url=${encodeURIComponent(window.location.href)};end;`;
      window.location.href = intentUrl;
    } else {
      // iOS / generic scheme
      window.location.href = `sumora://pin?id=${pin.id}`;
      setTimeout(() => {
        // Safe fallback in case native client is not responding
        console.log("App scheme timeout: staying on web curation page.");
      }, 1500);
    }
  };

  // Dynamically update document title and social previews for rich links
  useEffect(() => {
    document.title = `${pin.title} | Sumora`;
    
    const updateOrCreateMeta = (property: string, content: string, attr = 'property') => {
      let el = document.querySelector(`meta[${attr}="${property}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, property);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    updateOrCreateMeta('og:title', pin.title);
    updateOrCreateMeta('og:description', pin.description || 'Discover beautiful artwork and photos on Sumora.');
    updateOrCreateMeta('og:image', pin.imageUrl);
    updateOrCreateMeta('og:url', window.location.href);
    updateOrCreateMeta('og:type', 'article');
    
    updateOrCreateMeta('twitter:card', 'summary_large_image', 'name');
    updateOrCreateMeta('twitter:title', pin.title, 'name');
    updateOrCreateMeta('twitter:description', pin.description || 'Discover beautiful artwork and photos on Sumora.', 'name');
    updateOrCreateMeta('twitter:image', pin.imageUrl, 'name');

    return () => {
      document.title = "Sumora";
    };
  }, [pin]);

  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(pin.title);
  const [editDescription, setEditDescription] = useState(pin.description);
  const [editCategory, setEditCategory] = useState(pin.category);
  const [editError, setEditError] = useState<string | null>(null);

  const openExternalSafe = async (targetUrl: string) => {
    try {
      if (Capacitor.isNativePlatform()) {
        await Browser.open({ url: targetUrl });
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = targetUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch {
      window.location.href = targetUrl;
    }
  };

  const [isZooming, setIsZooming] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const [originalLoaded, setOriginalLoaded] = useState(false);

  useEffect(() => {
    setOriginalLoaded(false);
  }, [pin.imageUrl]);

  // Gesture tracking refs to bypass react state updates on 60fps loops
  const scaleRef = useRef<number>(1);
  const positionRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const startDistanceRef = useRef<number>(0);
  const startScaleRef = useRef<number>(1);
  const startTouchRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const startPositionRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isPanningRef = useRef<boolean>(false);
  const touchMovedRef = useRef<boolean>(false);

  // Direct GPU update with hardware acceleration
  const updateTransform = (s: number, x: number, y: number) => {
    scaleRef.current = s;
    positionRef.current = { x, y };
    setIsZooming(s > 1.05);

    if (imgRef.current) {
      imgRef.current.style.transform = `translate3d(${x}px, ${y}px, 0px) scale(${s})`;
    }
  };

  const getOffsetBounds = (s: number) => {
    if (!imgRef.current) return { x: 0, y: 0 };
    const rect = imgRef.current.getBoundingClientRect();
    const viewWidth = window.innerWidth;
    const viewHeight = window.innerHeight;

    const currentS = scaleRef.current || 1;
    const origWidth = rect.width / currentS || imgRef.current.clientWidth || 320;
    const origHeight = rect.height / currentS || imgRef.current.clientHeight || 480;

    const scaledWidth = origWidth * s;
    const scaledHeight = origHeight * s;

    const xLimit = scaledWidth > viewWidth ? (scaledWidth - viewWidth) / 2 : 0;
    const yLimit = scaledHeight > viewHeight ? (scaledHeight - viewHeight) / 2 : 0;

    return { x: xLimit, y: yLimit };
  };

  useEffect(() => {
    const imgEl = imgRef.current;
    if (!imgEl) return;

    const onTouchStartLocal = (e: TouchEvent) => {
      touchMovedRef.current = false;

      if (imgRef.current) {
        imgRef.current.style.transition = 'none';
      }

      if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];

        const dist = Math.sqrt(
          Math.pow(t2.clientX - t1.clientX, 2) +
          Math.pow(t2.clientY - t1.clientY, 2)
        );
        startDistanceRef.current = dist;
        startScaleRef.current = scaleRef.current;

        const centerX = (t1.clientX + t2.clientX) / 2;
        const centerY = (t1.clientY + t2.clientY) / 2;
        startTouchRef.current = { x: centerX, y: centerY };
        startPositionRef.current = { ...positionRef.current };

        // Calculate pinch coordinates relative to the bounding box of the image
        const rect = imgEl.getBoundingClientRect();
        const offsetX = centerX - rect.left;
        const offsetY = centerY - rect.top;
        
        let pctX = (offsetX / (rect.width || 320)) * 100;
        let pctY = (offsetY / (rect.height || 480)) * 100;
        
        // Safety clamp percentages between 0 and 100
        pctX = Math.max(0, Math.min(100, pctX));
        pctY = Math.max(0, Math.min(100, pctY));

        imgEl.style.transformOrigin = `${pctX}% ${pctY}%`;
        isPanningRef.current = false;
      } else if (e.touches.length === 1) {
        const t1 = e.touches[0];
        startTouchRef.current = { x: t1.clientX, y: t1.clientY };
        startPositionRef.current = { ...positionRef.current };
        if (scaleRef.current > 1) {
          isPanningRef.current = true;
        }
      }
    };

    const onTouchMoveLocal = (e: TouchEvent) => {
      touchMovedRef.current = true;

      if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];

        const currentDist = Math.sqrt(
          Math.pow(t2.clientX - t1.clientX, 2) +
          Math.pow(t2.clientY - t1.clientY, 2)
        );

        if (startDistanceRef.current > 0) {
          const factor = currentDist / startDistanceRef.current;
          let nextScale = startScaleRef.current * factor;

          // Limit scale between 1x and 5x
          nextScale = Math.max(1, Math.min(5, nextScale));

          const centerX = (t1.clientX + t2.clientX) / 2;
          const centerY = (t1.clientY + t2.clientY) / 2;

          const deltaX = centerX - startTouchRef.current.x;
          const deltaY = centerY - startTouchRef.current.y;

          const targetX = startPositionRef.current.x + deltaX;
          const targetY = startPositionRef.current.y + deltaY;

          const bounds = getOffsetBounds(nextScale);

          updateTransform(
            nextScale,
            nextScale > 1 ? Math.max(-bounds.x, Math.min(bounds.x, targetX)) : 0,
            nextScale > 1 ? Math.max(-bounds.y, Math.min(bounds.y, targetY)) : 0
          );
        }
      } else if (e.touches.length === 1 && isPanningRef.current && scaleRef.current > 1) {
        const t1 = e.touches[0];
        const deltaX = t1.clientX - startTouchRef.current.x;
        const deltaY = t1.clientY - startTouchRef.current.y;

        // If swipe direction is primarily horizontal, pan the image.
        // If swipe direction is primarily vertical, do NOT preventDefault, which allows standard vertical scrolling to Suggestions.
        if (Math.abs(deltaX) > Math.abs(deltaY)) {
          e.preventDefault();
          const nextScale = scaleRef.current;
          const bounds = getOffsetBounds(nextScale);

          const targetX = startPositionRef.current.x + deltaX;
          updateTransform(
            nextScale,
            Math.max(-bounds.x, Math.min(bounds.x, targetX)),
            positionRef.current.y
          );
        } else {
          // Vertical swipe: let the container scroll naturally!
        }
      }
    };

    const onTouchEndLocal = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        startDistanceRef.current = 0;
      }

      if (e.touches.length === 0) {
        isPanningRef.current = false;

        if (imgRef.current) {
          imgRef.current.style.transition = 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)';
        }
        updateTransform(1, 0, 0);
        setTimeout(() => {
          if (imgRef.current) {
            imgRef.current.style.transition = 'none';
            imgRef.current.style.transformOrigin = 'center center';
            imgRef.current.style.touchAction = 'pan-y';
          }
        }, 300);
      }
    };

    imgEl.addEventListener('touchstart', onTouchStartLocal, { passive: false });
    imgEl.addEventListener('touchmove', onTouchMoveLocal, { passive: false });
    imgEl.addEventListener('touchend', onTouchEndLocal, { passive: false });

    return () => {
      imgEl.removeEventListener('touchstart', onTouchStartLocal);
      imgEl.removeEventListener('touchmove', onTouchMoveLocal);
      imgEl.removeEventListener('touchend', onTouchEndLocal);
    };
  }, [pin.imageUrl]);

  const handleMouseDown = (e: React.MouseEvent) => {
    touchMovedRef.current = false;
    if (scaleRef.current > 1) {
      isPanningRef.current = true;
      startTouchRef.current = { x: e.clientX, y: e.clientY };
      startPositionRef.current = { ...positionRef.current };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanningRef.current && scaleRef.current > 1) {
      touchMovedRef.current = true;
      const deltaX = e.clientX - startTouchRef.current.x;
      const deltaY = e.clientY - startTouchRef.current.y;
      const nextScale = scaleRef.current;
      const bounds = getOffsetBounds(nextScale);

      updateTransform(
        nextScale,
        Math.max(-bounds.x, Math.min(bounds.x, startPositionRef.current.x + deltaX)),
        Math.max(-bounds.y, Math.min(bounds.y, startPositionRef.current.y + deltaY))
      );
    }
  };

  const handleMouseUp = () => {
    isPanningRef.current = false;
  };

  // Sync state when pin changes in full screen navigation
  useEffect(() => {
    setLikesCount(pin.likesCount);
    setShowMoreMenu(false);
    setLongPressActive(false);

    setEditTitle(pin.title);
    setEditDescription(pin.description);
    setEditCategory(pin.category);
    setIsEditing(false);
    
    // Auto-scroll to top when a new pin is opened (if not backward navigating)
    if (autoScrollToTop) {
      const container = document.getElementById('pin-detail-fullscreen-scroll');
      if (container) {
        container.scrollTo({ top: 0 });
      }
    }
  }, [pin, autoScrollToTop]);

  // Clean timeouts on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Advanced similarity recommendation algorithm
  const getScoredRecommendations = (): Pin[] => {
    const currentTags = pin.tags?.map(t => t.toLowerCase()) || [];
    const currentWords = (pin.title + " " + (pin.description || "")).toLowerCase().split(/\s+/);
    // Ignore boring grammar words
    const stopWords = new Set(["a", "an", "the", "and", "or", "but", "is", "if", "then", "of", "in", "on", "at", "to", "for", "with", "by", "as", "no", "not"]);

    const scored = allPins
      .filter(p => p.id !== pin.id)
      .map(p => {
        let score = 0;
        
        // 1. Matches Category (Slight booster)
        if (p.category.toLowerCase() === pin.category.toLowerCase()) {
          score += 15;
        }

        // 2. Count common tags (Strong booster)
        const pTags = p.tags?.map(t => t.toLowerCase()) || [];
        const commonTags = currentTags.filter(t => pTags.includes(t));
        score += commonTags.length * 8;

        // 3. Count matching words from title/description (Refined match helper)
        const pWords = (p.title + " " + (p.description || "")).toLowerCase().split(/\s+/);
        const commonWords = currentWords.filter(w => !stopWords.has(w) && pWords.includes(w));
        score += commonWords.length * 2.5;

        return { pin: p, score };
      });

    // Sort by largest score descending
    scored.sort((a, b) => b.score - a.score);
    return scored.map(s => s.pin);
  };

  const relatedPins = getScoredRecommendations().slice(0, 10);

  const getShareUrl = (): string => {
    return `https://sumora.vedoworld.in/?pin=${pin.id}`;
  };

  const handleToggleLike = () => {
    if (onToggleLike) {
      onToggleLike(pin.id);
    }
  };

  const handleShareLink = async () => {
    const shareUrl = getShareUrl();
    const shareTitle = pin.title;

    if (onShare) {
      onShare(pin.id);
    }

    console.log("[Native Share Trigger] Attempting sharing...");

    // 1. Try Capacitor native Share (Android / iOS)
    try {
      const canShareResult = await Share.canShare();
      if (canShareResult.value) {
        await Share.share({
          title: shareTitle,
          text: `✨ Discover on Sumora\n\n📌 ${pin.title}`,
          url: shareUrl,
          dialogTitle: 'Share Pin',
        });
        console.log("[Capacitor Share] Shared successfully via native panel");
        return;
      }
    } catch (e) {
      console.log("[Capacitor Share Unavailable/Failed] Trying web fallback:", e);
    }

    // 2. Try Standard Web Share API
    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: `✨ Discover on Sumora\n\n📌 ${pin.title}`,
          url: shareUrl
        });
        console.log("[Web Share API] Shared successfully via browser");
        return;
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.warn("[Web Share API Failed] falling back to dialog sheet:", err);
        } else {
          // User cancelled
          return;
        }
      }
    }

    // 3. Fallback to custom sheet
    console.log("[Share Fallback] showing custom share sheet");
    setShowShareSheet(true);
  };

  const handleDownloadImage = async () => {
    if (onDownload) {
      onDownload(pin.id);
    }
    try {
      const response = await fetch(pin.imageUrl);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      const cleanTitle = pin.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
      link.download = `${cleanTitle || 'sumora_pin'}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Download failed:", err);
      await openExternalSafe(pin.imageUrl);
    }
  };

  // Long press event handlers for touch & mouse
  const handleStartPress = (e: React.TouchEvent | React.MouseEvent) => {
    // Avoid running for double clicks or right click
    if ('button' in e && e.button !== 0) return;
    
    if (timerRef.current) clearTimeout(timerRef.current);
    
    timerRef.current = setTimeout(() => {
      setLongPressActive(true);
      if (navigator.vibrate) {
        navigator.vibrate(40); // small haptic touch on phone
      }
    }, 600);
  };

  const handleEndPress = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  return (
    <motion.div
      id="pin-detail-fullscreen-scroll"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 bg-zinc-950 text-white w-full h-full pb-28 selection:bg-white selection:text-black overflow-y-auto"
    >
      {/* Beautiful darkening backdrop behind the zooming image to focus on media */}
      {isZooming && (
        <div className="fixed inset-0 bg-black/85 z-35 pointer-events-none transition-opacity duration-200 backdrop-blur-[2px]" />
      )}

      {/* 1. RELATIVE MAIN PHOTO WORKSPACE WITH FLOATING SYSTEM CONTROLS OVER IMAGE */}
      <div className="w-full max-w-xl mx-auto px-0 relative">
        
        {/* Full uncropped visual asset touching left & right edges seamlessly */}
        <div className={`w-full bg-zinc-950 relative ${isZooming ? 'z-40 overflow-visible' : 'z-10 overflow-hidden'}`}>
          
          {/* Floating controls directly on top of the photo context area */}
          <div className={`absolute top-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-none transition-opacity duration-200 ${isZooming ? 'opacity-0' : 'opacity-100'}`}>
            <button
              onClick={onClose}
              className="pointer-events-auto w-11 h-11 bg-black/55 backdrop-blur-md hover:bg-black/75 border border-white/10 rounded-full flex items-center justify-center text-white transition-all cursor-pointer shadow-lg active:scale-95"
              title="Back to feed"
            >
              <ArrowLeft className="w-5 h-5 stroke-[2.5px]" />
            </button>
          </div>

          {/* Uncropped main photo with high fps hardware accelerated pinch-zoom and bounds control */}
          <img
            ref={imgRef}
            src={originalLoaded ? (pin.imageUrl || undefined) : (pin.thumbnailUrl || pin.imageUrl || undefined)}
            alt={pin.title}
            referrerPolicy="no-referrer"
            className="w-full h-auto block select-none will-change-transform"
            onContextMenu={(e) => e.preventDefault()}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            draggable={false}
            style={{
              touchAction: 'pan-y',
              transformOrigin: 'center center',
            }}
          />
          {/* Hidden preloader for original high-res image to load in background */}
          {!originalLoaded && (
            <img
              src={pin.imageUrl || undefined}
              referrerPolicy="no-referrer"
              onLoad={() => setOriginalLoaded(true)}
              style={{ display: 'none' }}
              alt=""
            />
          )}
        </div>

        {/* 2. SLICK MINIMAL ACTION ROW: Like, Share, and Saved buttons */}
        <div className="py-4 px-4 flex items-center justify-between bg-zinc-950 border-b border-zinc-900/40">
          <div className="flex items-center gap-4">
            {/* Like (Heart) */}
            <button
              onClick={handleToggleLike}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer border ${
                isLikedGlobally
                  ? 'bg-amber-100 text-zinc-950 border-amber-100 font-bold scale-102 shadow-md'
                  : 'bg-zinc-900 hover:bg-zinc-850 border-zinc-800 text-zinc-300 hover:text-white'
              }`}
              title="Like Pin"
            >
              <Heart className={`w-5 h-5 ${isLikedGlobally ? 'fill-current text-purple-600' : 'stroke-[2px]'}`} />
            </button>

            {/* Share (Send) */}
            <button
              onClick={handleShareLink}
              className="w-11 h-11 rounded-full bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              title="Share Design Link"
            >
              <Send className="w-[18px] h-[18px] stroke-[2px]" />
            </button>
          </div>

          {/* Pinterest-like Purple Save Button */}
          <button
            onClick={() => onToggleSave(pin.id)}
            className={`px-7 py-3 rounded-full flex items-center gap-2 font-sans font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md ${
              isSavedGlobally
                ? 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                : 'bg-purple-600 hover:bg-purple-500 text-white shadow-xl hover:scale-102 active:scale-98'
            }`}
          >
            {isSavedGlobally ? (
              <>
                <Check className="w-4 h-4 stroke-[3px] text-emerald-400" /> Saved
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" /> Save
              </>
            )}
          </button>
        </div>

        {/* Clean Info details row with title, description, author, and 3-dots */}
        <div className="px-5 py-4 bg-zinc-950 border-b border-zinc-900/40 flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-extrabold tracking-tight text-white mb-1.5">{pin.title || 'Untitled'}</h2>
            {pin.description && (
              <p className="text-zinc-400 text-sm leading-relaxed mb-3 whitespace-pre-wrap">{pin.description}</p>
            )}
            <div className="flex items-center gap-2.5">
              <div 
                className={`w-7 h-7 rounded-full bg-gradient-to-tr ${getAvatarBg(pin.author?.name || 'Sumora Creator')} flex items-center justify-center text-[11px] font-black text-white shadow-md border border-zinc-800/80 uppercase shrink-0 select-none`}
              >
                {(pin.author?.name || 'Sumora Creator').trim().charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-zinc-300 text-xs font-bold truncate">{pin.author?.name || 'Sumora Creator'}</p>
                {pin.isUploadQueueItem && (
                  <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[9px] font-mono font-bold uppercase tracking-wider">
                    Pending moderation
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 3-Dot menu in the bottom-right of the details section (only shown if own photo) */}
          {isOwnPhoto && (
            <div className="relative shrink-0 self-start mt-1">
              <button
                onClick={() => setShowDeletePopover(!showDeletePopover)}
                className="w-10 h-10 rounded-full bg-zinc-900 hover:bg-zinc-850 border border-zinc-800/80 text-zinc-400 hover:text-white flex items-center justify-center transition-all cursor-pointer active:scale-95"
                title="Options"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              {/* Action dropdown popover */}
              <AnimatePresence>
                {showDeletePopover && (
                  <>
                    <div className="fixed inset-0 z-45" onClick={() => setShowDeletePopover(false)} />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -10 }}
                      className="absolute right-0 top-12 z-50 w-44 bg-zinc-900 border border-zinc-800 rounded-2xl p-2 shadow-2xl"
                    >
                      <button
                        onClick={() => {
                          setShowDeletePopover(false);
                          setShowDeleteConfirm(true);
                        }}
                        className="w-full px-3 py-2.5 hover:bg-red-950/30 hover:text-red-400 text-red-500 rounded-xl text-left font-bold text-xs uppercase flex items-center gap-2 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete Photo
                      </button>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Administration inline editor panel */}
        {isEditing && (
          <div className="mx-4 my-5 p-4 bg-zinc-900/40 rounded-2xl border border-zinc-850 space-y-4">
            <h3 className="text-xs font-black text-white font-mono uppercase tracking-widest">Update Pin Catalog</h3>
            <div>
              <label className="text-[10px] font-mono text-zinc-400 block mb-1 uppercase tracking-wider">Title</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-3.5 py-2.5 text-xs text-zinc-150 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono text-zinc-400 block mb-1 uppercase tracking-wider">Category</label>
              <input
                type="text"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-3.5 py-2.5 text-xs text-zinc-150 focus:outline-hidden"
              />
            </div>
            {editError && (
              <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/30 text-rose-300 text-xs">
                {editError}
              </div>
            )}
            <button
              onClick={async () => {
                setEditError(null);
                const { isSafeWord } = await import('../lib/moderation');
                if (!isSafeWord(editTitle) || !isSafeWord(editCategory)) {
                  setEditError("Your edits contain inappropriate content and cannot be saved.");
                  return;
                }
                onEditPin?.(pin.id, { title: editTitle, category: editCategory });
                setIsEditing(false);
              }}
              className="w-full py-3 bg-white text-zinc-950 font-black text-xs uppercase rounded-xl"
            >
              Update Changes
            </button>
          </div>
        )}

        {/* 3. RELATED RECOMMENDATIONS GRID (Endless suggestions feel) */}
        <div className="pt-6 px-4">
          <div className="flex items-baseline justify-between mb-5">
            <div>
              <h3 className="text-lg font-black text-zinc-100 font-sans tracking-tight">Suggestions for you</h3>
              <p className="text-[9px] text-zinc-500 font-mono mt-0.5 uppercase tracking-wider">Matching themes & visual designs</p>
            </div>
            <span className="text-[9px] text-zinc-400 font-mono bg-zinc-900 border border-zinc-800 rounded-full px-3 py-1">
              Live
            </span>
          </div>

          <StableMasonryGrid
            items={relatedPins}
            renderItem={(rp) => (
              <div
                onClick={() => onSelectPin(rp)}
                className="relative group cursor-pointer mb-4"
              >
                <div className="relative rounded-2xl overflow-hidden select-none">
                  <CachedImage
                    src={rp.thumbnailUrl || rp.imageUrl}
                    alt={rp.title}
                    id={rp.id}
                    aspectRatioClassName={rp.aspectRatio || 'aspect-[3/4]'}
                    className="group-hover:scale-102 transition-transform duration-700 ease-out"
                  />
                </div>
              </div>
            )}
          />
        </div>

      </div>

      {/* 4. MODERATION MENU SHEET */}
      {showMoreMenu && (
        <div className="fixed inset-0 z-55 flex items-end justify-center bg-black/75 backdrop-blur-xs" onClick={() => setShowMoreMenu(false)}>
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 220 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-zinc-900 border-t border-zinc-805 rounded-t-[32px] p-6 space-y-5 text-white pb-10 shadow-2xl relative"
          >
            <div className="mx-auto w-12 h-1.5 bg-zinc-800 rounded-full mb-1" />

            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-xs font-black font-mono tracking-widest uppercase text-zinc-400">Moderator Desk</h3>
              <button
                onClick={() => setShowMoreMenu(false)}
                className="w-8 h-8 rounded-full bg-zinc-800 hover:bg-zinc-750 flex items-center justify-center text-zinc-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <button
                onClick={() => {
                  setIsEditing(true);
                  setShowMoreMenu(false);
                }}
                className="w-full py-3 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-750 text-zinc-200 flex items-center gap-2.5 font-bold text-xs uppercase"
              >
                <Edit2 className="w-4 h-4" />
                <span>Edit metadata</span>
              </button>

              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowDeleteConfirm(true);
                }}
                className="w-full py-3 px-4 rounded-xl bg-red-950/20 hover:bg-red-950/40 border border-red-900/20 text-red-400 flex items-center gap-2.5 font-bold text-xs uppercase"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete pin post</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* 5. GORGEOUS CENTRAL INTERACTIVE LONG-PRESS ACTION SHEET */}
      <AnimatePresence>
        {longPressActive && (
          <div 
            className="fixed inset-0 z-55 flex items-center justify-center bg-black/85 backdrop-blur-md"
            onClick={() => setLongPressActive(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl w-80 text-center space-y-6 shadow-2xl relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button 
                onClick={() => setLongPressActive(false)}
                className="absolute top-4 right-4 text-zinc-500 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>

              <div>
                <img
                  src={pin.thumbnailUrl || pin.imageUrl || undefined}
                  alt={pin.title}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 object-cover rounded-2xl mx-auto border border-zinc-880 shadow-lg mb-2 pointer-events-none"
                />
                <h4 className="text-xs font-mono text-zinc-500 uppercase tracking-widest">Pin Shortcuts</h4>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {/* 1. Quick Like */}
                <button
                  onClick={() => {
                    handleToggleLike();
                    setLongPressActive(false);
                  }}
                  className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all ${
                    isLikedGlobally
                      ? 'bg-amber-100/10 border-amber-400/20 text-red-500'
                      : 'bg-zinc-850 border-zinc-800 hover:bg-zinc-800 text-zinc-300'
                  }`}
                >
                  <Heart className={`w-5 h-5 mb-1 ${isLikedGlobally ? 'fill-current text-red-550' : ''}`} />
                  <span className="text-[10px] font-bold">Like</span>
                </button>

                {/* 2. Quick Save */}
                <button
                  onClick={() => {
                    onToggleSave(pin.id);
                    setLongPressActive(false);
                  }}
                  className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all ${
                    isSavedGlobally
                      ? 'bg-red-650/10 border-red-500/20 text-red-400'
                      : 'bg-zinc-850 border-zinc-800 hover:bg-zinc-800 text-zinc-300'
                  }`}
                >
                  <Bookmark className={`w-5 h-5 mb-1 ${isSavedGlobally ? 'fill-current text-emerald-400' : ''}`} />
                  <span className="text-[10px] font-bold">{isSavedGlobally ? 'Saved' : 'Save'}</span>
                </button>

                {/* 3. Quick Share */}
                <button
                  onClick={() => {
                    handleShareLink();
                    setLongPressActive(false);
                  }}
                  className="flex flex-col items-center justify-center p-3 rounded-2xl bg-zinc-850 border border-zinc-800 hover:bg-zinc-800 text-zinc-300 transition-all"
                >
                  <Send className="w-5 h-5 mb-1" />
                  <span className="text-[10px] font-bold">Share</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 6. PIXEL-PERFECT INTERACTIVE CUSTOM SHARE BOTTOM SHEET OVERLAY */}
      <AnimatePresence>
        {showShareSheet && (
          <div 
            className="fixed inset-0 z-55 flex items-end justify-center bg-black/60 backdrop-blur-xs select-none"
            onClick={() => setShowShareSheet(false)}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 24, stiffness: 210 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#1c1c1e] border-t border-zinc-800 rounded-t-[36px] pb-10 pt-3 px-0 text-white shadow-2xl space-y-4"
            >
              {/* Drag bar indicator */}
              <div className="mx-auto w-12 h-1 bg-zinc-700 rounded-full mb-2" />

              {/* Checkmarked slider preview of designs from the screenshot */}
              <div className="flex gap-4 overflow-x-auto px-6 py-2 no-scrollbar scroll-smooth">
                {/* Active Pin Card with blue check indicator */}
                <div className="relative w-36 h-56 flex-shrink-0 rounded-2xl overflow-hidden border-2 border-white/10 shadow-lg select-none">
                  <img
                    src={pin.thumbnailUrl || pin.imageUrl || undefined}
                    alt={pin.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover pointer-events-none"
                  />
                  {/* Blue checkbox icon exactly like mockup */}
                  <div className="absolute bottom-3 right-3 bg-blue-500 text-white rounded-full p-0.5 shadow-md flex items-center justify-center border-2 border-white animate-scaleIn">
                    <Check className="w-3.5 h-3.5 stroke-[4.5px]" />
                  </div>
                </div>

                {/* Adjacent recommendations shown beautifully */}
                {relatedPins.slice(0, 3).map((rp) => (
                  <div key={rp.id} className="relative w-36 h-56 flex-shrink-0 rounded-2xl overflow-hidden border border-white/5 opacity-40 hover:opacity-80 transition-opacity select-none">
                    <img
                      src={rp.thumbnailUrl || rp.imageUrl || undefined}
                      alt={rp.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  </div>
                ))}
              </div>

              {/* Carousel bullet indicators */}
              <div className="flex justify-center gap-1.5 py-1">
                <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-650"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-700"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-750"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-800"></span>
              </div>

              {/* Title Header */}
              <div className="px-6 text-left">
                <h3 className="text-base font-black tracking-tight text-white font-sans">Share Pin link</h3>
              </div>

              {/* Platform grids */}
              <div className="px-6 grid grid-cols-4 gap-y-6 gap-x-2 text-center pb-2">
                {/* 1. WhatsApp */}
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = getShareUrl();
                    const textToSend = encodeURIComponent(`✨ Discover on Sumora\n\n📌 ${pin.title}\n\n🔗 ${shareUrl}`);
                    openExternalSafe(`https://api.whatsapp.com/send?text=${textToSend}`);
                  }}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-[#25D366] shadow-xl flex items-center justify-center text-white active:scale-95 transition-transform group-hover:scale-105">
                    <svg className="w-5.5 h-5.5 fill-current text-white" viewBox="0 0 24 24">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.458 5.704 1.459h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-zinc-300 group-hover:text-white transition-colors truncate w-full">WhatsApp</span>
                </button>
 
                {/* 2. Telegram */}
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = getShareUrl();
                    const textToSend = encodeURIComponent(`✨ Discover on Sumora\n\n📌 ${pin.title}`);
                    openExternalSafe(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${textToSend}`);
                  }}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-[#0088cc] shadow-xl flex items-center justify-center text-white active:scale-95 transition-transform group-hover:scale-105">
                    <svg className="w-5 h-5 fill-current text-white transform rotate-2" viewBox="0 0 24 24">
                      <path d="M12 0C5.370 0 0 5.370 0 12c0 6.630 5.370 12 12 12 6.630 0 12-5.370 12-12C24 5.370 18.630 0 12 0zm5.550 8.16l-1.920 9.060c-.140.640-.520.800-1.050.500l-2.930-2.160-1.410 1.360c-.160.160-.290.290-.600.290l.210-2.980 5.430-4.9c.240-.214-.050-.334-.370-.12l-6.710 4.220-2.890-.9c-.630-.200-.640-.630.130-.930l11.280-4.350c.520-.190.980.120.720.930z" />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-zinc-300 group-hover:text-white transition-colors truncate w-full">Telegram</span>
                </button>
 
                {/* 3. Instagram */}
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = getShareUrl();
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(shareUrl);
                    }
                    setInstagramNotice(true);
                  }}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] shadow-xl flex items-center justify-center text-white active:scale-95 transition-transform group-hover:scale-105">
                    <svg className="w-5 h-5 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-zinc-300 group-hover:text-white transition-colors truncate w-full">Instagram</span>
                </button>
 
                {/* 4. Facebook */}
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = getShareUrl();
                    openExternalSafe(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`);
                  }}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-[#1877F2] shadow-xl flex items-center justify-center text-white active:scale-95 transition-transform group-hover:scale-105">
                    <svg className="w-5.5 h-5.5 fill-current text-white" viewBox="0 0 24 24">
                      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-zinc-300 group-hover:text-white transition-colors truncate w-full">Facebook</span>
                </button>
 
                {/* 5. Copy Link */}
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = getShareUrl();
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(shareUrl);
                      setCopySuccess(true);
                      setTimeout(() => setCopySuccess(false), 2000);
                    }
                  }}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-[#3a3a3c] shadow-xl flex items-center justify-center text-white active:scale-95 transition-transform group-hover:scale-105 border border-white/5 relative">
                    {copySuccess ? (
                      <Check className="w-5 h-5 text-emerald-450 stroke-[3.5px] animate-scaleIn" />
                    ) : (
                      <svg className="w-5 h-5 text-zinc-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                      </svg>
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-zinc-300 group-hover:text-white transition-colors truncate w-full">
                    {copySuccess ? "Copied!" : "Copy Link"}
                  </span>
                </button>
 
                {/* 6. Snaptube */}
                <button
                  type="button"
                  onClick={() => {
                    openExternalSafe(`https://www.snaptubeapp.com/`);
                  }}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-gradient-to-tr from-yellow-400 to-amber-500 shadow-xl flex items-center justify-center text-white active:scale-95 transition-transform group-hover:scale-105">
                    <div className="bg-red-600 rounded-lg p-1.5 flex items-center justify-center shadow-md">
                      <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 13l-7 7-7-7m14-6l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-zinc-300 group-hover:text-white transition-colors truncate w-full">Snaptube</span>
                </button>
 
                {/* 7. Message */}
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = getShareUrl();
                    const textToSend = encodeURIComponent(`✨ Discover on Sumora\n\n📌 ${pin.title}\n\n🔗 ${shareUrl}`);
                    window.location.href = `mailto:?subject=Sumora Inspiration Curation&body=${textToSend}`;
                  }}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-[#E60023] shadow-xl flex items-center justify-center text-white active:scale-95 transition-transform group-hover:scale-105">
                    <svg className="w-5.5 h-5.5 fill-current text-white" viewBox="0 0 24 24">
                      <path d="M12 0C5.373 0 0 5.373 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.992 3.992-.283 1.195.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738.098.119.112.224.083.345l-.333 1.36c-.053.22-.176.267-.406.16-1.511-.703-2.457-2.912-2.457-4.688 0-3.816 2.774-7.32 7.994-7.32 4.196 0 7.458 2.991 7.458 6.988 0 4.168-2.628 7.523-6.277 7.523-1.226 0-2.379-.636-2.773-1.385l-.756 2.875c-.273 1.051-1.01 2.374-1.503 3.176C8.887 23.639 10.395 24 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0z" />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-zinc-300 group-hover:text-white transition-colors truncate w-full">Pinterest</span>
                </button>
 
                {/* 8. More */}
                <button
                  type="button"
                  onClick={async () => {
                    const shareUrl = getShareUrl();
                    if (navigator.share) {
                      try {
                        await navigator.share({
                          title: pin.title,
                          text: `✨ Discover on Sumora\n\n📌 ${pin.title}`,
                          url: shareUrl,
                        });
                      } catch (err) {
                        console.log("Native share cancelled");
                      }
                    } else {
                      if (navigator.clipboard) {
                        navigator.clipboard.writeText(shareUrl);
                        setCopySuccess(true);
                        setTimeout(() => setCopySuccess(false), 2000);
                      }
                    }
                  }}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-[#3a3a3c] shadow-xl flex items-center justify-center text-white active:scale-95 transition-transform group-hover:scale-105 border border-white/5">
                    <MoreHorizontal className="w-6 h-6 text-zinc-200" />
                  </div>
                  <span className="text-[10px] font-bold text-zinc-300 group-hover:text-white transition-colors truncate w-full">More Options</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Dynamic toast for Instagram copy assistance */}
      <AnimatePresence>
        {instagramNotice && (
          <div className="fixed bottom-24 left-4 right-4 z-59 flex justify-center pointer-events-none">
            <motion.div
              initial={{ opacity: 0, y: 30, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className="bg-[#1c1c1e] text-zinc-100 border border-zinc-800 px-4 py-3.5 rounded-2xl shadow-2xl max-w-sm flex flex-col gap-2 pointer-events-auto"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                  <span className="text-[10px] font-black font-sans uppercase tracking-widest text-orange-400">Instagram Share Guide</span>
                </div>
                <button 
                  onClick={() => setInstagramNotice(false)}
                  className="p-1 hover:bg-zinc-800 rounded-full text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-zinc-300 leading-relaxed font-sans">
                Instagram doesn't support direct URL posts from external web browsers. We have copied your custom Sumora share link so you can paste it directly in your bio or share to your DM stories! ✨
              </p>
              <div className="flex items-center justify-between bg-zinc-950/80 px-2.5 py-2 rounded-xl border border-zinc-900 mt-1">
                <span className="text-[9px] text-zinc-500 font-mono truncate max-w-[70%] text-left">
                  {`${window.location.origin}${window.location.pathname}?pin=${pin.id}`}
                </span>
                <span className="text-[9px] font-bold text-emerald-400 font-sans uppercase shrink-0">
                  Copied!
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 6. BEAUTIFUL CUSTOM DELETE CONFIRMATION MODAL OVERLAY */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md"
            onClick={() => setShowDeleteConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 max-w-sm w-11/12 shadow-[0_20px_50px_rgba(0,0,0,0.6)] text-center space-y-6 relative"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center justify-center text-rose-500 mx-auto shadow-inner">
                <Trash2 className="w-5.5 h-5.5 stroke-[2]" />
              </div>
              
              <div className="space-y-2">
                <h3 className="text-base font-black text-white tracking-tight">
                  Delete Photo Permanently?
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed px-1">
                  This action is irreversible. The post and all its metadata will be permanently deleted from database.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 hover:text-white rounded-xl text-xs font-bold transition-all active:scale-[0.98] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    if (onDeletePin) {
                      onDeletePin(pin.id, pin.isUploadQueueItem || pin.moderationStatus === 'pending' || pin.moderationStatus === 'rejected');
                    }
                    onClose(); // Close the main details modal as well
                  }}
                  className="px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold transition-all active:scale-[0.98] cursor-pointer shadow-lg shadow-red-950/20"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
