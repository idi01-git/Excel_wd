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

export default function EditorsShelfClient({
  initialBooks,
}: {
  initialBooks: BookData[];
}) {
  // Pre-warm active backdrop and book cover images in parallel with the 3D scene chunk
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isDark =
      document.documentElement.classList.contains('dark') ||
      document.documentElement.getAttribute('data-theme') === 'dark';

    const bgImg = new Image();
    bgImg.src = isDark ? BG_IMAGE_DARK : BG_IMAGE_LIGHT;

    initialBooks.forEach((book) => {
      if (book.coverImage) {
        const img = new Image();
        if (book.coverImage.startsWith('http')) img.crossOrigin = 'anonymous';
        img.src = getOptimizedCoverUrl(book.coverImage, 800);
      }
    });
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
