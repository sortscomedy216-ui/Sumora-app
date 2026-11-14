/**
 * Cloudinary Thumbnail URL Generator
 * Automatically inserts optimization & resize parameters (w_500, c_limit, q_auto, f_auto)
 * if it is a Cloudinary URL, or returns original URL safely.
 */
export function getCloudinaryThumbnailUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (typeof url === 'string' && url.includes('cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/w_500,c_limit,q_auto,f_auto/');
  }
  return url;
}
