'use client';

import { ReactLenis, useLenis } from 'lenis/react';
import { usePathname } from 'next/navigation';
import { ReactNode, useEffect, useLayoutEffect, useState } from 'react';

function ScrollResizeHandler() {
  const lenis = useLenis();
  const pathname = usePathname();

  // Always start every route at the top (Lenis otherwise retains its previous
  // targetScroll across App Router client navigations).
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    lenis?.scrollTo(0, { immediate: true, force: true });

    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      lenis?.scrollTo(0, { immediate: true, force: true });
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [pathname, lenis]);

  useEffect(() => {
    if (!lenis) return;

    // Trigger Lenis resize when the document body dimensions change (e.g. async
    // content load). Debounced: lenis.resize() forces a layout read, and raw
    // ResizeObserver bursts (dynamic content, modal toggles) would otherwise
    // hammer the main thread mid-scroll.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const resizeObserver = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => lenis.resize(), 120);
    });

    resizeObserver.observe(document.body);

    return () => {
      clearTimeout(timer);
      resizeObserver.disconnect();
    };
  }, [lenis]);

  return null;
}

function NativeMobileScrollReset() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Use native 120Hz hardware touch momentum on phones, and skip Lenis RAF loop on scroll-locked /editors-shelf
  if (isMobile || pathname === '/editors-shelf') {
    return (
      <>
        <NativeMobileScrollReset />
        {children}
      </>
    );
  }

  return (
    <ReactLenis
      root
      options={{
        // Frame-rate-independent exponential smoothing: buttery glide with a
        // fast settle, instead of duration-based easing which feels laggy on
        // fast flicks. (When `duration` is set it takes precedence over lerp,
        // so it is deliberately omitted.)
        lerp: 0.09,
        smoothWheel: true,
        wheelMultiplier: 1,
        touchMultiplier: 1.4,
      }}
    >
      <ScrollResizeHandler />
      {children}
    </ReactLenis>
  );
}
