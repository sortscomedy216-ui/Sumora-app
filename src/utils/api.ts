/**
 * Dynamic API URL resolver helper.
 * On hosted web domains, this returns the relative path.
 * On mobile/Capacitor/localhost app builds, this dynamically points to the deployed Cloud Run server URL.
 */
export function getApiUrl(path: string): string {
  // Check if we are running in a WebView/APK (Capacitor) or locally on mobile
  const isAndroidOrLocal = 
    (window as any).Capacitor || 
    window.location.origin.includes('localhost') || 
    window.location.origin.includes('127.0.0.1') || 
    window.location.origin.includes('capacitor://');

  if (isAndroidOrLocal) {
    // If a custom API URL is provided in env, use it
    if (import.meta.env.VITE_API_URL) {
      const baseUrl = import.meta.env.VITE_API_URL.replace(/\/$/, '');
      return `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
    }
    // Fallback to the current deployed server's URL in AI Studio
    const serverUrl = "https://ais-dev-x2lza6kwhtkp7u3w5ay3by-639646888966.asia-east1.run.app".replace(/\/$/, '');
    return `${serverUrl}${path.startsWith('/') ? path : '/' + path}`;
  }

  // Otherwise, use relative path (works natively in web preview)
  return path;
}
