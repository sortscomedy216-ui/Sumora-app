/**
 * Dynamic API URL resolver helper.
 * On hosted web domains, this returns the relative path.
 * On mobile/Capacitor/localhost app builds, this dynamically points to the deployed Cloud Run server URL.
 */
export function getApiUrl(path: string): string {
  // 1. Check if there is a custom API URL stored in localStorage
  try {
    const customUrl = localStorage.getItem('sumora_custom_api_url');
    if (customUrl) {
      const baseUrl = customUrl.replace(/\/$/, '');
      return `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
    }
  } catch (err) {
    console.error("[getApiUrl] localStorage access failed:", err);
  }

  // 2. If a custom API URL is explicitly configured via environment, respect it first
  if (import.meta.env.VITE_API_URL) {
    const baseUrl = import.meta.env.VITE_API_URL.replace(/\/$/, '');
    return `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
  }

  // Check if we are running in a WebView/APK (Capacitor) specifically
  const isCapacitorNative = 
    (window as any).Capacitor || 
    window.location.origin.includes('capacitor://');

  // 3. If running in Capacitor (Android APK), we must use an absolute server URL.
  if (isCapacitorNative) {
    // Fallback to the current deployed public pre-production/shared server's URL in AI Studio
    const serverUrl = "https://ais-pre-x2lza6kwhtkp7u3w5ay3by-639646888966.asia-east1.run.app".replace(/\/$/, '');
    return `${serverUrl}${path.startsWith('/') ? path : '/' + path}`;
  }

  // 4. In all web browser environments (including Render, local development, and AI Studio preview),
  // always use relative routing. This avoids CORS, works out of the box, and ensures flawless production deployments!
  return path;
}
