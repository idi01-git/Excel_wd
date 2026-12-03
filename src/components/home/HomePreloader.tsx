"use client";

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getOptimizedCardwallCoverUrl, getOptimizedCoverUrl } from '@/lib/image-optimization';
import type { BookData } from '@/components/sections/hardback/hardback-data';
import { preloadBookImage } from '@/components/sections/hardback/hardback-textures';

const FALLBACK_HERO_IMAGES = [
  'https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=420&h=666&fit=crop&auto=format&q=75',
  'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=420&h=666&fit=crop&auto=format&q=75',
  'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=420&h=666&fit=crop&auto=format&q=75',
  'https://images.unsplash.com/photo-1476275466078-4007374efbbe?w=420&h=666&fit=crop&auto=format&q=75',
  'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=420&h=666&fit=crop&auto=format&q=75',
];

interface HomePreloaderProps {
  heroCards?: any[];
  shelfBooks?: BookData[];
  onComplete?: () => void;
}

// Persist decoded hero images & session warm state across SPA route changes
const HERO_IMAGE_CACHE = new Map<string, HTMLImageElement>();
let hasWarmedSession = false;

function isHomeVisitedInTab(): boolean {
  return (
    hasWarmedSession ||
    (typeof window !== 'undefined' && Boolean((window as any).__excelsiorHomeVisited))
  );
}

function markHomeVisitedInTab() {
  hasWarmedSession = true;
  if (typeof window !== 'undefined') {
    (window as any).__excelsiorHomeVisited = true;
  }
}

function preloadImage(src: string): Promise<void> {
  const existing = HERO_IMAGE_CACHE.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    const done = async () => {
      try {
        if ('decode' in image) await image.decode();
      } catch {
        // Ignore decode errors
      }
      HERO_IMAGE_CACHE.set(src, image);
      resolve();
    };
    image.onload = done;
    image.onerror = () => resolve();
    image.src = src;
    if (image.complete && image.naturalWidth > 0) {
      void done();
    }
  });
}

