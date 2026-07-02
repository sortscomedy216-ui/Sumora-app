/**
 * Dynamic API URL resolver helper.
 * On hosted web domains, this returns the relative path.
 * On mobile/Capacitor/localhost app builds, this dynamically points to the deployed Cloud Run server URL.
 */
import { Capacitor } from '@capacitor/core';

export function getApiUrl(path: string = ''): string {
  let baseUrl = "https://api.sumora.vedoworld.in";
  
  if (typeof window !== 'undefined') {
    // If we are in a browser environment (not native Android/iOS), use the current origin.
    // This correctly handles AI Studio preview URLs.
    if (!Capacitor.isNativePlatform()) {
      baseUrl = window.location.origin;
    }
  }

  baseUrl = baseUrl.replace(/\/$/, '');
  if (!path) return baseUrl;
  
  const finalUrl = `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
  return finalUrl;
}
