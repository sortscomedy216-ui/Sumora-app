import React, { useState, useEffect, useRef } from 'react';

interface CachedImageProps {
  src: string;
  alt: string;
  className?: string;
  id: string; // Used to seed placeholder color index
  aspectRatioClassName?: string;
  onClick?: (e: React.MouseEvent) => void;
}

// Gorgeous, light slate and warm-neutral pastel placeholders for a premium loading feel
const PREMIUM_PLACEHOLDER_COLORS = [
  'bg-zinc-100/90 border border-zinc-200/40 text-zinc-400',
  'bg-neutral-100/90 border border-neutral-200/40 text-neutral-400',
  'bg-slate-100/90 border border-slate-200/40 text-slate-400',
  'bg-stone-100/90 border border-stone-200/40 text-stone-400',
  'bg-zinc-200/75 border border-zinc-300/30 text-zinc-500',
  'bg-neutral-200/75 border border-neutral-300/30 text-neutral-500',
];

const getPlaceholderClass = (id: string | undefined | null) => {
  const safeId = id || 'fallback-pin-id';
  let hash = 0;
  for (let i = 0; i < safeId.length; i++) {
    hash = safeId.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % PREMIUM_PLACEHOLDER_COLORS.length;
  return PREMIUM_PLACEHOLDER_COLORS[index];
};

export default function CachedImage({
  src,
  alt,
  className = '',
  id,
  aspectRatioClassName = 'aspect-[3/4]',
  onClick
}: CachedImageProps) {
  const [isInView, setIsInView] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // 1. Lazy loading via IntersectionObserver
  // Loads current visible files and starts proactively loading the next ~10 pins below (1200px margin)
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '1200px' } // Pre-load approximately 10-15 pins ahead of view
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [src]);

  // 2. Fetch and Cache image when it comes into view
  useEffect(() => {
    if (!isInView || !src) return;

    if (src.startsWith('data:') || src.startsWith('blob:')) {
      setLoadedSrc(src);
      setIsLoaded(true);
      return;
    }

    let active = true;
    let localUrl: string | null = null;

    const fetchAndCache = async () => {
      try {
        if (typeof window !== 'undefined' && 'caches' in window) {
          const cache = await caches.open('sumora-image-cache');
          const cachedResponse = await cache.match(src);

          if (cachedResponse) {
            const blob = await cachedResponse.blob();
            if (!active) return;
            localUrl = URL.createObjectURL(blob);
            setLoadedSrc(localUrl);
            setIsLoaded(true);
            return;
          }

          // Attempt fetch with CORS mode
          const response = await fetch(src, { mode: 'cors' });
          if (!response.ok) throw new Error('Failed to fetch image');

          // Put clone into cache
          await cache.put(src, response.clone());
          
          const blob = await response.blob();
          if (!active) return;
          localUrl = URL.createObjectURL(blob);
          setLoadedSrc(localUrl);
          setIsLoaded(true);
          return;
        }

        // Direct fallback if caches API is unavailable (e.g. non-secure origins or restricted webviews)
        if (!active) return;
        setLoadedSrc(src);
        setIsLoaded(true);
      } catch (err) {
        // Fallback directly to original URL on CORS block or network failure
        if (!active) return;
        setLoadedSrc(src);
        setIsLoaded(true);
      }
    };

    fetchAndCache();

    return () => {
      active = false;
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
      }
    };
  }, [isInView, src]);

  const [naturalAspect, setNaturalAspect] = useState<string | null>(null);
  const placeholderClass = getPlaceholderClass(id);

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      className={`relative w-full rounded-2xl overflow-hidden select-none ${
        !naturalAspect ? aspectRatioClassName : ''
      } ${placeholderClass}`}
      style={naturalAspect ? { aspectRatio: naturalAspect } : undefined}
    >
      {/* 
        Instant render: Image fits container boundary instantly upon load.
        Absolutely no transition/fade animations, completely eliminating layout jumps or flickering shifts!
      */}
      {loadedSrc && (
        <img
          src={loadedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth && img.naturalHeight) {
              setNaturalAspect(`${img.naturalWidth} / ${img.naturalHeight}`);
            }
            setIsLoaded(true);
          }}
          className={`rounded-2xl block w-full h-full object-cover absolute inset-0 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          } ${className}`}
        />
      )}
    </div>
  );
}
