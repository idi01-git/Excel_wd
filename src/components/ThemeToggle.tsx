'use client';

import { flushSync } from 'react-dom';
import { useTheme } from 'next-themes';
import { SunIcon, MoonIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

// Both navbar buttons share one document transition. Coalesce rapid taps.
let requestedDark: boolean | null = null;

export default function ThemeToggle() {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const { setTheme, resolvedTheme } = useTheme();
  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = resolvedTheme === 'dark';

  async function toggleTheme(event: React.MouseEvent<HTMLButtonElement>) {
    if (requestedDark !== null) {
      requestedDark = !requestedDark;
      return;
    }

    const root = document.documentElement;
    const button = event.currentTarget;
    requestedDark = !isDark;
    try {
      do {
        const dark: boolean = requestedDark;
        const nextTheme = dark ? 'dark' : 'light';
        let applied = false;
        const apply = () => {
          if (applied) return;
          applied = true;
          flushSync(() => setTheme(nextTheme));
          window.dispatchEvent(new CustomEvent('theme-change', { detail: { theme: nextTheme } }));
        };

        if (!document.startViewTransition || !button.isConnected || document.hidden ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          apply();
        } else {
          const rect = button.getBoundingClientRect();
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 40;
          const origin = x + 'px ' + y + 'px';
          root.toggleAttribute('data-theme-reveal', true);
          try {
            const transition = document.startViewTransition(apply);
            try {
              await transition.ready;
              const reveal = root.animate(
                { clipPath: ['circle(0px at ' + origin + ')', 'circle(' + radius + 'px at ' + origin + ')'] },
                {
                  pseudoElement: '::view-transition-new(root)',
                  duration: 800,
                  fill: 'backwards',
                  easing: 'cubic-bezier(0.45, 0.05, 0.25, 1)',
                }
              );
              await reveal.finished;
            } catch {
              // Skipped transitions still run the update callback.
              transition.skipTransition();
            }
            await transition.finished;
          } catch {
            apply();
          } finally {
            root.removeAttribute('data-theme-reveal');
          }
        }
        if (requestedDark === dark) break;
      } while (button.isConnected);
    } finally {
      requestedDark = null;
    }
  }

  if (!mounted) {
    return (
      <div className="w-8 h-8 rounded-full bg-neutral-200/60 dark:bg-white/10 animate-pulse" />
    );
  }

  return (
    <motion.button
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
