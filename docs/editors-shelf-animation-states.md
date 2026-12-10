# `/editors-shelf` Title & Entrance Animation — Before & After Record

> Git baseline commit `5b981ec` holds the state prior to the Day/Night flash and title animation changes. The current working tree contains the **After** state across 5 modified files (`src/app/globals.css`, `src/components/Navbar.tsx`, `src/components/sections/hardback/Hardback.tsx`, `src/components/sections/hardback/HardbackScene.tsx`, `src/components/sections/hardback/hardback-textures.ts`).

---

## State 1 — Before (Sequential GSAP `titleSettled` Approach)

**Goal:** Guarantee zero GSAP title lag by running the text animation completely before Three.js mounts.

### How It Worked
- **Title Choreography (`src/components/sections/hardback/Hardback.tsx`):**
  - Ran the `.title-letter` 3D GSAP flip cascade immediately (`delay: 0.08`, `duration: 0.85` + ink-soak settle pulse) along with `subtitleRef` and `activeLineRef`.
  - Cleared `willChange` in `onComplete` and flipped `titleSettled = true` (with a `1250ms` safety timeout).
  - Mounted `<HardbackScene />` and triggered `preloadBookAssets` **only after `titleSettled` became `true`**.
- **WebGL Warmup (`src/components/sections/hardback/HardbackScene.tsx`):**
  - Lowered `<Environment resolution={128}>` (from `256`) for faster PMREM cubemap generation.

### Pros & Cons
- **Pros:**
  - Main thread is completely free of Three.js / WebGL work while GSAP animates the title letters.
  - Uses exact JS spring/ease curves (`back.out(1.15)` + chained settle pulse).
- **Cons:**
  - Alters original entrance choreography: 3D books arrive ~`0.85s` later instead of gliding simultaneously with the title.

---

## State 2 — After (Simultaneous CSS Compositor + Time-Sliced WebGL) *(Current Working Tree)*

**Goal:** Preserve the exact original simultaneous entrance timing (`0s → 2.0s` books gliding + `700ms` delayed title cascade) with zero title frame drops.

### How It Works
- **Compositor-Thread Title Animation (`src/app/globals.css`, `src/components/sections/hardback/Hardback.tsx`):**
  - Defined `@keyframes shelfLetterFlip`, `@keyframes shelfSubtleReveal`, `.shelf-letter-flip`, `.shelf-subtle-reveal`, and `prefers-reduced-motion` rules in `src/app/globals.css` so Tailwind CSS v4 preserves them in production CSS.
  - `.title-letter` spans use `.shelf-letter-flip` with staggered center-out `animationDelay` (`700 + |i - center| * 28` ms); subtitle (`1.45s` delay) and active line (`1.6s` delay) use `.shelf-subtle-reveal`.
  - `<HardbackScene />` mounts immediately at `t = 0` alongside the title.
- **Time-Sliced Texture Mount & Lighter GPU Uploads (`src/components/sections/hardback/HardbackScene.tsx`, `src/components/sections/hardback/hardback-textures.ts`):**
  - Increments `mountedBookCount` by `2` books per `requestAnimationFrame` so 3D book canvas creation and GPU uploads spread across ~6 frames instead of blocking frame 1.
  - Scaled `makeBackCoverTexture` canvas to `360×540` (`ctx.scale(0.5, 0.5)`) and lowered `anisotropy` to `2..4`.
  - Kept `<Environment resolution={128}>`.
- **Navbar Pre-Warm (`src/components/Navbar.tsx`):**
  - Pre-warms the active theme backdrop (`night shelf.webp` or `Day shelf 2.webp`) and dynamically imports `HardbackScene` on **Shelf** hover or mobile menu open.
- **Theme Flash Fix (`src/components/sections/hardback/Hardback.tsx`):**
  - Synced `isDark` with `useTheme()` (`next-themes`) + `.dark`/`.light` class detection and CSS `opacity-0 dark:opacity-100` / `opacity-100 dark:opacity-0` room backdrop classes.

### Pros & Cons
- **Pros:**
  - Exact simultaneous timing (`books` `0 → 2s`, `title` `0.7s`) with title animation offloaded to the GPU compositor thread so WebGL never stalls text.
  - Eliminates initial frame-1 upload spike and Day/Night room background flash.
- **Cons:**
  - CSS keyframes approximate `back.out` + settle pulse rather than running JS GSAP tweens.
  - Navbar hover pre-fetches the 3D scene chunk even if the user doesn't click; back covers render at `0.5×` density.
