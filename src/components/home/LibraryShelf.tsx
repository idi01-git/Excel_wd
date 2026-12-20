'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { BOOKS, BookData } from '@/components/sections/hardback/hardback-data';
import { getOptimizedCoverUrl } from '@/lib/image-optimization';
import { onCardwallSettled } from '@/lib/cardwall-events';
import { canRenderShelf, snapshotKey, remoteSnapshot, localSnapshots, detectRenderQuality } from '@/lib/shelf-performance';

// Dynamically load the single shared 3D Book Shelf Canvas (1 WebGL context for all 5 books).
const BookShelfCanvas = dynamic(
  () => import('./Book3DCard').then((mod) => mod.BookShelfCanvas),
  {
    ssr: false,
    loading: () => null,
  }
);

const DEFAULT_SHELF_SCROLL = 1450;

export default function LibraryShelf({
  initialBooks,
  initialSnapshots,
  initialLibraryCount,
}: {
  initialBooks?: BookData[];
  initialSnapshots?: Record<string, string>;
  initialLibraryCount?: number;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [maxX, setMaxX] = useState<number>(DEFAULT_SHELF_SCROLL);
  const [totalLibraryCount, setTotalLibraryCount] = useState<number>(initialLibraryCount ?? 62);
  const [totalPicksCount, setTotalPicksCount] = useState<number>(initialBooks ? initialBooks.length : BOOKS.length);
  const [featuredBooks, setFeaturedBooks] = useState<BookData[]>(() =>
    initialBooks && initialBooks.length > 0 ? initialBooks.slice(0, 5) : BOOKS.slice(0, 5)
  );
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [mobileFocusedIndex, setMobileFocusedIndex] = useState<number | null>(null);
  const [isOutroHovered, setIsOutroHovered] = useState(false);
  // Single shared WebGL context mounted once the shelf approaches view or browser is idle.
  const [canvasMounted, setCanvasMounted] = useState(false);
  const [webglReady, setWebglReady] = useState(false);
  // WebGL render loop is parked whenever the shelf is off-screen.
  const [shelfActive, setShelfActive] = useState(false);
  const decodedSnapshots = useRef(new Set<string>());
  const [quality, setQuality] = useState<ReturnType<typeof detectRenderQuality> | null>(null);

  useEffect(() => {
    const update = () => setQuality(detectRenderQuality());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);


  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    let ready = false;
    let cardwallDone = false;
    let inRange = false;

    const preloadCovers = () => {
      void import('@/components/sections/hardback/hardback-textures')
        .then(({ preloadBookImage }) => {
          featuredBooks.forEach((book) => {
            if (book.coverImage) {
              void preloadBookImage(getOptimizedCoverUrl(book.coverImage, 800));
            }
          });
        })
        .catch(() => { });
    };

    const activateNow = () => {
      if (ready) return;
      ready = true;
      preloadCovers();
      setCanvasMounted(true);
    };

    const tryActivate = () => {
      if (ready || !cardwallDone || !inRange) return;
      activateNow();
    };

    // Never parse Three.js, compile WebGL shaders, or decode shelf covers
    // while the preloader or Hero Cardwall entrance is animating — UNLESS the
    // user actively scrolls down to this section early.
    const cancelSettled = onCardwallSettled(() => {
      cardwallDone = true;
      tryActivate();
    }, 5500);

    const mobileViewport = window.innerWidth < 768;

    // If user starts scrolling down past the hero (scrollY > 40) on desktop,
    // mount immediately; on mobile keep WebGL dormant until near the shelf so
    // scrolling Manifesto/Events stays 120Hz while static snapshots hold the view.
    const onScrollEarly = () => {
      if (window.scrollY > 40) {
        activateNow();
        window.removeEventListener('scroll', onScrollEarly);
      }
    };
    if (!mobileViewport) {
      window.addEventListener('scroll', onScrollEarly, { passive: true });
    }

    const urgentObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          activateNow();
          urgentObserver.disconnect();
        }
      },
      { rootMargin: mobileViewport ? '250px 0px 250px 0px' : '60% 0px 60% 0px' }
    );
    urgentObserver.observe(section);

    let mountObserver: IntersectionObserver | undefined;
    let idleId: number | undefined;
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;

    if (!mobileViewport) {
      mountObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            inRange = true;
            tryActivate();
            mountObserver?.disconnect();
          }
        },
        { rootMargin: '200% 0px 200% 0px' }
      );
      mountObserver.observe(section);

      // Warm during idle time once Cardwall has settled
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(
          () => {
            inRange = true;
            tryActivate();
          },
          { timeout: 2000 }
        );
      } else {
        fallbackTimer = globalThis.setTimeout(() => {
          inRange = true;
          tryActivate();
        }, 1200);
      }
    }

    let nearby = false;
    const updateActivity = () => setShelfActive(canRenderShelf(nearby, document.hidden));
    document.addEventListener('visibilitychange', updateActivity);
    const activeObserver = new IntersectionObserver(
      ([entry]) => {
        nearby = entry.isIntersecting;
        updateActivity();
      },
      { rootMargin: '25% 0px 25% 0px' }
    );
    activeObserver.observe(section);

    return () => {
      cancelSettled();
      if (!mobileViewport) {
        window.removeEventListener('scroll', onScrollEarly);
      }
      urgentObserver.disconnect();
      mountObserver?.disconnect();
      activeObserver.disconnect();
      document.removeEventListener('visibilitychange', updateActivity);
      if (idleId !== undefined && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (fallbackTimer !== undefined) {
        globalThis.clearTimeout(fallbackTimer);
      }
    };
  }, [featuredBooks]);
  // Fetch dynamic library volume count and picks count only if not provided by server
  useEffect(() => {
    if (initialBooks && initialBooks.length > 0 && initialLibraryCount !== undefined) return;
    let isMounted = true;
    fetch('/api/library?limit=1')
      .then((res) => res.json())
      .then((data) => {
        if (!isMounted) return;
        if (data.success && typeof data.pagination?.total === 'number') {
          setTotalLibraryCount(data.pagination.total);
        } else if (data.success && typeof data.total === 'number') {
          setTotalLibraryCount(data.total);
        }
      })
      .catch(() => { });

    if (!initialBooks || initialBooks.length === 0) {
      fetch('/api/editors-shelf')
        .then((res) => res.json())
        .then((data) => {
          if (!isMounted) return;
          if (data.success && Array.isArray(data.items) && data.items.length > 0) {
            setTotalPicksCount(data.items.length);
            setFeaturedBooks(data.items.slice(0, 5));
          }
        })
        .catch(() => { });
    }

    return () => {
      isMounted = false;
    };
  }, [initialBooks, initialLibraryCount]);

  const isMobileView = quality !== null && quality !== 'desktop';

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 280,
    damping: 42,
    mass: 0.45,
  });

  // On mobile, track finger scroll 1:1 without double-smoothing spring lag.
  const x = useTransform(isMobileView ? scrollYProgress : smooth, [0, 1], [0, -maxX]);
  const barScale = useTransform(scrollYProgress, [0, 1], [0, 1]);

  useEffect(() => {
    let rafId: number;

    const measure = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (!trackRef.current) return;
        const totalWidth = trackRef.current.scrollWidth;
        const viewportWidth = window.innerWidth;
        const newMax = Math.max(0, totalWidth - viewportWidth);
        setMaxX(newMax);
      });
    };

    measure();

    const resizeObserver = new ResizeObserver(() => {
      measure();
    });

    if (trackRef.current) {
      resizeObserver.observe(trackRef.current);
    }
    window.addEventListener('resize', measure);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const libraryCountDisplay = totalLibraryCount ? `${totalLibraryCount}+` : '200+';

  const snapshotUrls = featuredBooks.map((book, i) =>
    (quality && localSnapshots.get(snapshotKey(book, i, quality))) ||
    remoteSnapshot(book, i, initialSnapshots)
  );
  const hasAnySnapshot = snapshotUrls.some(Boolean);

  return (
    <section
      ref={sectionRef}
      suppressHydrationWarning
      className="relative border-t border-border bg-background"
      style={{ height: `calc(100vh + ${maxX}px)` }}
    >
      <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden">
        {/* Ambient background glow */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 60% 40% at 50% 60%, color-mix(in oklab, var(--foreground) 6%, transparent) 0%, transparent 70%)',
          }}
        />

        {/* Single shared WebGL Canvas for all 5 3D books — sits above the
            cached 2D snapshot layer (z-20 vs z-10) so when WebGL paints at
            full opacity: 1 it seamlessly covers the identical snapshot with
            zero alpha dip, while pointer-events-none keeps links clickable. */}
        {canvasMounted && (
          <div
            className={`pointer-events-none absolute inset-0 z-20 ${
              !hasAnySnapshot || webglReady ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <BookShelfCanvas
              books={featuredBooks}
              slotRefs={slotRefs}
              hoveredIndex={hoveredIndex}
              scrollX={x}
              paused={!shelfActive}
              decodedSnapshots={decodedSnapshots}
              renderQuality={quality ?? 'desktop'}
              onMobileFocusChange={setMobileFocusedIndex}
              onWebGLReady={() => setWebglReady(true)}
            />
          </div>
        )}

        {/* Horizontal scroll track */}
        <motion.div
          ref={trackRef}
          style={{ x }}
          className="relative z-10 flex w-max items-center gap-8 pl-6 pr-6 will-change-transform md:gap-12 md:pl-12 md:pr-10"
        >
          {/* Intro panel */}
          <div className="relative z-20 w-[86vw] shrink-0 sm:w-[65vw] md:w-[44vw] lg:w-[36vw] flex flex-col justify-center pr-2 sm:pr-4">
            <h2 className="font-display text-[clamp(2.5rem,5.5vw,5rem)] font-medium leading-[0.95] tracking-[-0.03em] text-foreground">
              The society
              <br />
              <em className="font-normal italic">library.</em>
            </h2>
            <p className="mt-4 sm:mt-6 max-w-md text-[14px] sm:text-base leading-relaxed text-muted-foreground">
              A curated collection of verse, criticism, and enduring strategy.
              Explore the clothbound volumes on the Editor’s Shelf, check a
              spine’s whereabouts, or request a borrow from the physical library.
            </p>
            <div className="mt-6 sm:mt-8 flex flex-nowrap items-center gap-2.5 sm:gap-3.5">
              <motion.div
                whileHover={{ scale: 1.04, y: -1 }}
                whileTap={{ scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                className="shrink-0"
              >
                <Link
                  href="/editors-shelf"
                  className="group relative inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-foreground px-5 py-2.5 sm:px-6 sm:py-3 font-sans text-[13px] sm:text-sm font-medium tracking-normal text-background overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300"
                >
                  <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out bg-linear-to-r from-transparent via-white/20 dark:via-black/20 to-transparent pointer-events-none" />
                  <span className="relative z-10">
                    <span className="sm:hidden">Shelf</span>
                    <span className="hidden sm:inline">Editor’s Shelf</span>
                  </span>
                  <ArrowRight
                    size={12}
                    strokeWidth={1.85}
                    className="relative z-10 shrink-0 transition-transform duration-300 ease-out group-hover:translate-x-1"
                  />
                </Link>
              </motion.div>

              <motion.div
                whileHover={{ scale: 1.04, y: -1 }}
                whileTap={{ scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                className="shrink-0"
              >
                <Link
                  href="/community/library"
                  className="group relative inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-foreground/20 dark:border-foreground/25 bg-transparent px-5 py-2.5 sm:px-6 sm:py-3 font-sans text-[13px] sm:text-sm font-medium tracking-normal text-foreground transition-colors duration-200 hover:border-foreground/60 hover:bg-foreground/4"
                >
                  <span>
                    <span className="sm:hidden">Library</span>
                    <span className="hidden sm:inline">Explore Library</span>
                  </span>
                  <ArrowRight
                    size={12}
                    strokeWidth={1.75}
                    className="shrink-0 opacity-65 transition-all duration-300 ease-out group-hover:opacity-100 group-hover:translate-x-1"
                  />
                </Link>
              </motion.div>
            </div>
            <div className="mt-6 sm:mt-7 pt-4 border-t border-border/60 max-w-xs sm:max-w-sm">
              <p className="whitespace-nowrap font-mono text-[9.5px] sm:text-[10px] uppercase tracking-[0.16em] sm:tracking-[0.22em] text-muted-foreground">
                {totalLibraryCount} Books in Library · {totalPicksCount} Excelsior’s Picks
              </p>
            </div>
          </div>

          {/* 5 Featured Books (Dynamic Top 5 from Editor's Shelf) rendered into
              the single shared WebGL canvas using each slot's bounding rect.
              Cached 3D snapshots show immediately on return visits until WebGL paints. */}
          {featuredBooks.map((book, i) => {
            const snapshotUrl = snapshotUrls[i];
            const desktopKey = snapshotKey(book, i);
            return (
              <div
                key={book.id || `feat-${i}`}
                ref={(el) => {
                  slotRefs.current[i] = el;
                }}
                className="group relative block h-117.5 w-75 shrink-0 md:h-130 md:w-82.5 select-none"
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex((prev) => (prev === i ? null : prev))}
              >
                <Link
                  href="/editors-shelf"
                  className="relative block w-full h-full"
                  aria-label={`${book.title} by ${book.author} — view 3D volume`}
                >
                  {snapshotUrl && !webglReady && (
                    <img
                      src={snapshotUrl}
                      onLoad={async ({ currentTarget: image }) => {
                        if (snapshotUrl !== initialSnapshots?.[desktopKey]) return;
                        try {
                          await image.decode();
                          if (image.naturalWidth && image.getAttribute('src') === snapshotUrl) {
                            decodedSnapshots.current.add(desktopKey);
                          }
                        } catch {
                          decodedSnapshots.current.delete(desktopKey);
                        }
                      }}
                      onError={({ currentTarget }) => {
                        decodedSnapshots.current.delete(desktopKey);
                        currentTarget.hidden = true;
                      }}
                      key={snapshotUrl}
                      alt=""
                      aria-hidden
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    />
                  )}
                  <div
                    aria-hidden
                    className={`absolute -bottom-5 left-1/2 h-8 w-[72%] -translate-x-1/2 rounded-[100%] bg-black/45 blur-xl transition-all duration-700 ease-out ${hoveredIndex === i || mobileFocusedIndex === i
                      ? 'scale-110 opacity-70 blur-2xl'
                      : 'scale-95 opacity-35'
                      }`}
                  />
                </Link>
              </div>
            );
          })}

          {/* Outro (Circular Arrow Button connecting to Library) */}
          <div className="flex w-[14vw] min-w-25 max-w-40 shrink-0 items-center justify-center pl-2 pr-4">
            <Link
              href="/community/library"
              onMouseEnter={() => setIsOutroHovered(true)}
              onMouseLeave={() => setIsOutroHovered(false)}
              className="relative block outline-none"
              aria-label="Explore more in library"
            >
              <motion.div
                animate={{ scale: isOutroHovered ? 1.12 : 1.0 }}
                whileTap={{ scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 340, damping: 22 }}
                className={`relative flex h-14 w-14 md:h-16 md:w-16 items-center justify-center rounded-full border transition-colors duration-300 shadow-sm hover:shadow-md cursor-pointer overflow-hidden ${isOutroHovered
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-background/90 text-foreground'
                  }`}
              >
                <motion.div
                  animate={{
                    rotate: isOutroHovered ? -45 : 0,
                    scale: isOutroHovered ? 1.15 : 1.0,
                    x: isOutroHovered ? 1 : 0,
                    y: isOutroHovered ? -1 : 0,
                  }}
                  transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                  className="flex items-center justify-center pointer-events-none"
                >
                  <ArrowRight size={30} strokeWidth={1.8} />
                </motion.div>
              </motion.div>
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
