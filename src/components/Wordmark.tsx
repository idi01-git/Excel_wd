// ─── Wordmark (Pure semantic component, 100% hydration safe) ──────────────────

export const BRAND_LETTERS = ['E', 'x', 'c', 'e', 'l', 's', 'i', 'o', 'r'] as const;

export function Wordmark() {
  return (
    <span className="relative inline-flex items-baseline py-1 select-none">
      {/* Subtle Ambient Liquid Glow Aura */}
      <span
        className="pointer-events-none absolute -inset-x-3.5 -inset-y-1.5 rounded-full bg-foreground/4 dark:bg-white/6 opacity-0 blur-md transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:opacity-100 group-hover:scale-110"
        aria-hidden
      />

      <span
        className="relative z-10 flex items-baseline text-foreground tracking-tight"
        style={{
          fontFamily: 'var(--font-playfair), "Playfair Display", Georgia, serif',
          fontSize: '24px',
          lineHeight: 1,
          fontWeight: 500,
          letterSpacing: '-0.03em',
        }}
      >
        {BRAND_LETTERS.map((char, i) => (
          <span
            key={i}
            className="inline-block transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5"
            style={{
              transitionDelay: `${i * 18}ms`,
            }}
          >
            {char}
          </span>
        ))}
        <span
          className="inline-block text-muted-foreground/60 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:text-foreground group-hover:scale-135 group-hover:translate-y-[-2.5px] origin-bottom ml-[0.5px]"
          style={{
            transitionDelay: `${BRAND_LETTERS.length * 18}ms`,
          }}
        >
          .
        </span>
      </span>
    </span>
  );
}
