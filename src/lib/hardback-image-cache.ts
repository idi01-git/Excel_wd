// src/lib/hardback-image-cache.ts
// Lightweight, Three.js-free image preloader and cache shared between the
// initial /editors-shelf shell and the lazy-loaded 3D Hardback textures module.

import { RecentCache } from './shelf-performance';

export const BOOK_IMAGE_CACHE = new RecentCache<HTMLImageElement>(32);
const IN_FLIGHT_IMAGE_PROMISES = new Map<string, Promise<HTMLImageElement>>();

export function getShelfCoverTargetWidth(): number {
  return 800;
}

/**
 * Builds an array of book indices ordered outward from centerIndex
 */
export function getCenterOutOrder(length: number, centerIndex: number, limit = length): number[] {
  const clampedCenter = Math.max(0, Math.min(Math.max(0, length - 1), centerIndex));
  const order: number[] = [];
  if (length <= 0 || limit <= 0) return order;
  order.push(clampedCenter);
  for (let offset = 1; offset < length && order.length < limit; offset++) {
    if (clampedCenter + offset < length) order.push(clampedCenter + offset);
    if (order.length < limit && clampedCenter - offset >= 0) order.push(clampedCenter - offset);
  }
  return order;
}

/**
 * Preload an individual book image into in-memory cache (deduplicating concurrent requests)
 */
export function preloadBookImage(
  src: string,
  fetchPriority: 'high' | 'low' | 'auto' | number = 'auto'
): Promise<HTMLImageElement> {
  const resolvedPriority: 'high' | 'low' | 'auto' =
    typeof fetchPriority === 'string' ? fetchPriority : 'auto';
  if (BOOK_IMAGE_CACHE.has(src)) {
    const cached = BOOK_IMAGE_CACHE.get(src)!;
    if (cached.complete && cached.naturalWidth > 0) {
      return Promise.resolve(cached);
    }
  }

  const inFlight = IN_FLIGHT_IMAGE_PROMISES.get(src);
  if (inFlight) {
    return inFlight;
  }

  const promise = new Promise<HTMLImageElement>((resolve) => {
    const img = new Image();
    if ('fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = resolvedPriority;
    }
    if (src.startsWith('http://') || src.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.decoding = "async";
    let settled = false;
    const onDone = async () => {
      if (settled) return;
      settled = true;
      try {
        if ('decode' in img) {
          await img.decode();
        }
      } catch {
        // Ignore decode failures (older browser / progressive stream)
      }
      BOOK_IMAGE_CACHE.set(src, img);
      IN_FLIGHT_IMAGE_PROMISES.delete(src);
      resolve(img);
    };
    img.onload = onDone;
    img.onerror = () => {
      if (settled) return;
      settled = true;
      IN_FLIGHT_IMAGE_PROMISES.delete(src);
      resolve(img);
    };
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      onDone();
    }
  });

  IN_FLIGHT_IMAGE_PROMISES.set(src, promise);
  return promise;
}
