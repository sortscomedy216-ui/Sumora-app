/**
 * Dynamic API URL resolver helper.
 * - In AI Studio Preview / Local Dev: uses AI Studio's local port 3000 backend.
 * - On Render / Production Web: uses same-origin HTTPS host or validated HTTPS VITE_API_URL.
 * - On Android Capacitor APK: uses validated HTTPS VITE_API_URL or ORIGINAL_PRODUCTION_BACKEND.
 */
import { Capacitor } from '@capacitor/core';

export const ORIGINAL_PRODUCTION_BACKEND = 'https://sumora-app.onrender.com';

function isTrustedRemoteApiUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'sumora.vedoworld.in' ||
      host.endsWith('.vedoworld.in') ||
      host.endsWith('.onrender.com') ||
      host.endsWith('.run.app')
    );
  } catch {
    return false;
  }
}

/**
 * Checks if the app is currently running inside Google AI Studio preview or local dev environment.
 */
export function isAiStudioPreview(): boolean {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) return false;
  const origin = window.location.origin || '';
  if (origin.startsWith('capacitor://') || origin.startsWith('ionic://')) return false;

  const hostname = window.location.hostname || '';
  return (
    hostname.includes('run.app') ||
    hostname.includes('google.com') ||
    hostname.includes('aistudio') ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    window.location.port === '3000'
  );
}

export function getApiUrl(path: string = ''): string {
  // 1. AI Studio preview & local backend
  if (isAiStudioPreview()) {
    if (!path) return '';
    return path.startsWith('/') ? path : '/' + path;
  }

  // 2. Explicit build-time HTTPS API URL (e.g., Android APK / external web builds)
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim() !== '') {
    const cleanEnvUrl = envUrl.trim().replace(/\/$/, '');
    if (isTrustedRemoteApiUrl(cleanEnvUrl)) {
      if (!path) return cleanEnvUrl;
      return `${cleanEnvUrl}${path.startsWith('/') ? path : '/' + path}`;
    }
  }

  // 3. Same-origin co-located full-stack production server (Render / custom host)
  if (typeof window !== 'undefined' && !Capacitor.isNativePlatform()) {
    const origin = window.location.origin;
    if (
      origin &&
      origin !== 'null' &&
      (origin.includes('onrender.com') ||
        origin.includes('vedoworld.in') ||
        origin.includes('railway.app'))
    ) {
      if (!path) return origin;
      return `${origin}${path.startsWith('/') ? path : '/' + path}`;
    }
  }

  // 4. Default production HTTPS backend
  const backend = ORIGINAL_PRODUCTION_BACKEND.replace(/\/$/, '');
  if (!path) return backend;
  return `${backend}${path.startsWith('/') ? path : '/' + path}`;
}
