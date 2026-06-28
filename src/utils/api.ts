/**
 * Dynamic API URL resolver helper.
 * On hosted web domains, this returns the relative path.
 * On mobile/Capacitor/localhost app builds, this dynamically points to the deployed Cloud Run server URL.
 */
export function getApiUrl(path: string): string {
  // If a custom API URL is explicitly configured, ALWAYS respect it first (for both web and mobile/APK)
  if (import.meta.env.VITE_API_URL) {
    const baseUrl = import.meta.env.VITE_API_URL.replace(/\/$/, '');
    return `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
  }

  // Check if we are running in a WebView/APK (Capacitor) or locally on mobile
  const isAndroidOrLocal = 
    (window as any).Capacitor || 
    window.location.origin.includes('localhost') || 
    window.location.origin.includes('127.0.0.1') || 
    window.location.origin.includes('capacitor://');

  // If we are running on a custom domain (e.g. hora.vedoworld.in) and NOT on the Cloud Run preview domain,
  // we must route API requests to the Cloud Run backend server since custom hostings only serve static client files.
  const isCustomDomain = 
    !window.location.hostname.endsWith('.run.app') && 
    !window.location.hostname.endsWith('.webcontainer.io') && 
    window.location.hostname !== 'localhost' && 
    window.location.hostname !== '127.0.0.1';

  if (isAndroidOrLocal || isCustomDomain) {
    // Fallback to the current deployed public pre-production/shared server's URL in AI Studio to bypass private preview authentication
    const serverUrl = "https://ais-pre-x2lza6kwhtkp7u3w5ay3by-639646888966.asia-east1.run.app".replace(/\/$/, '');
    return `${serverUrl}${path.startsWith('/') ? path : '/' + path}`;
  }

  // Otherwise, use relative path (works natively in web preview)
  return path;
}
