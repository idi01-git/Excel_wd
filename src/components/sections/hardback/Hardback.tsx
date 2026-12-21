'use client';

import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import gsap from 'gsap';
import { motion } from 'motion/react';
import { useTheme } from 'next-themes';
import { ArrowUpRight, X } from 'lucide-react';
import {
  BOOKS,
  BookData,
  OPEN_DURATION,
  CLOSE_DURATION,
  WHEEL_PX_PER_SLIDE,
  SETTLE_IDLE_MS,
  DRAG_THRESHOLD_PX,
  BG_IMAGE_DARK,
  BG_IMAGE_LIGHT,
} from './hardback-data';
import dynamic from 'next/dynamic';

const HardbackScene = dynamic(
  () => import('./HardbackScene').then((mod) => mod.HardbackScene),
  {
    ssr: false,
    loading: () => null,
  }
);

type Mode = 'entering' | 'browsing' | 'opening' | 'open' | 'closing';

const clamp = (val: number, min: number, max: number) =>
  Math.max(min, Math.min(max, val));

const readDomDark = (): boolean => {
  if (typeof document === 'undefined') return false;
  const doc = document.documentElement;
  if (doc.classList.contains('dark') || doc.getAttribute('data-theme') === 'dark') return true;
  if (doc.classList.contains('light') || doc.getAttribute('data-theme') === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
};

export default function Hardback({
  initialBooks,
}: {
  initialBooks?: BookData[];
} = {}) {
  const { resolvedTheme } = useTheme();
  const sectionRef = useRef<HTMLElement>(null);
  const topChromeRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const subtitleRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);
  const buyPanelRef = useRef<HTMLElement>(null);
  const [isCtaHovered, setIsCtaHovered] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);

  const [domDark, setDomDark] = useState<boolean>(false);

  useEffect(() => {
    setHasMounted(true);
    const sync = () => setDomDark(readDomDark());
    sync();

    window.addEventListener('theme-change', sync);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });

    return () => {
      window.removeEventListener('theme-change', sync);
      observer.disconnect();
    };
  }, []);

  // Client-authoritative dark state once mounted (prevents dark->light flash on WebGL Canvas)
  const isDark = hasMounted
    ? resolvedTheme
      ? resolvedTheme === 'dark'
      : domDark
    : false;

  // ── Dynamic Books State from Database ────────────────────────────────────
  const [books, setBooks] = useState<BookData[]>(() => {
    if (initialBooks && initialBooks.length > 0) return initialBooks;
    return BOOKS;
  });

  useEffect(() => {
    if (initialBooks && initialBooks.length > 0) {
      setBooks(initialBooks);
      return;
    }

    let isMounted = true;
    fetch('/api/editors-shelf')
      .then((res) => res.json())
      .then((data) => {
        if (!isMounted) return;
        if (data.success && Array.isArray(data.items) && data.items.length > 0) {
          setBooks(data.items);
        }
      })
      .catch((err) => console.error('Failed to load shelf books:', err));
    return () => {
      isMounted = false;
    };
  }, [initialBooks]);

  // ── Mobile Responsive State ──────────────────────────────────────────────
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // ── Animation Refs & State ───────────────────────────────────────────────
  const [mode, setMode] = useState<Mode>('entering');
  const modeRef = useRef<Mode>(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const initialCenterIndex = Math.floor(books.length / 2);

  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const selectedIndexRef = useRef<number>(-1);

  const [activeIndex, setActiveIndex] = useState<number>(initialCenterIndex);
  const hoverIndexRef = useRef<number>(-1);

  const syncCursor = useCallback((pointer: boolean) => {
    const el = sectionRef.current;
    if (el) {
      el.style.cursor =
        pointer && modeRef.current === 'browsing' ? 'pointer' : 'default';
    }
  }, []);

  const positionRef = useRef<number>(initialCenterIndex);
  const targetRef = useRef<number>(initialCenterIndex);
  const velocityRef = useRef<number>(0);
  const enterProgressRef = useRef<number>(0);
  const openProgressRef = useRef<number>(0);
  const lastDragEndRef = useRef<number>(0);

  const [showPanel, setShowPanel] = useState<boolean>(false);
  const [sceneReady, setSceneReady] = useState<boolean>(false);
  const panelRevealTweenRef = useRef<gsap.core.Tween | null>(null);
  const requestSceneRenderRef = useRef<() => void>(() => {});

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  // When books change, re-align initial center if not browsing yet
  useEffect(() => {
    const center = Math.floor(books.length / 2);
    if (mode === 'entering') {
      positionRef.current = center;
      targetRef.current = center;
      setActiveIndex(center);
    }
  }, [books.length, mode]);

  // ── Entrance Animation (starts once 3D Canvas & all book meshes finish mounting; resumes cleanly without 0-flash in StrictMode) ──
  useEffect(() => {
    if (!sceneReady || modeRef.current !== 'entering') return;
    const remaining = Math.max(0.01, 1 - enterProgressRef.current);
    const tween = gsap.to(enterProgressRef, {
      current: 1,
      duration: 2.0 * remaining, // ENTRANCE_DURATION
      ease: 'none',
      onUpdate: () => {
        requestSceneRenderRef.current();
      },
      onComplete: () => {
        setMode('browsing');
        modeRef.current = 'browsing';
        requestSceneRenderRef.current();
      },
    });

    return () => {
      tween.kill();
    };
  }, [sceneReady]);

  // Warm the nearest spreads first, keeping the mobile working set small.
  useEffect(() => {
    if (!sceneReady || mode !== 'browsing' || !books || books.length === 0) return;
    let cancelled = false;
    let cancelIdle: (() => void) | null = null;
    import('./hardback-textures').then(({ warmInsideSpreadAssets }) => {
      if (!cancelled) {
        cancelIdle = warmInsideSpreadAssets(books, activeIndex, isMobile ? 3 : 5);
      }
    });
    return () => {
      cancelled = true;
      cancelIdle?.();
    };
  }, [sceneReady, mode, books, activeIndex, isMobile]);

  // ── Open Book Flow ───────────────────────────────────────────────────────
  const openBook = useCallback((index: number) => {
    if (modeRef.current !== 'browsing') return;

    const distance = Math.abs(index - positionRef.current);
    const isCentred = distance < 0.4;

    setMode('opening');
    modeRef.current = 'opening';
    targetRef.current = index;
    velocityRef.current = 0;
    syncCursor(false);

    gsap.killTweensOf(positionRef);
    gsap.killTweensOf(openProgressRef);
    openProgressRef.current = 0;

    // Smoothly fade out top header chrome with GSAP
    if (topChromeRef.current) {
      gsap.killTweensOf(topChromeRef.current);
      gsap.to(topChromeRef.current, {
        autoAlpha: 0,
        y: -24,
        duration: 0.65,
        ease: 'power2.inOut',
      });
    }

    const startOpening = () => {
      setSelectedIndex(index);
      selectedIndexRef.current = index;

      // Buy panel reveals at 72% of the open animation
      panelRevealTweenRef.current?.kill();
      panelRevealTweenRef.current = gsap.delayedCall(
        OPEN_DURATION * 0.72,
        () => {
          setShowPanel(true);
        }
      );

      gsap.to(openProgressRef, {
        current: 1,
        duration: OPEN_DURATION,
        ease: 'power2.inOut',
        onUpdate: () => {
          requestSceneRenderRef.current();
        },
        onComplete: () => {
          setMode('open');
          modeRef.current = 'open';
          requestSceneRenderRef.current();
        },
      });
    };

    if (isCentred) {
      positionRef.current = index; // snap sub-pixel drift
      requestSceneRenderRef.current();
      startOpening();
    } else {
      // Side click: briskly center and immediately bloom open without lag
      const snapDur = Math.min(0.26, 0.12 + distance * 0.04);
      requestSceneRenderRef.current();
      gsap.to(positionRef, {
        current: index,
        duration: snapDur,
        ease: 'power2.out',
        onUpdate: () => {
          requestSceneRenderRef.current();
        },
        onComplete: startOpening,
      });
    }
  }, [syncCursor]);

  // ── Close Book Flow ──────────────────────────────────────────────────────
  const closeBook = useCallback(() => {
    const m = modeRef.current;
    if (m !== 'open' && m !== 'opening') return;

    setMode('closing');
    modeRef.current = 'closing';

    panelRevealTweenRef.current?.kill();
    panelRevealTweenRef.current = null;
    setShowPanel(false);

    // Smoothly fade top header chrome back in with GSAP
    if (topChromeRef.current) {
      gsap.killTweensOf(topChromeRef.current);
      gsap.to(topChromeRef.current, {
        autoAlpha: 1,
        y: 0,
        duration: 0.85,
        delay: CLOSE_DURATION * 0.35,
        ease: 'power2.out',
      });
    }

    gsap.killTweensOf(openProgressRef);
    requestSceneRenderRef.current();
    gsap.to(openProgressRef, {
      current: 0,
      duration: CLOSE_DURATION,
      ease: 'power2.inOut',
      onUpdate: () => {
        requestSceneRenderRef.current();
      },
      onComplete: () => {
        setSelectedIndex(-1);
        selectedIndexRef.current = -1;
        setMode('browsing');
        modeRef.current = 'browsing';
        requestSceneRenderRef.current();
      },
    });
  }, []);

  // ── Book Click Handler ───────────────────────────────────────────────────
  const handleBookClick = useCallback(
    (index: number) => {
      if (performance.now() - lastDragEndRef.current < 140) return;
      const m = modeRef.current;
      if (m === 'browsing') openBook(index);
      else if (m === 'open') closeBook();
    },
    [openBook, closeBook]
  );

  const handleBookHover = useCallback(
    (index: number) => {
      hoverIndexRef.current = index;
      syncCursor(true);
      requestSceneRenderRef.current();
    },
    [syncCursor]
  );

  const handleBookOut = useCallback(() => {
    hoverIndexRef.current = -1;
    syncCursor(false);
    requestSceneRenderRef.current();
  }, [syncCursor]);

  // ── Buy Panel Stagger Reveal & Hide Effect ────────────────────────────────
  useEffect(() => {
    const panel = buyPanelRef.current;
    if (!panel) return;

    if (showPanel) {
      panel.scrollTop = 0;
      gsap.killTweensOf(panel);
      gsap.killTweensOf(panel.children);

      gsap.fromTo(
        panel,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.65, ease: 'power2.out' }
      );

      const content = panel.querySelector('.buy-panel-content');
      if (content && content.children) {
        gsap.fromTo(
          content.children,
          { autoAlpha: 0, x: -20 },
          {
            autoAlpha: 1,
            x: 0,
            duration: 0.65,
            ease: 'power3.out',
            stagger: { each: 0.045, from: 'start' },
            force3D: true,
          }
        );
      }
    } else {
      gsap.killTweensOf(panel);
      gsap.killTweensOf(panel.children);
      gsap.to(panel, { autoAlpha: 0, duration: 0.38, ease: 'power2.inOut' });

      const content = panel.querySelector('.buy-panel-content');
      if (content && content.children) {
        gsap.to(content.children, {
          x: -14,
          autoAlpha: 0,
          duration: 0.35,
          ease: 'power2.inOut',
          stagger: { each: 0.015, from: 'end' },
          force3D: true,
        });
      }
    }
  }, [showPanel]);

  // ── Wheel, Pointer Drag & Keyboard Listeners ──────────────────────────────
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    let dragState = {
      active: false,
      startX: 0,
      lastX: 0,
      startPosition: 0,
      pointerId: 0,
      moved: false,
    };
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    // Wheel — always preventDefault, only navigate books
    const onWheel = (e: WheelEvent) => {
      // Let the open reading panel use its native vertical scrolling.
      if ((e.target as HTMLElement)?.closest('[data-no-drag]')) return;
      e.preventDefault();
      if (modeRef.current !== 'browsing') return;

      const numBooks = books.length || 1;
      const maxIndex = Math.max(0, numBooks - 1);

      const delta =
        Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const slideDelta = delta / WHEEL_PX_PER_SLIDE;
      targetRef.current = clamp(
        targetRef.current + slideDelta,
        0,
        maxIndex
      );
      requestSceneRenderRef.current();

      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const snapped = Math.round(targetRef.current);
        targetRef.current = clamp(snapped, 0, maxIndex);
        requestSceneRenderRef.current();
      }, SETTLE_IDLE_MS);
    };

    // Pointer down: only prepare, do NOT capture pointer yet!
    const onPointerDown = (e: PointerEvent) => {
      if (modeRef.current !== 'browsing') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if ((e.target as HTMLElement)?.closest('[data-no-drag]')) return;

      dragState = {
        active: true,
        startX: e.clientX,
        lastX: e.clientX,
        startPosition: positionRef.current,
        pointerId: e.pointerId,
        moved: false,
      };
    };

    // Pointer move: capture only after 4px threshold
    const onPointerMove = (e: PointerEvent) => {
      if (!dragState.active) return;
      const dx = e.clientX - dragState.startX;
      if (Math.abs(dx) > 4 && !dragState.moved) {
        dragState.moved = true;
        try {
          section.setPointerCapture(e.pointerId);
        } catch {}
      }
      if (!dragState.moved) return;

      const numBooks = books.length || 1;
      const maxIndex = Math.max(0, numBooks - 1);
      const slideDelta = -dx / (DRAG_THRESHOLD_PX * 1.4);
      const next = clamp(
        dragState.startPosition + slideDelta,
        0,
        maxIndex
      );
      positionRef.current = next;
      targetRef.current = next;
      requestSceneRenderRef.current();
    };

    // Pointer up: snap immediately if dragged, else let click pass through
    const onPointerUp = (e: PointerEvent) => {
      if (!dragState.active) return;
      const moved = dragState.moved;
      dragState.active = false;
      if (moved) {
        lastDragEndRef.current = performance.now();
        try {
          section.releasePointerCapture(e.pointerId);
        } catch {}
        const numBooks = books.length || 1;
        const maxIndex = Math.max(0, numBooks - 1);
        const snapped = Math.round(targetRef.current);
        targetRef.current = clamp(snapped, 0, maxIndex);
        requestSceneRenderRef.current();
      }
    };

    // Keyboard
    const onKey = (e: KeyboardEvent) => {
      if (modeRef.current === 'open' && e.key === 'Escape') {
        e.preventDefault();
        closeBook();
        return;
      }
      if (modeRef.current !== 'browsing') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        targetRef.current = Math.max(
          0,
          Math.round(positionRef.current) - 1
        );
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        targetRef.current = Math.min(
          books.length - 1,
          Math.round(positionRef.current) + 1
        );
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openBook(
          Math.max(
            0,
            Math.min(books.length - 1, Math.round(positionRef.current))
          )
        );
      }
      requestSceneRenderRef.current();
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    section.addEventListener('pointerdown', onPointerDown);
    section.addEventListener('pointermove', onPointerMove);
    section.addEventListener('pointerup', onPointerUp);
    section.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKey);

    return () => {
      if (settleTimer) clearTimeout(settleTimer);
      window.removeEventListener('wheel', onWheel);
      section.removeEventListener('pointerdown', onPointerDown);
      section.removeEventListener('pointermove', onPointerMove);
      section.removeEventListener('pointerup', onPointerUp);
      section.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKey);
    };
  }, [closeBook, openBook, books.length]);

  // ── Flip Title Helper (compositor CSS keyframes run off the JS thread so WebGL never stalls text) ─
  const titleLetters = useMemo(() => {
    const text = 'The Excelsior Shelf';
    const center = (text.length - 1) / 2;
    return Array.from(text).map((char, i) => {
      const delayMs = 700 + Math.round(Math.abs(i - center) * 28);
      return (
        <span
          key={`ti-shelf-${i}`}
          className="title-letter inline-block shelf-letter-flip"
          style={{
            fontStyle: 'normal',
            fontWeight: 500,
            whiteSpace: 'pre',
            animationDelay: `${delayMs}ms`,
          }}
        >
          {char === ' ' ? '\u00A0' : char}
        </span>
      );
    });
  }, []);

  const activeBook: BookData = useMemo(() => {
    const maxIdx = Math.max(0, books.length - 1);
    const clampedIdx = Math.max(0, Math.min(maxIdx, activeIndex));
    return books[clampedIdx] || books[0] || BOOKS[0];
  }, [books, activeIndex]);

  const selectedBook: BookData = useMemo(() => {
    return books[selectedIndex] || activeBook;
  }, [books, selectedIndex, activeBook]);
  const categoryLabel = selectedBook.categoryBadge || (selectedBook.language === 'hi' ? 'साप्ताहिक कृति · फरवरी २०२५' : 'Read of the Week · Feb 2025');
  const hindiLabel = /[\u0900-\u097f]/.test(categoryLabel);

  return (
    <section
      ref={sectionRef}
      aria-label="Hardback 3D Interactive Bookshelf Section"
      className="relative isolate w-full h-screen max-md:h-[calc(100dvh-80px)] overflow-hidden select-none touch-none bg-[#f5efe2] text-[#1a1310] dark:bg-[#1a130a] dark:text-[#f3ecd8]"
      style={{
        cursor: 'default',
      }}
    >
      {/* 1. Dark Theme Reading Room Photograph (CSS dark: prevents any night flash in day mode) */}
      <div
        className={`absolute inset-0 pointer-events-none opacity-0 dark:opacity-100 ${
          hasMounted ? 'transition-transform duration-600 ease-out' : ''
        }`}
        style={{
          backgroundImage: `url(${BG_IMAGE_DARK})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center bottom',
          backgroundRepeat: 'no-repeat',
          transform: mode === 'open' || mode === 'opening' ? 'scale(1.04)' : 'scale(1)',
        }}
      />

      {/* 2. Light Theme Reading Room Photograph */}
      <div
        className={`absolute inset-0 pointer-events-none opacity-100 dark:opacity-0 ${
          hasMounted ? 'transition-transform duration-600 ease-out' : ''
        }`}
        style={{
          backgroundImage: `url(${BG_IMAGE_LIGHT})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center bottom',
          backgroundRepeat: 'no-repeat',
          transform: mode === 'open' || mode === 'opening' ? 'scale(1.04)' : 'scale(1)',
        }}
      />

      {/* 2b. Soft Focus Backdrop Veil (blur compositor pass only active during open/close states) */}
      <div
        className={`absolute inset-0 pointer-events-none transition-opacity duration-500 bg-[#f5efe2]/20 dark:bg-[#120c06]/22 ${
          mode === 'open' || mode === 'opening' || mode === 'closing' ? 'backdrop-blur-md' : 'invisible'
        }`}
        style={{
          opacity: mode === 'open' || mode === 'opening' ? 1 : 0,
        }}
      />

      {/* 3. Subtle Vignette Overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 130% 130% at 50% 50%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.32) 100%)',
        }}
      />

      {/* 4. WebGL R3F Canvas (mounts cleanly after client theme sync so Day/Night lights never flash) */}
      <div className="absolute inset-0 z-10">
        {hasMounted && (
          <HardbackScene
            books={books}
            isDark={isDark}
            isMobile={isMobile}
            isSettled={mode !== 'entering'}
            fullyOpen={mode === 'open'}
            activeIndex={activeIndex}
            selectedIndex={selectedIndex}
            requestRenderRef={requestSceneRenderRef}
            onSceneReady={handleSceneReady}
            onActiveIndexChange={setActiveIndex}
            positionRef={positionRef}
            targetRef={targetRef}
            modeRef={modeRef}
            selectedIndexRef={selectedIndexRef}
            openProgressRef={openProgressRef}
            enterProgressRef={enterProgressRef}
            hoverIndexRef={hoverIndexRef}
            onBookClick={handleBookClick}
            onBookHover={handleBookHover}
            onBookOut={handleBookOut}
          />
        )}
      </div>

      {/* 5. Top HTML Chrome: Title, Subtitle & Active Line */}
      <div
        ref={topChromeRef}
        className="absolute inset-x-0 top-0 z-20 pointer-events-none flex flex-col items-center justify-start pt-[8vh] md:pt-[10vh] px-6 text-center"
      >
        <div
          ref={titleRef}
          className="text-[clamp(38px,5.6vw,92px)] leading-[0.92] tracking-[-0.04em] font-medium text-[#1a1310] dark:text-[#f3ecd8]"
          style={{
            fontFamily: 'var(--font-playfair), serif',
            perspective: '1200px',
            perspectiveOrigin: '50% 90%',
            transformStyle: 'preserve-3d',
          }}
        >
          {titleLetters}
        </div>

        <div
          ref={subtitleRef}
          className="mt-3 text-center text-balance max-w-full leading-relaxed tracking-[0.025em] italic font-normal shelf-subtle-reveal text-[rgba(26,19,16,0.75)] dark:text-[rgba(245,239,226,0.72)]"
          style={{
            fontFamily: 'var(--font-lora), Georgia, serif',
            fontSize: 'clamp(13px, 1.15vw, 16px)',
            animationDelay: '1.45s',
          }}
        >
          {books.length} {books.length === 1 ? 'essential read' : 'essential reads'} — from midnight essays to timeless volumes.
        </div>

        <div
          ref={activeLineRef}
          className="mt-6 flex flex-col md:flex-row items-center gap-1.5 md:gap-3 text-[clamp(1.125rem,4.8vw,1.375rem)] md:text-[14px] max-md:leading-snug max-md:text-balance max-md:[overflow-wrap:anywhere] font-medium shelf-subtle-reveal text-[#9a5e2c] dark:text-[#d4a25a]"
          style={{
            fontFamily:
              'var(--font-lora), var(--font-noto-devanagari), Georgia, serif',
            letterSpacing: '0.03em',
            animationDelay: '1.6s',
          }}
        >
          <span className="hidden md:block h-px w-10 bg-current opacity-40" />
          <span className="font-semibold tracking-[0.02em]">{activeBook.title}</span>
          <span className="hidden md:inline opacity-50">·</span>
          <span className="text-[clamp(0.9375rem,4vw,1.125rem)] md:text-[13px] opacity-85 tracking-[0.02em]">
            {activeBook.author}
          </span>
          <span className="hidden md:block h-px w-10 bg-current opacity-40" />
        </div>
      </div>

      {/* 6. Buy Details Overlay Panel */}
      <aside
        ref={buyPanelRef}
        aria-label={`${selectedBook.title} — details`}
        className="absolute pointer-events-auto opacity-0 z-30
          text-[#1a1310] dark:text-[#f3ecd8]
          md:top-1/2 md:-translate-y-1/2 md:translate-x-0 md:left-[calc(50%+3.5vw)]
          md:w-[min(440px,38vw)] md:max-h-[78vh] md:bottom-auto
          top-[56%] bottom-[max(3%,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[92vw] max-w-[520px]
          overflow-y-auto touch-pan-y overscroll-contain"
        style={{
          visibility: 'hidden',
        }}
        data-no-drag
      >
        <div className="buy-panel-content max-md:[overflow-wrap:anywhere] px-2 py-2 pb-20 md:px-1 md:py-2">
          {/* Top row: Eyebrow + Close icon */}
          <div className="flex items-center justify-between gap-4">
            <div
              lang={hindiLabel ? 'hi' : undefined}
              className={hindiLabel
                ? 'text-base md:text-[15px] leading-relaxed tracking-normal font-normal text-[#503923] dark:text-[#e9d4af]'
                : 'text-xs md:text-[11px] tracking-[0.14em] md:tracking-[0.24em] uppercase font-medium text-[rgba(26,19,16,0.65)] dark:text-[rgba(243,236,216,0.75)]'}
              style={hindiLabel ? { fontFamily: 'var(--font-noto-devanagari), serif' } : undefined}
            >
              {categoryLabel}
            </div>
            <motion.button
              onClick={closeBook}
              whileHover={{ scale: 1.15, rotate: 90 }}
              whileTap={{ scale: 0.88 }}
              transition={{ type: 'spring', stiffness: 420, damping: 18 }}
              className="flex shrink-0 items-center justify-center w-9 h-9 rounded-full
                         border border-neutral-300 dark:border-white/30
                         bg-neutral-100/90 dark:bg-white/10 backdrop-blur-sm
                         text-foreground dark:text-[#f3ecd8]
                         hover:bg-foreground hover:text-background dark:hover:bg-white dark:hover:text-black dark:hover:border-white hover:border-foreground
                         transition-colors duration-200 cursor-pointer"
              aria-label="Close book"
            >
              <X size={17} strokeWidth={2} />
            </motion.button>
          </div>

          {/* Title with inline mobile publication link */}
          <h2
            className="mt-2.5 md:mt-3.5 text-[clamp(1.875rem,8vw,2.625rem)] md:text-[42px] leading-[1.12] tracking-[-0.025em] font-medium text-foreground w-full max-md:text-balance"
            style={{
              fontFamily:
                'var(--font-playfair), var(--font-noto-devanagari), Georgia, serif',
              ...(selectedBook.language === 'hi' && { lineHeight: 1.45, letterSpacing: 0, fontWeight: 700 }),
            }}
          >
            {selectedBook.title}
            <a
              href={selectedBook.readLink || selectedBook.retailers?.[0]?.url || '/publications'}
              target="_blank"
              rel="noopener noreferrer"
              className="md:hidden inline-flex ml-2 align-middle h-8 w-8 items-center justify-center rounded-full border backdrop-blur-sm transition-transform active:scale-95 text-[#1a1310] bg-[rgba(26,19,16,0.06)] border-[rgba(26,19,16,0.25)] dark:text-white dark:bg-white/12 dark:border-white/32"
              aria-label={`Read ${selectedBook.title}`}
            >
              <ArrowUpRight size={15} strokeWidth={1.8} />
            </a>
          </h2>

          {/* Author */}
          <div
            className="mt-1.5 md:mt-2 text-[clamp(1.0625rem,4.5vw,1.25rem)] md:text-[16px] tracking-[0.02em] text-[rgba(26,19,16,0.9)] dark:text-[rgba(243,236,216,0.95)]"
            style={{
              fontFamily:
                'var(--font-lora), var(--font-noto-devanagari), Georgia, serif',
            }}
          >
            <span className="italic opacity-70 font-normal">by</span>{' '}
            <span className="font-medium">{selectedBook.author}</span>
          </div>

          {/* Synopsis filling available space with fluid sizing */}
          <p
            className="mt-4 md:mt-5 w-full leading-[1.7] text-[clamp(1rem,4.25vw,1.125rem)] md:text-[16.5px] text-[rgba(26,19,16,0.88)] dark:text-[rgba(243,236,216,0.90)]"
            style={{
              fontFamily:
                'var(--font-lora), var(--font-noto-devanagari), Georgia, serif',
            }}
          >
            {selectedBook.synopsis}
          </p>

          {/* Excerpt blockquote filling available space */}
          <blockquote
            className="mt-4 md:mt-5 w-full pl-3.5 md:pl-4 border-l-2 border-amber-500/50 dark:border-amber-300/40 italic leading-[1.65] text-[clamp(1rem,4.1vw,1.125rem)] md:text-[15.5px] text-[rgba(26,19,16,0.82)] dark:text-[rgba(243,236,216,0.88)]"
            style={{
              fontFamily:
                'var(--font-lora), var(--font-noto-devanagari), Georgia, serif',
              fontStyle: selectedBook.language === 'hi' ? 'normal' : undefined,
            }}
          >
            "{selectedBook.excerpt}"
          </blockquote>

          {/* Primary Read Now CTA button with Signature Micro-Animation from Gallery Section */}
          <a
            href={selectedBook.readLink || selectedBook.retailers?.[0]?.url || '/publications'}
            target="_blank"
            rel="noopener noreferrer"
            onMouseEnter={() => setIsCtaHovered(true)}
            onMouseLeave={() => setIsCtaHovered(false)}
            className="group hidden mt-6 md:static md:left-auto md:mt-8 md:pb-0 md:flex items-center gap-4 text-left cursor-pointer select-none"
            aria-label={`Read ${selectedBook.title}`}
          >
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] font-medium">
              <motion.span
                animate={{
                  color: isCtaHovered
                    ? isDark
                      ? '#ffffff'
                      : '#1a1310'
                    : isDark
                    ? 'rgba(243, 236, 216, 0.75)'
                    : 'rgba(26, 19, 16, 0.65)',
                  x: isCtaHovered ? 4 : 0,
                }}
                transition={{ type: 'spring', stiffness: 340, damping: 22 }}
                className="inline-block"
              >
                {selectedBook.readButtonText || 'Read publication'}
              </motion.span>
            </div>

            {/* Interactive Circle with Smooth Elastic Spring and Rotate from Gallery Section */}
            <motion.span
              animate={{
                scale: isCtaHovered ? 1.14 : 1.0,
                backgroundColor: isCtaHovered
                  ? isDark
                    ? '#ffffff'
                    : '#1a1310'
                  : isDark
                  ? 'rgba(255, 255, 255, 0.12)'
                  : 'rgba(26, 19, 16, 0.06)',
                color: isCtaHovered
                  ? isDark
                    ? '#000000'
                    : '#ffffff'
                  : isDark
                  ? '#ffffff'
                  : '#1a1310',
                borderColor: isCtaHovered
                  ? isDark
                    ? '#ffffff'
                    : '#1a1310'
                  : isDark
                  ? 'rgba(255, 255, 255, 0.32)'
                  : 'rgba(26, 19, 16, 0.25)',
              }}
              transition={{ type: 'spring', stiffness: 360, damping: 20 }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border backdrop-blur-sm"
            >
              <motion.div
                animate={{
                  rotate: isCtaHovered ? 45 : 0,
                  scale: isCtaHovered ? 1.12 : 1.0,
                }}
                transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                className="flex items-center justify-center pointer-events-none"
              >
                <ArrowUpRight size={17} strokeWidth={1.8} />
              </motion.div>
            </motion.span>
          </a>
        </div>
      </aside>

    </section>
  );
}
