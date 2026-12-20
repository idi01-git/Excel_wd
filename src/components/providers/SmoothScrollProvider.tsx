'use client';

import { ReactLenis, useLenis } from 'lenis/react';
import { usePathname } from 'next/navigation';
import { ReactNode, useEffect, useLayoutEffect, useSyncExternalStore } from 'react';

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

function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia('(min-width: 768px)');
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

const desktopSnapshot = () => window.matchMedia('(min-width: 768px)').matches;
const serverSnapshot = () => false;

export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const desktop = useSyncExternalStore(subscribeDesktop, desktopSnapshot, serverSnapshot);

  // Root Lenis publishes its instance to sibling useLenis consumers. Only
  // switch the scroll controller so the page keeps its state across breakpoints.
  return (
    <>
      {desktop && pathname !== '/editors-shelf' ? (
        <ReactLenis
          root
          options={{
            lerp: 0.09,
            smoothWheel: true,
            wheelMultiplier: 1,
            touchMultiplier: 1.4,
          }}
        >
          <ScrollResizeHandler />
        </ReactLenis>
      ) : (
        <NativeMobileScrollReset />
      )}
      {children}
    </>
  );
}
