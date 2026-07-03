/**
 * Dynamic API URL resolver helper.
 * On hosted web domains, this returns the relative path.
 * On mobile/Capacitor/localhost app builds, this dynamically points to the deployed Cloud Run server URL.
 */
import { Capacitor } from '@capacitor/core';

export function getApiUrl(path: string = ''): string {
  let baseUrl = import.meta.env.VITE_API_URL || "https://api.sumora.vedoworld.in";
  
  if (typeof window !== 'undefined' && !import.meta.env.VITE_API_URL) {
    if (!Capacitor.isNativePlatform()) {
      const origin = window.location.origin;
      // If running in AI Studio preview or local dev, use the current origin
      if (origin.includes('run.app') || origin.includes('localhost')) {
        baseUrl = origin;
      }
    }
  }

  baseUrl = baseUrl.replace(/\/$/, '');
  if (!path) return baseUrl;
  
  const finalUrl = `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
  return finalUrl;
}
