// src/app/(main)/editors-shelf/EditorsShelfClient.tsx
'use client';

import { useEffect } from 'react';
import Hardback from '@/components/sections/hardback/Hardback';
import {
  BG_IMAGE_DARK,
  BG_IMAGE_LIGHT,
  type BookData,
} from '@/components/sections/hardback/hardback-data';
import { getOptimizedCoverUrl } from '@/lib/image-optimization';
import {
  getCenterOutOrder,
  getShelfCoverTargetWidth,
  preloadBookImage,
} from '@/lib/hardback-image-cache';

export default function EditorsShelfClient({
  initialBooks,
}: {
  initialBooks: BookData[];
}) {
  // Pre-warm active backdrop & book cover images from center outward (Three.js-free shell)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isDark =
      document.documentElement.classList.contains('dark') ||
      document.documentElement.getAttribute('data-theme') === 'dark';

    const bgImg = new Image();
    if ('fetchPriority' in bgImg) {
      (bgImg as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'high';
    }
    bgImg.src = isDark ? BG_IMAGE_DARK : BG_IMAGE_LIGHT;

    const targetWidth = getShelfCoverTargetWidth();
    const order = getCenterOutOrder(
      initialBooks.length,
      Math.floor(initialBooks.length / 2),
      3
    );
    for (let idx = 0; idx < order.length; idx++) {
      const book = initialBooks[order[idx]];
      if (book?.coverImage) {
        const priority = idx < 3 ? 'high' : 'low';
        void preloadBookImage(getOptimizedCoverUrl(book.coverImage, targetWidth), priority);
      }
    }
  }, [initialBooks]);

  // Lock ALL scroll on html + body while on the 3D shelf page
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    html.style.overflow = 'hidden';
    html.style.height = '100dvh';
    body.style.overflow = 'hidden';
    body.style.height = '100dvh';

    window.scrollTo(0, 0);

    return () => {
      html.style.overflow = '';
      html.style.height = '';
      body.style.overflow = '';
      body.style.height = '';
    };
  }, []);

  return <Hardback initialBooks={initialBooks} />;
}
