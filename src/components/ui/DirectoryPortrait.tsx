'use client';

import { useState } from 'react';
import { motion, type MotionValue } from 'motion/react';
import { getDirectoryPortraitSources } from '@/lib/image-optimization';

interface DirectoryPortraitProps {
  url?: string | null;
  alt: string;
  fallbackName?: string;
  imgZoom: MotionValue<number>;
  priority?: boolean;
  className?: string;
}

/**
 * Shared 4:4.3 directory portrait that caps mobile downloads at 640px while
 * guaranteeing 800px-1080px clarity on desktop screens.
 */
export function DirectoryPortrait({
  url,
  alt,
  fallbackName,
  imgZoom,
  priority = false,
  className = 'w-full h-full object-cover grayscale group-hover:grayscale-0 transition-[filter] duration-500',
}: DirectoryPortraitProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const sources = getDirectoryPortraitSources(url, fallbackName || alt);
  const useFallback = failedUrl !== null && failedUrl === (url || '');

  if (useFallback) {
    return (
      <motion.div style={{ scale: imgZoom }} className="w-full h-full origin-center">
        <img
          src={sources.fallbackSrc}
          alt={alt}
          width={800}
          height={860}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          className={className}
        />
      </motion.div>
    );
  }

  return (
    <motion.div style={{ scale: imgZoom }} className="w-full h-full origin-center">
      <picture className="block w-full h-full">
        {sources.isCloudinary && (
          <source
            media="(max-width: 639px)"
            srcSet={sources.mobileSrcSet}
            sizes="92vw"
          />
        )}
        <img
          src={sources.src}
          srcSet={sources.isCloudinary ? sources.desktopSrcSet : undefined}
          sizes={
            sources.isCloudinary
              ? '(max-width: 1023px) 46vw, (max-width: 1279px) 31vw, 24vw'
              : undefined
          }
          alt={alt}
          width={800}
          height={860}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          onError={() => setFailedUrl(url || '')}
          className={className}
        />
      </picture>
    </motion.div>
  );
}
