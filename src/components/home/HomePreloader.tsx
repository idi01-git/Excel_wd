"use client";

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getOptimizedCardwallCoverUrl, getOptimizedCoverUrl } from '@/lib/image-optimization';
import type { BookData } from '@/components/sections/hardback/hardback-data';
import { onCardwallSettled, preloadHeroImage } from '@/lib/cardwall-events';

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

// Persist session warm state across SPA route changes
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

export default function HomePreloader({ heroCards = [], shelfBooks, onComplete }: HomePreloaderProps) {
  const [visible, setVisible] = useState(() => !isHomeVisitedInTab());
  const [writingReady, setWritingReady] = useState(false);
  const completedRef = useRef(isHomeVisitedInTab());
  const handoffTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reduce = useReducedMotion();

  useEffect(() => {
    return () => {
      if (handoffTimerRef.current !== undefined) {
        globalThis.clearTimeout(handoffTimerRef.current);
      }
    };
  }, []);

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      markHomeVisitedInTab();
      setVisible(false);
      // On desktop, warm Book3DCard chunk as the curtain begins lifting;
      // on mobile, defer until onCardwallSettled so Three.js parsing never stutters the flight.
      if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        void import('./Book3DCard').catch(() => {});
      }

    // Let the white curtain lift ~60% before launching the helical flight
    // so both full-screen GPU animations never compete at peak velocity.
    if (reduce) {
      onComplete?.();
    } else {
      handoffTimerRef.current = globalThis.setTimeout(() => {
        onComplete?.();
      }, 350);
    }
  };

  useEffect(() => {
    // Returning to "/" via SPA navigation: assets are already in browser memory
    if (isHomeVisitedInTab()) {
      setVisible(false);
      onComplete?.();
      return;
    }

    let cancelled = false;

    // On desktop, warm Three.js + shelf book covers once the Cardwall entrance settles;
    // on mobile, skip eager Three.js JS parsing so scrolling into ManifestoStrip stays instant
    // (LibraryShelf lazy-loads Book3DCard when the shelf actually approaches view).
    const cancelSettled = onCardwallSettled(() => {
      if (cancelled) return;
      if (typeof window !== 'undefined' && window.innerWidth < 768) return;
      void import('./Book3DCard').catch(() => {});

      const booksToWarm = (shelfBooks ?? []).slice(0, 5);
      const coverTargets = booksToWarm
        .map((book) => (book.coverImage ? getOptimizedCoverUrl(book.coverImage, 800) : ''))
        .filter(Boolean);

      if (coverTargets.length > 0) {
        void import('@/components/sections/hardback/hardback-textures')
          .then(({ preloadBookImage }) =>
            Promise.allSettled(coverTargets.map(preloadBookImage))
          )
          .catch(() => {});
      }
    }, 5500);

    const warmHeroAssets = async () => {
      const heroImages = heroCards
        .map((card: any) => (card.image ? getOptimizedCardwallCoverUrl(card.image) : ''))
        .filter(Boolean)
        .slice(0, 6);
      const targets = heroImages.length > 0 ? heroImages : FALLBACK_HERO_IMAGES;

      // Also warm the 5 book cover URLs over the network (without importing Three.js)
      // so if the user scrolls down early, the cover images are already in browser cache.
      const bookCoverTargets = (shelfBooks ?? [])
        .slice(0, 5)
        .map((book) => (book.coverImage ? getOptimizedCoverUrl(book.coverImage, 800) : ''))
        .filter(Boolean);

      await Promise.allSettled([
        ...targets.map(preloadHeroImage),
        ...bookCoverTargets.map((src) => preloadHeroImage(src)),
      ]);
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

      // Let initial hydration commit settle cleanly before starting frame 1
      await new Promise<void>((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r()))
      );
      if (cancelled) return;

      setWritingReady(true);

      const minAnimationMs = reduce ? 450 : 2100;
      const maxWaitMs = reduce ? 800 : 3200;

      const minTimer = new Promise<void>((r) => globalThis.setTimeout(r, minAnimationMs));
      const assetsOrTimeout = Promise.race([
        warmHeroAssets().catch(() => { }),
        new Promise<void>((r) => globalThis.setTimeout(r, maxWaitMs)),
      ]);

      await Promise.all([minTimer, assetsOrTimeout]);
      if (!cancelled) finish();
    };

    void runSequence();

    return () => {
      cancelled = true;
      cancelSettled();
    };
  }, [heroCards, shelfBooks, reduce]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="home-calligraphy-preloader"
          initial={{ y: 0 }}
          exit={{
            y: '-100%',
            transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
          }}
          onClick={finish}
          role="status"
          aria-label="Appreciate Literature?"
          style={{ willChange: 'transform' }}
          className="fixed inset-0 z-9999 flex cursor-pointer items-center justify-center bg-white px-6 text-[#141413] select-none"
        >
          <div className="relative flex flex-col items-center">
            {/* Calligraphic Handwriting Reveal using a GPU-only transform curtain */}
            <div className="relative overflow-hidden">
              <motion.p
                initial={reduce ? { opacity: 0 } : { opacity: 0.98, scale: 0.99 }}
                animate={
                  writingReady
                    ? reduce
                      ? { opacity: 1 }
                      : { opacity: 1, scale: 1 }
                    : undefined
                }
                transition={
                  reduce
                    ? { duration: 0.3 }
                    : {
                      scale: { duration: 1.85, ease: [0.22, 1, 0.36, 1] },
                      opacity: { duration: 0.25 },
                    }
                }
                style={{
                  fontFamily: 'var(--font-calligraphy), var(--font-playfair), cursive',
                  willChange: 'transform',
                }}
                className="whitespace-nowrap px-4 py-2 text-center text-[clamp(2.5rem,7.8vw,5.6rem)] font-normal leading-[1.15] tracking-normal text-[#141413]"
              >
                Appreciate Literature?
              </motion.p>

              {!reduce && (
                <motion.div
                  aria-hidden
                  initial={{ x: '0%' }}
                  animate={
                    writingReady
                      ? { x: ['0%', '44%', '48%', '100%'] }
                      : { x: '0%' }
                  }
                  transition={{
                    duration: 1.85,
                    times: [0, 0.44, 0.52, 1],
                    ease: 'easeInOut',
                  }}
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.55) 5%, #ffffff 12%, #ffffff 100%)',
                    willChange: 'transform',
                  }}
                  className="pointer-events-none absolute inset-y-0 -left-[18%] w-[124%]"
                />
              )}
            </div>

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
