import { API_BASE_URL } from '../config/api';
import { PHOTO_PATHS, photoHosts } from '../image-hosts';

// Helper function to convert image URLs to proxy endpoint for authentication
export const toProxyUrl = (imageUrl: string | null | undefined): string => {
  if (!imageUrl) return '';
  // If already a proxy URL, return as is
  if (imageUrl.includes('/api/proxy-image?url=')) return imageUrl;
  // If it's a Gallery path, convert to proxy
  if (imageUrl.startsWith('/Gallery/uploads/')) {
    const filename = imageUrl.split('/').pop();
    return `/api/proxy-image?url=${encodeURIComponent(`${API_BASE_URL}/api/gallery/image/${filename}`)}`;
  }
  // Gallery images are public and already have a same-origin rewrite in
  // next.config.ts. Keep the browser on the Vercel origin and let that rewrite
  // forward the request to Render. Sending this path through proxy-image can
  // accidentally prepend /backend-api twice in production.
  if (imageUrl.startsWith('/api/gallery/image/')) {
    return `/backend-api${imageUrl}`;
  }
  // This is already the browser-ready same-origin backend rewrite.
  if (imageUrl.startsWith('/backend-api/api/gallery/image/')) {
    return imageUrl;
  }
  if (imageUrl.startsWith('/backend-api/Gallery/')) {
    return imageUrl;
  }
  // Normalize absolute gallery URLs left by older records to the same-origin
  // rewrite so they share a CDN/browser cache key and avoid CORS.
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    try {
      const parsed = new URL(imageUrl);
      if (parsed.pathname.startsWith('/api/gallery/image/')) {
        return `/backend-api${parsed.pathname}`;
      }
    } catch {
      return imageUrl;
    }
  }
  // If it's already a full URL with the backend, convert to proxy
  if (imageUrl.startsWith(API_BASE_URL)) {
    return `/api/proxy-image?url=${encodeURIComponent(imageUrl)}`;
  }
  // Otherwise return as is (local public assets)
  return imageUrl;
};

// next/image throws on sources next.config.ts doesn't allow, so check before using it.
export const canOptimizeImage = (src: string): boolean => {
  if (src.includes('?')) return false;
  if (src.startsWith('https://')) {
    try {
      const { hostname, pathname } = new URL(src);
      return photoHosts(process.env.NEXT_PUBLIC_API_URL).includes(hostname)
        && PHOTO_PATHS.some((path) => pathname.startsWith(path));
    } catch {
      return false;
    }
  }
  return /^\/(Gallery|uploads|images|services|api\/gallery\/image|backend-api\/api\/gallery\/image)\//.test(src);
};

// Helper function to convert proxy URLs back to backend URLs for saving
export const fromProxyUrl = (imageUrl: string | null | undefined): string => {
  if (!imageUrl) return '';
  // If it's a proxy URL, extract the original URL
  if (imageUrl.includes('/api/proxy-image?url=')) {
    const urlParam = imageUrl.split('url=')[1];
    return decodeURIComponent(urlParam);
  }
  if (imageUrl.startsWith('/backend-api/api/gallery/image/')) {
    return imageUrl.replace('/backend-api', '');
  }
  if (imageUrl.startsWith('/backend-api/Gallery/')) {
    return imageUrl.replace('/backend-api', '');
  }
  // Otherwise return as is
  return imageUrl;
};
