/**
 * Helper to dynamically generate a Cloudinary thumbnail URL from an original image URL.
 * Uses w_300,q_auto,f_auto Cloudinary URL transformations.
 * If the URL is not a Cloudinary URL, it returns the original URL.
 */
export function getCloudinaryThumbnailUrl(url: string | null | undefined): string {
  if (!url) return '';
  
  if (url.includes('res.cloudinary.com')) {
    if (url.includes('/image/upload/')) {
      return url.replace('/image/upload/', '/image/upload/w_300,q_auto,f_auto/');
    }
  }
  
  if (url.includes('images.unsplash.com')) {
    // Replace width parameters with 300 for a lightweight thumbnail, and reduce quality for optimization
    return url.replace(/w=\d+/, 'w=300').replace(/q=\d+/, 'q=60');
  }
  
  return url;
}
