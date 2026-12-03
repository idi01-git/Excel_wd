// src/lib/cardwall-events.ts
// Coordination primitive so below-the-fold heavy work (WebGL shader
// compilation, canvas texture pre-generation, background fetches) never
// lands on the main thread while the 1.8s Cardwall hero entrance is flying.

export const HERO_IMAGE_CACHE = new Map<string, HTMLImageElement>();
export const BOOK_SNAPSHOT_CACHE = new Map<string, string>();

export function getBookSnapshotKey(book: {
  id?: string;
  coverImage?: string;
  coverColor?: string;
}): string {
  return `${book.id || ''}-${book.coverImage || 'procedural'}-${book.coverColor || ''}`;
}

export function preloadHeroImage(src: string): Promise<void> {
  const existing = HERO_IMAGE_CACHE.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    const image = new Image();
    image.decoding = "async";
    if (src.startsWith("http://") || src.startsWith("https://")) {
      image.crossOrigin = "anonymous";
    }
    const done = async () => {
      try {
        if ("decode" in image) await image.decode();
      } catch {
        // Ignore decode errors
      }
      HERO_IMAGE_CACHE.set(src, image);
      resolve();
    };
    image.onload = () => void done();
    image.onerror = () => resolve();
    image.src = src;
    if (image.complete && image.naturalWidth > 0) {
      void done();
    }
  });
}

export const CARDWALL_SETTLED_EVENT = "excelsior:cardwall-settled";
let cardwallSettled = false;

export function resetCardwallSettled(): void {
  cardwallSettled = false;
}

/**
 * Dispatched once per Cardwall mount, when the entrance timeline fully
 * settles. Replayed entrances (client-side navigation back to the home
 * route) dispatch it again.
 */
export function markCardwallSettled(): void {
  cardwallSettled = true;
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CARDWALL_SETTLED_EVENT));
}

/* ── Full-screen modal chrome yielding ───────────────────────────────────────
 * Any full-screen modal (Cardwall detail, gallery lightbox, …) calls these so
 * the global Navbar smoothly yields the screen — including the top-right area
 * where modal close buttons live. */

export const MODAL_CHROME_EVENT = "cardwall-modal-toggle";

export function yieldChromeToModal(): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.cardwallModal = "open";
  window.dispatchEvent(new CustomEvent(MODAL_CHROME_EVENT));
}

export function restoreChromeFromModal(): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.cardwallModal = "";
  window.dispatchEvent(new CustomEvent(MODAL_CHROME_EVENT));
}

/**
 * Runs `cb` exactly once, after the Cardwall entrance has settled.
 * All consumers mount in the same commit as the Cardwall (before the
 * entrance can settle), so the event alone is deterministic; the timeout
 * is a starvation guard for edge cases (e.g. entrance never plays).
 * Returns an unsubscribe function.
 */
export function onCardwallSettled(cb: () => void, timeoutMs = 7000): () => void {
  if (typeof window === "undefined") return () => {};
  if (cardwallSettled) {
    const id = window.setTimeout(cb, 0);
    return () => window.clearTimeout(id);
  }

  let done = false;
  const timer = window.setTimeout(run, timeoutMs);

  function run() {
    if (done) return;
    done = true;
    window.removeEventListener(CARDWALL_SETTLED_EVENT, run);
    window.clearTimeout(timer);
    cb();
  }

  window.addEventListener(CARDWALL_SETTLED_EVENT, run);
  return () => {
    done = true;
    window.removeEventListener(CARDWALL_SETTLED_EVENT, run);
    window.clearTimeout(timer);
  };
}
