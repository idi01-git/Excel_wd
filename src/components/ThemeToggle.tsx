'use client';

import { flushSync } from 'react-dom';
import { useTheme } from 'next-themes';
import { SunIcon, MoonIcon } from 'lucide-react';
import { useEffect, useState, useRef, useCallback } from 'react';
import { motion, useReducedMotion } from 'motion/react';

type ViewTransitionCapableDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

export default function ThemeToggle() {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const { setTheme, resolvedTheme } = useTheme();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isTransitioningRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = resolvedTheme === 'dark';

  const toggleTheme = useCallback(
    async (event?: React.MouseEvent<HTMLButtonElement>) => {
      if (isTransitioningRef.current) return;
      const nextTheme = isDark ? 'light' : 'dark';

      let applied = false;
      const applyTheme = () => {
        if (applied) return;
        applied = true;
        document.documentElement.setAttribute('data-theme', nextTheme);
        flushSync(() => setTheme(nextTheme));
        window.dispatchEvent(new CustomEvent('theme-change', { detail: { theme: nextTheme } }));
      };

      // Fallback if View Transitions API is not supported or user prefers reduced motion
      const doc = document as ViewTransitionCapableDocument;
      if (
        !doc.startViewTransition ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        applyTheme();
        return;
      }

      isTransitioningRef.current = true;

      // Origin coordinates for the circular expansion, from the clicked button
      let x = window.innerWidth / 2;
      let y = window.innerHeight / 2;

      const targetElement = event?.currentTarget || buttonRef.current;
      if (targetElement) {
        const rect = targetElement.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      } else if (event?.clientX && event?.clientY) {
        x = event.clientX;
        y = event.clientY;
      }

      // Radius that fully covers the farthest viewport corner — padded a
      // little so the circle's edge never visibly "searches" for the corner
      // near the end of the reveal.
      const endRadius =
        Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        ) + 40;

      try {
        const transition = doc.startViewTransition(applyTheme);
        await transition.ready;

        const animation = document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 800,
            easing: 'cubic-bezier(0.45, 0.05, 0.25, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );

        await animation.finished;
      } catch {
        applyTheme();
      } finally {
        isTransitioningRef.current = false;
      }
    },
    [isDark, setTheme]
  );

  if (!mounted) {
    return (
      <div className="w-8 h-8 rounded-full bg-neutral-200/60 dark:bg-white/10 animate-pulse" />
    );
  }

  return (
    <motion.button
      ref={buttonRef}
      onClick={toggleTheme}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      className="relative flex items-center justify-center w-8 h-8 rounded-full border border-border/70 bg-background/80 hover:bg-foreground/5 hover:border-foreground/25 text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer select-none overflow-hidden shadow-xs"
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
    >
      {[SunIcon, MoonIcon].map((Icon, index) => {
        const visible = index === (isDark ? 0 : 1);
        return (
          <motion.span
            key={index}
            initial={false}
            animate={{ rotate: visible ? 0 : -70, scale: visible ? 1 : 0.4, opacity: visible ? 1 : 0 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 24, mass: 0.7 }}
            className="pointer-events-none absolute inset-0 grid place-items-center"
          >
            <Icon size={15} strokeWidth={2.2} className="text-slate-800 dark:text-neutral-100" />
          </motion.span>
        );
      })}
    </motion.button>
  );
}
