import React, { useState, useEffect, useRef } from 'react';

interface CachedImageProps {
  src: string;
  alt: string;
  className?: string;
  id: string; // Used to seed placeholder color index
  aspectRatioClassName?: string;
  onClick?: (e: React.MouseEvent) => void;
}

const PREMIUM_PLACEHOLDER_COLORS = [
  'bg-rose-100/75 border-rose-200/40 text-rose-600',
  'bg-emerald-100/75 border-emerald-200/40 text-emerald-600',
  'bg-indigo-100/75 border-indigo-200/40 text-indigo-600',
  'bg-blue-100/75 border-blue-200/40 text-blue-600',
  'bg-amber-100/75 border-amber-200/40 text-amber-600',
  'bg-teal-100/75 border-teal-200/40 text-teal-600',
  'bg-purple-100/75 border-purple-200/40 text-purple-600',
  'bg-sky-100/75 border-sky-200/40 text-sky-600',
  'bg-orange-100/75 border-orange-200/40 text-orange-600',
  'bg-lime-100/70 border-lime-200/40 text-lime-600',
];

const getPlaceholderClass = (id: string) => {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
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
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '350px' } // Load slightly before coming into screen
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

    let active = true;
    let localUrl: string | null = null;

    const fetchAndCache = async () => {
      try {
        const cache = await caches.open('sumora-image-cache');
        const cachedResponse = await cache.match(src);

        if (cachedResponse) {
          const blob = await cachedResponse.blob();
          if (!active) return;
          localUrl = URL.createObjectURL(blob);
          setLoadedSrc(localUrl);
          setIsLoaded(true);
        } else {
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
        }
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

  const placeholderClass = getPlaceholderClass(id);

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      className={`relative w-full rounded-2xl overflow-hidden select-none transition-all duration-300 ${
        isLoaded ? '' : aspectRatioClassName
      } ${placeholderClass}`}
    >
      {/* The actual image with beautiful fade-in and subtle zoom effect, rendering uncropped in full natural height */}
      {loadedSrc && (
        <img
          src={loadedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onLoad={() => setIsLoaded(true)}
          className={`rounded-2xl block transition-all duration-300 ease-in-out ${
            isLoaded 
              ? 'opacity-100 relative w-full h-auto' 
              : 'opacity-0 absolute inset-0 w-full h-full object-cover'
          } ${className}`}
        />
      )}
    </div>
  );
}
