/**
 * Dynamic API URL resolver helper.
 * On hosted web domains, this returns the relative path.
 * On mobile/Capacitor/localhost app builds, this dynamically points to the deployed Cloud Run server URL.
 */
import { Capacitor } from '@capacitor/core';

export function getApiUrl(path: string = ''): string {
  let baseUrl = import.meta.env.VITE_API_URL;
  
  if (!baseUrl && typeof window !== 'undefined') {
    if (!Capacitor.isNativePlatform()) {
      const origin = window.location.origin;
      if (origin && origin !== 'null') {
        baseUrl = origin;
      }
    }
  }

  if (!baseUrl) {
    baseUrl = "https://api.sumora.vedoworld.in";
  }

  baseUrl = baseUrl.replace(/\/$/, '');
  if (!path) return baseUrl;
  
  const finalUrl = `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
  return finalUrl;
}
