/**
 * Dynamic API URL resolver helper.
 * On hosted web domains, this returns the relative path.
 * On mobile/Capacitor/localhost app builds, this dynamically points to the deployed Cloud Run server URL.
 */
import { Capacitor } from '@capacitor/core';

export function getApiUrl(path: string = ''): string {
  let baseUrl = "https://api.sumora.vedoworld.in";
  
  if (typeof window !== 'undefined') {
    if (!Capacitor.isNativePlatform()) {
      // In web browser, use relative path so it points to the same host
      baseUrl = window.location.origin;
    }
  }

  baseUrl = baseUrl.replace(/\/$/, '');
  if (!path) return baseUrl;
  return `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
}