export default function HomePreloader({ heroCards = [], shelfBooks, onComplete }: HomePreloaderProps) {
  const [visible, setVisible] = useState(() => !isHomeVisitedInTab());
  const [writingReady, setWritingReady] = useState(false);
  const completedRef = useRef(isHomeVisitedInTab());
  const reduce = useReducedMotion();

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    markHomeVisitedInTab();
    setVisible(false);
    onComplete?.();
  };

  useEffect(() => {
    // Returning to "/" via SPA navigation: assets are already in browser memory
    if (isHomeVisitedInTab()) {
      setVisible(false);
      onComplete?.();
      return;
    }

    let cancelled = false;

    const warmAssets = async () => {
      const heroImages = heroCards
        .map((card: any) => (card.image ? getOptimizedCardwallCoverUrl(card.image) : ''))
        .filter(Boolean)
        .slice(0, 6);
      const targets = heroImages.length > 0 ? heroImages : FALLBACK_HERO_IMAGES;

      const heroPromise = Promise.allSettled(targets.map(preloadImage));
      const chunkPromise = import('./Book3DCard').catch(() => {});

      const booksToWarm = (shelfBooks ?? []).slice(0, 5);
      const coverTargets = booksToWarm
        .map((book) => (book.coverImage ? getOptimizedCoverUrl(book.coverImage, 800) : ''))
        .filter(Boolean);
      const booksPromise =
        coverTargets.length > 0
          ? Promise.allSettled(coverTargets.map(preloadBookImage))
          : Promise.resolve();

      await Promise.all([heroPromise, chunkPromise, booksPromise]);
    };

    const runSequence = async () => {
      const fontWait =
        typeof document !== 'undefined' && 'fonts' in document
          ? Promise.race([
              document.fonts.ready,
              new Promise<void>((r) => globalThis.setTimeout(r, 350)),
            ])
          : Promise.resolve();

      await fontWait;
      if (cancelled) return;

      setWritingReady(true);

      const minAnimationMs = reduce ? 450 : 2250;
      const maxWaitMs = reduce ? 800 : 3500;

      const minTimer = new Promise<void>((r) => globalThis.setTimeout(r, minAnimationMs));
      const assetsOrTimeout = Promise.race([
        warmAssets().catch(() => {}),
        new Promise<void>((r) => globalThis.setTimeout(r, maxWaitMs)),
      ]);

      await Promise.all([minTimer, assetsOrTimeout]);
      if (!cancelled) finish();
    };

    void runSequence();

    return () => {
      cancelled = true;
    };
  }, [heroCards, shelfBooks, reduce]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="home-calligraphy-preloader"
          initial={{ y: 0, opacity: 1 }}
          exit={{
            y: '-100%',
            opacity: 0,
            transition: {
              y: { duration: 0.75, ease: [0.22, 1, 0.36, 1] },
              opacity: { delay: 0.2, duration: 0.55, ease: [0.22, 1, 0.36, 1] },
            },
          }}
          onClick={finish}
          role="status"
          aria-label="Appreciate Literature?"
          className="fixed inset-0 z-9999 flex cursor-pointer items-center justify-center bg-white px-6 text-[#141413] select-none"
        >
          <div className="relative flex flex-col items-center">
            {/* Calligraphic Handwriting Reveal with soft ink-nib mask & natural pen cadence */}
            <motion.p
              initial={
                reduce
                  ? { opacity: 0 }
                  : {
                    maskPosition: '100% 0%',
                    opacity: 0.96,
                    scale: 0.99,
                  }
              }
              animate={
                writingReady
                  ? reduce
                    ? { opacity: 1 }
                    : {
                      maskPosition: ['100% 0%', '55% 0%', '51% 0%', '0% 0%'],
                      opacity: 1,
                      scale: 1,
                    }
                  : undefined
              }
              transition={
                reduce
                  ? { duration: 0.3 }
                  : {
                    maskPosition: {
                      duration: 1.85,
                      times: [0, 0.44, 0.52, 1],
                      ease: 'easeInOut',
                    },
                    scale: { duration: 1.9, ease: [0.22, 1, 0.36, 1] },
                    opacity: { duration: 0.3 },
                  }
              }
              style={{
                fontFamily: 'var(--font-calligraphy), var(--font-playfair), cursive',
                ...(reduce
                  ? {}
                  : {
                    maskImage:
                      'linear-gradient(90deg, #000 0%, #000 42%, rgba(0,0,0,0.55) 48%, transparent 54%)',
                    WebkitMaskImage:
                      'linear-gradient(90deg, #000 0%, #000 42%, rgba(0,0,0,0.55) 48%, transparent 54%)',
                    maskSize: '250% 100%',
                    WebkitMaskSize: '250% 100%',
                    maskRepeat: 'no-repeat',
                    WebkitMaskRepeat: 'no-repeat',
                  }),
              }}
              className="whitespace-nowrap px-4 py-2 text-center text-[clamp(2.5rem,7.8vw,5.6rem)] font-normal leading-[1.15] tracking-normal text-[#141413]"
            >
              Appreciate Literature?
            </motion.p>

            {/* Delicate Fountain-Pen Flourish Underline */}
            {!reduce && (
              <svg
                viewBox="0 0 420 24"
                fill="none"
                aria-hidden
                className="-mt-1 h-4 w-[min(68vw,300px)] text-[#141413]/75"
              >
                <motion.path
                  d="M 8 15 C 95 4, 210 20, 325 11 C 362 8, 392 9, 412 13"
                  stroke="currentColor"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={
                    writingReady
                      ? { pathLength: 1, opacity: 1 }
                      : { pathLength: 0, opacity: 0 }
                  }
                  transition={{
                    pathLength: { delay: 1.05, duration: 0.8, ease: [0.42, 0, 0.2, 1] },
                    opacity: { delay: 1.05, duration: 0.2 },
                  }}
                />
              </svg>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
