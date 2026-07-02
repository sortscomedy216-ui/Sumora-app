/**
 * Dynamic API URL resolver helper.
 * On hosted web domains, this returns the relative path.
 * On mobile/Capacitor/localhost app builds, this dynamically points to the deployed Cloud Run server URL.
 */
export function getApiUrl(path: string): string {
  const baseUrl = "https://api.sumora.vedoworld.in".replace(/\/$/, '');
  return `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
}
