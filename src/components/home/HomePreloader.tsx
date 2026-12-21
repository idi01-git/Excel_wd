"use client";

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getOptimizedCardwallCoverUrl } from '@/lib/image-optimization';
import { Handwriting } from './Handwriting';
import { preloadHeroImage } from '@/lib/cardwall-events';

const FALLBACK_HERO_IMAGES = [
  'https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=420&h=666&fit=crop&auto=format&q=75',
  'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=420&h=666&fit=crop&auto=format&q=75',
  'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=420&h=666&fit=crop&auto=format&q=75',
  'https://images.unsplash.com/photo-1476275466078-4007374efbbe?w=420&h=666&fit=crop&auto=format&q=75',
  'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=420&h=666&fit=crop&auto=format&q=75',
];

interface HomePreloaderProps {
  heroCards?: any[];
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

export default function HomePreloader({ heroCards = [], onComplete }: HomePreloaderProps) {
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

    const warmHeroAssets = async () => {
      const heroImages = heroCards
        .map((card: any) => (card.image ? getOptimizedCardwallCoverUrl(card.image) : ''))
        .filter(Boolean)
        .slice(0, 6);
      const targets = heroImages.length > 0 ? heroImages : FALLBACK_HERO_IMAGES;

      // Shelf covers are warmed after the entrance or on approach by LibraryShelf.
      await Promise.allSettled(targets.map(preloadHeroImage));
    };

    const runSequence = async () => {
      const heroReady = warmHeroAssets().catch(() => {});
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
        heroReady,
        new Promise<void>((r) => globalThis.setTimeout(r, maxWaitMs)),
      ]);

      await Promise.all([minTimer, assetsOrTimeout]);
      if (!cancelled) finish();
    };

    void runSequence();

    return () => {
      cancelled = true;
    };
  }, [heroCards, reduce]);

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
            <Handwriting ready={writingReady} reduce={!!reduce} />

            {/* Delicate Fountain-Pen Flourish Underline */}
            {!reduce && (
              <svg
                viewBox="8 0 404 24" preserveAspectRatio="none"
                fill="none"
                aria-hidden
                className="-mt-1 h-4 w-[98.5%] text-[#141413]/75"
              >
                <motion.path
                  d="M 8 15 C 95 4, 210 20, 325 11 C 362 8, 392 9, 412 13"
                  stroke="currentColor"
                  strokeWidth="1.35" vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={
                    writingReady
                      ? { pathLength: 1, opacity: 1 }
                      : { pathLength: 0, opacity: 0 }
                  }
                  transition={{
                    pathLength: { delay: 1.8, duration: 0.28, ease: [0.42, 0, 0.2, 1] },
                    opacity: { delay: 1.8, duration: 0.08 },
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
