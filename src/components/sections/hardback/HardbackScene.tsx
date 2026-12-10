// src/components/sections/hardback/HardbackScene.tsx
'use client';

import React, { useRef, Suspense, useEffect, useState, useMemo } from 'react';
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { Book } from './Book';
import {
  BOOKS,
  BookData,
  SHELF_PITCH,
  COVER_PADDING,
  COVER_Z_LIFT,
  SHELF_Y,
  OPEN_POS_X,
  OPEN_POS_Y,
  OPEN_POS_Z,
  OPEN_ANGLE,
  OPEN_TILT_X,
  FALL_DEPTH,
  SHELF_OPEN_Y,
  SHELF_OPEN_Z,
  SLIDER_APPROACH,
} from './hardback-data';

// Responsive offsets for mobile
const MOBILE_OPEN_POS_X = -0.05;
const MOBILE_OPEN_POS_Y = -0.3;
const MOBILE_OPEN_POS_Z = 1.35;

// Constants for entrance animation
const ENTRANCE_DURATION = 2.0;
const ENTRANCE_STAGGER = 0.055;
const ENTRY_FROM_X = 14;
const ENTRY_FROM_Z = -5;
const ENTRY_FROM_Y_OFFSET = 0.6;
const INITIAL_BOOK_POS: [number, number, number] = [
  ENTRY_FROM_X,
  SHELF_Y + ENTRY_FROM_Y_OFFSET,
  ENTRY_FROM_Z,
];

// ── Math & Easing Helpers ───────────────────────────────────────────────────
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);
const smoothstep = (t: number, a: number, b: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const CAMERA_CONFIG = { position: [0, 2.7, 11.95] as [number, number, number], fov: 36, near: 0.1, far: 80 };
const GL_CONFIG_DESKTOP = { antialias: true, alpha: true, stencil: false, powerPreference: 'high-performance' as const };
const GL_CONFIG_MOBILE = { antialias: true, alpha: true, stencil: false, powerPreference: 'high-performance' as const };
const CANVAS_STYLE = { width: '100%', height: '100%', touchAction: 'none' } as const;
const VSM_SHADOWS_CONFIG = { type: THREE.VSMShadowMap };
const SEEN_OPACITY_MATS = new Set<THREE.Material>();

function ensureScratchLength(
  bufRef: React.MutableRefObject<Float64Array>,
  len: number
): Float64Array {
  if (bufRef.current.length < len) {
    bufRef.current = new Float64Array(len);
  }
  return bufRef.current;
}

/**
 * Allocation-free continuous shelf layout written into reusable typed buffers
 */
function layoutShelfInto(
  position: number,
  books: BookData[],
  widths: Float64Array,
  covs: Float64Array,
  lefts: Float64Array,
  centres: Float64Array
): number {
  const N = books.length;
  // Strictly clamp position to [0, N - 1] so fractional coverness and anchor never drift beyond bounds
  const clampedPos = Math.max(0, Math.min(N - 1, position));

  for (let i = 0; i < N; i++) {
    const relP = i - clampedPos;
    const c = Math.max(0, 1 - Math.abs(relP));
    covs[i] = c;
    const expanded = books[i].width + COVER_PADDING;
    widths[i] = SHELF_PITCH + (expanded - SHELF_PITCH) * c;
  }

  lefts[0] = 0;
  for (let i = 1; i < N; i++) lefts[i] = lefts[i - 1] + widths[i - 1];
  for (let i = 0; i < N; i++) centres[i] = lefts[i] + widths[i] * 0.5;

  // Anchor: x value at the slider's current fractional position
  const lo = Math.floor(clampedPos);
  const hi = Math.min(N - 1, lo + 1);
  const frac = clampedPos - lo;
  const safeLo = Math.max(0, Math.min(N - 1, lo));
  const safeHi = Math.max(0, Math.min(N - 1, hi));
  return lerp(centres[safeLo] || 0, centres[safeHi] || centres[safeLo] || 0, frac);
}

/**
 * Recursively applies opacity to deduplicated meshes in a group and fades shadows
 */
function applyGroupOpacity(
  group: THREE.Group,
  opacity: number,
  allowDepthDisable = true
) {
  const isHidden = opacity <= 0.01;
  const isFading = opacity < 0.999;
  group.visible = !isHidden;
  SEEN_OPACITY_MATS.clear();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      // Disable shadow casting as soon as the book begins receding and fading
      obj.castShadow = opacity > 0.5;
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let idx = 0; idx < mats.length; idx++) {
          const m = mats[idx];
          if (m && !SEEN_OPACITY_MATS.has(m) && 'opacity' in m) {
            SEEN_OPACITY_MATS.add(m);
            const mat = m as THREE.Material & {
              opacity: number;
              transparent: boolean;
              depthWrite: boolean;
            };
            mat.opacity = opacity;
            if (mat.transparent !== isFading) {
              mat.transparent = isFading;
              mat.needsUpdate = true;
            }
            mat.depthWrite = allowDepthDisable ? !isFading : true;
          }
        }
      }
    }
  });
  SEEN_OPACITY_MATS.clear();
}

// ── Scene Shader Warmup (runs once after all Book meshes attach) ───────────────
function SceneWarmup({
  readyToWarm,
  onReady,
}: {
  readyToWarm: boolean;
  onReady?: () => void;
}) {
  const { gl, scene, camera, invalidate } = useThree();
  const warmedRef = useRef(false);

  useEffect(() => {
    if (!readyToWarm || warmedRef.current) return;
    warmedRef.current = true;
    try {
      gl.compile(scene, camera);
    } catch {
      // Ignore driver-specific compile fallbacks
    }
    invalidate();
    onReady?.();
  }, [readyToWarm, gl, scene, camera, invalidate, onReady]);

  return null;
}

// ── Camera Rig ──────────────────────────────────────────────────────────────
function CameraRig() {
  const { camera } = useThree();
  useEffect(() => {
    camera.lookAt(0, -0.4, 0);
  }, [camera]);
  return null;
}

// ── Lighting Rig ────────────────────────────────────────────────────────────
function StudioLights({
  isDark,
  shadowMapSize,
  enableShadows,
  enableEnvironment,
}: {
  isDark: boolean;
  shadowMapSize: number;
  enableShadows: boolean;
  enableEnvironment: boolean;
}) {
  return (
    <>
      <ambientLight
        intensity={isDark ? 0.48 : 0.78}
        color={isDark ? '#ffead0' : '#fff5e8'}
      />

      {/* Primary Shadow-Casting Key Light:
          Day mode -> front/right window-matched key;
          Night mode -> behind & slightly left (warm wall cove / desk lamp), casting soft forward shadows */}
      <directionalLight
        position={isDark ? [-3.5, 6.2, -5.0] : [5, 7, 6]}
        intensity={isDark ? 0.95 : 1.1}
        color={isDark ? '#ffcf96' : '#fff2d8'}
        castShadow={enableShadows}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-camera-near={0.1}
        shadow-camera-far={30}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={isDark ? 16 : 12}
        shadow-blurSamples={isDark ? 14 : 10}
      />

      {/* Warm front fill in night mode so book covers/spines facing the camera stay crisp & readable */}
      {isDark && (
        <directionalLight
          position={[-4.5, 4.5, 5.5]}
          intensity={0.95}
          color="#ffd9a8"
        />
      )}

      <directionalLight
        position={isDark ? [6, 4, 3] : [-6, 4, 3]}
        intensity={isDark ? 0.35 : 0.55}
        color="#b8d0e8"
      />
      <pointLight
        position={[0, -3, 4]}
        intensity={isDark ? 0.35 : 0.25}
        color="#ffc89a"
      />

      {enableEnvironment && <Environment resolution={128}>
        <Lightformer
          form="rect"
          intensity={isDark ? 1.4 : 1.8}
          color="#ffe5cc"
          position={[0, 6, 4]}
          scale={[10, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={isDark ? 0.9 : 1.2}
          color="#dee8f5"
          position={[-7, 2, 3]}
          scale={[5, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={isDark ? 0.7 : 1.0}
          color="#fff0e0"
          position={[7, 0, -2]}
          scale={[4, 6, 1]}
        />
      </Environment>}
    </>
  );
}

// ── Book Manager with Single Frame Loop ──────────────────────────────────────
interface BookManagerProps {
  books: BookData[];
  positionRef: React.MutableRefObject<number>;
  targetRef: React.MutableRefObject<number>;
  modeRef: React.MutableRefObject<string>;
  selectedIndexRef: React.MutableRefObject<number>;
  openProgressRef: React.MutableRefObject<number>;
  enterProgressRef: React.MutableRefObject<number>;
  hoverIndexRef: React.MutableRefObject<number>;
  groupRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  pivotRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  shelfGroupRef: React.MutableRefObject<THREE.Group | null>;
  isMobile: boolean;
  requestRenderRef: React.MutableRefObject<() => void>;
  onSceneReady?: () => void;
  onActiveIndexChange?: (idx: number) => void;
}

function BookManager({
  books,
  positionRef,
  targetRef,
  modeRef,
  selectedIndexRef,
  openProgressRef,
  enterProgressRef,
  hoverIndexRef,
  groupRefs,
  pivotRefs,
  shelfGroupRef,
  isMobile,
  requestRenderRef,
  onSceneReady,
  onActiveIndexChange,
}: BookManagerProps) {
  const N = books.length;
  const hoverProgressRef = useRef<number[]>(new Array(N).fill(0));
  const lastOpacitiesRef = useRef<number[]>([]);
  const lastCenterIdxRef = useRef<number>(
    Math.max(0, Math.min(Math.max(0, N - 1), Math.round(positionRef.current)))
  );
  const widthsBufRef = useRef<Float64Array>(new Float64Array(Math.max(16, N)));
  const covBufRef = useRef<Float64Array>(new Float64Array(Math.max(16, N)));
  const leftsBufRef = useRef<Float64Array>(new Float64Array(Math.max(16, N)));
  const centresBufRef = useRef<Float64Array>(new Float64Array(Math.max(16, N)));
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    requestRenderRef.current = invalidate;
    invalidate();
    return () => {
      requestRenderRef.current = () => {};
    };
  }, [invalidate, requestRenderRef]);

  useFrame((_state, delta) => {
    const mode = modeRef.current;
    const selectedIdx = selectedIndexRef.current;
    const openProgress = openProgressRef.current;
    const enterProgress = enterProgressRef.current;
    const hoverIdx = hoverIndexRef.current;

    // Frame-rate-independent damping referenced cleanly to 60Hz (clamped so first frame after idle never lurches)
    const frameDt = Math.min(Math.max(delta || 1 / 60, 0.001), 1 / 45);
    const sliderAlpha = 1 - Math.pow(1 - SLIDER_APPROACH, frameDt * 60);
    const hoverAlpha = 1 - Math.pow(1 - 0.16, frameDt * 60);

    // 1. Slider Physics: Exponential Decay (No spring, no overshoot)
    if (mode === 'browsing') {
      const maxIndex = Math.max(0, N - 1);
      const target = Math.max(0, Math.min(maxIndex, targetRef.current));
      targetRef.current = target;
      const pos = positionRef.current;
      const dx = target - pos;
      if (Math.abs(dx) < 0.0005) {
        positionRef.current = target;
      } else {
        positionRef.current = Math.max(0, Math.min(maxIndex, pos + dx * sliderAlpha));
      }
    }

    const currentPos = positionRef.current;
    const maxIndex = Math.max(0, N - 1);
    const snappedCenter = Math.max(0, Math.min(maxIndex, Math.round(currentPos)));
    if (snappedCenter !== lastCenterIdxRef.current) {
      lastCenterIdxRef.current = snappedCenter;
      onActiveIndexChange?.(snappedCenter);
    }

    const widthsBuf = ensureScratchLength(widthsBufRef, N);
    const covernesses = ensureScratchLength(covBufRef, N);
    const leftsBuf = ensureScratchLength(leftsBufRef, N);
    const centres = ensureScratchLength(centresBufRef, N);
    const anchor = layoutShelfInto(
      currentPos,
      books,
      widthsBuf,
      covernesses,
      leftsBuf,
      centres
    );

    // Target coordinates for open book
    const openX = isMobile ? MOBILE_OPEN_POS_X : OPEN_POS_X;
    const openY = isMobile ? MOBILE_OPEN_POS_Y : OPEN_POS_Y;
    const openZ = isMobile ? MOBILE_OPEN_POS_Z : OPEN_POS_Z;

    // 2. Iterate each book and calculate physical transforms
    for (let i = 0; i < N; i++) {
      const g = groupRefs.current[i];
      const pivot = pivotRefs.current[i];
      if (!g) continue;

      const book = books[i];
      const cov = covernesses[i];
      const shelfX = centres[i] - anchor;
      const shelfY = book.height / 2 + SHELF_Y;
      const shelfZ = COVER_Z_LIFT * cov;
      // POSITIVE π/2 for spine-forward so spine title faces camera
      const shelfRotY = Math.PI * 0.5 * (1 - cov);

      let x = shelfX;
      let y = shelfY;
      let z = shelfZ;
      let rotX = 0;
      let rotY = shelfRotY;
      let openAngle = 0;
      let bookOpacity = 1.0;

      // ── ENTRANCE ANIMATION ──────────────────────────────
      if (mode === 'entering') {
        const startSec = i * ENTRANCE_STAGGER;
        const perBookEnter = Math.max(
          0.4,
          ENTRANCE_DURATION - (N - 1) * ENTRANCE_STAGGER
        );
        const localT = clamp01(
          (enterProgress * ENTRANCE_DURATION - startSec) / perBookEnter
        );

        const easedPos = easeInOutSine(localT);
        // Preserve each book's relative shelf spacing so books never stack or merge while gliding in
        x = shelfX + ENTRY_FROM_X * (1 - easedPos);
        y = lerp(SHELF_Y + ENTRY_FROM_Y_OFFSET, shelfY, easedPos);
        z = lerp(ENTRY_FROM_Z, shelfZ, easedPos);

        // Enter mostly spine-aligned to prevent cover-to-neighbor clipping during travel
        rotY = lerp(shelfRotY * 0.82, shelfRotY, easedPos);
        bookOpacity = smoothstep(localT, 0.0, 0.14);
      }

      // ── OPEN / CLOSE ANIMATION ──────────────────────────
      else if (mode === 'opening' || mode === 'open' || mode === 'closing') {
        if (i === selectedIdx) {
          // Selected book: glide to OPEN_POS, tilt back, swing front cover
          const moveT = smoothstep(openProgress, 0.0, 0.6);
          const openT = smoothstep(openProgress, 0.45, 1.0);

          x = lerp(shelfX, openX, moveT);
          y = lerp(shelfY, openY + book.height / 2, moveT);
          z = lerp(shelfZ, openZ, moveT);
          rotY = lerp(shelfRotY, 0, moveT); // -> cover-forward
          rotX = lerp(0, OPEN_TILT_X, moveT); // tip back
          openAngle = OPEN_ANGLE * easeInOutCubic(openT);
        } else {
          // Other books: step back into -Z, fade alpha, settle dip
          const dist = Math.abs(i - selectedIdx);
          const startOffset = clamp01(0.04 * dist);
          const fadeT = smoothstep(openProgress, startOffset, startOffset + 0.55);
          z = shelfZ - FALL_DEPTH * easeOutQuart(fadeT);
          rotX = -0.18 * fadeT;
          bookOpacity = 1 - fadeT;
        }
      }

      // ── HOVER EASING ───────────────────────────────────
      const wantsHover =
        (mode === 'browsing' || mode === 'entering') &&
        hoverIdx === i &&
        i !== selectedIdx;
      const targetH = wantsHover ? 1 : 0;
      const curH = hoverProgressRef.current[i] || 0;
      const diffH = targetH - curH;
      const newH = Math.abs(diffH) < 0.001 ? targetH : curH + diffH * hoverAlpha;
      hoverProgressRef.current[i] = newH;
      const hoverLift = newH * 0.18 * (1 - cov * 0.5);
      const hoverForward = newH * 0.12 * (1 - cov);
      y += hoverLift;
      z += hoverForward;

      // ── APPLY TRANSFORMS & OPACITY (skip traverse when unchanged, but always flush exact 0/1 boundaries) ──
      const normalizedOpacity = bookOpacity >= 0.999 ? 1.0 : bookOpacity;
      const prevOpacity = lastOpacitiesRef.current[i];
      const hitOpaqueBoundary = normalizedOpacity === 1.0 && prevOpacity !== 1.0;
      const hitHiddenBoundary = normalizedOpacity <= 0.01 && (prevOpacity === undefined || prevOpacity > 0.01);
      if (
        prevOpacity === undefined ||
        hitOpaqueBoundary ||
        hitHiddenBoundary ||
        Math.abs(prevOpacity - normalizedOpacity) > 0.005
      ) {
        applyGroupOpacity(g, normalizedOpacity, mode !== 'entering');
        lastOpacitiesRef.current[i] = normalizedOpacity;
      }
      g.visible = normalizedOpacity > 0.02; // Skip raycasting once transparent
      g.position.set(x, y, z);
      g.rotation.set(rotX, rotY, 0);

      if (pivot) {
        pivot.rotation.y = -openAngle; // -144° front cover swing forward & left
      }
    }

    // 3. Shelf Group Retreat During Open
    const sg = shelfGroupRef.current;
    if (sg) {
      const t =
        mode === 'opening' || mode === 'open' || mode === 'closing'
          ? smoothstep(openProgress, 0.05, 0.95)
          : 0;
      const eased = easeInOutCubic(t);
      sg.position.set(0, SHELF_OPEN_Y * eased, SHELF_OPEN_Z * eased);
      sg.visible = t < 0.95;
    }

    const sliderMoving = Math.abs(targetRef.current - positionRef.current) > 0.0005;
    let hoverAnimating = false;
    for (let i = 0; i < N; i++) {
      const value = hoverProgressRef.current[i];
      if (value > 0.001 && value < 0.999) {
        hoverAnimating = true;
        break;
      }
    }
    const interactionAnimating =
      mode === 'entering' ||
      mode === 'opening' ||
      mode === 'closing' ||
      (mode === 'browsing' && (sliderMoving || hoverAnimating));
    if (interactionAnimating) invalidate();
  });

  return null;
}

// ── HardbackScene Component ─────────────────────────────────────────────────
export interface HardbackSceneProps {
  books?: BookData[];
  isDark: boolean;
  isMobile: boolean;
  isSettled?: boolean;
  selectedIndex?: number;
  requestRenderRef: React.MutableRefObject<() => void>;
  onSceneReady?: () => void;
  onActiveIndexChange?: (idx: number) => void;
  positionRef: React.MutableRefObject<number>;
  targetRef: React.MutableRefObject<number>;
  modeRef: React.MutableRefObject<string>;
  selectedIndexRef: React.MutableRefObject<number>;
  openProgressRef: React.MutableRefObject<number>;
  enterProgressRef: React.MutableRefObject<number>;
  hoverIndexRef: React.MutableRefObject<number>;
  onBookClick: (index: number) => void;
  onBookHover: (index: number) => void;
  onBookOut: () => void;
}

const HardbackSceneComponent: React.FC<HardbackSceneProps> = ({
  books = BOOKS,
  isDark,
  isMobile,
  isSettled = true,
  selectedIndex = -1,
  requestRenderRef,
  onSceneReady,
  onActiveIndexChange,
  positionRef,
  targetRef,
  modeRef,
  selectedIndexRef,
  openProgressRef,
  enterProgressRef,
  hoverIndexRef,
  onBookClick,
  onBookHover,
  onBookOut,
}) => {
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const pivotRefs = useRef<(THREE.Group | null)[]>([]);
  const shelfGroupRef = useRef<THREE.Group>(null!);
  const [pageVisible, setPageVisible] = useState(true);
  const [canvasCreated, setCanvasCreated] = useState(false);

  const activeBooks = books && books.length > 0 ? books : BOOKS;

  // Time-slice mounting of 3D book meshes (2 books per rAF) so frame-1 canvas & GPU uploads never spike the main thread
  const [mountedBookCount, setMountedBookCount] = useState(() => Math.min(2, activeBooks.length));

  useEffect(() => {
    setMountedBookCount((prev) => Math.min(Math.max(prev, 2), activeBooks.length));
    if (activeBooks.length <= 2) return;
    let rafId = 0;
    let current = 2;
    const step = () => {
      current = Math.min(activeBooks.length, current + 2);
      setMountedBookCount(current);
      if (current < activeBooks.length) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [activeBooks.length]);

  useEffect(() => {
    const updateVisibility = () => setPageVisible(document.visibilityState === 'visible');
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  // Stable per-book callback table so scrolling/hover never creates new handlers on <Book>
  const bookHandlers = useMemo(
    () =>
      activeBooks.map((_, i) => ({
        groupRef: (g: THREE.Group | null) => {
          groupRefs.current[i] = g;
        },
        pivotRef: (p: THREE.Group | null) => {
          pivotRefs.current[i] = p;
        },
        onClick: (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          onBookClick(i);
        },
        onPointerOver: () => onBookHover(i),
        onPointerOut: () => onBookOut(),
      })),
    [activeBooks, onBookClick, onBookHover, onBookOut]
  );

  const dpr: [number, number] = !isMobile ? [1, 2] : [1.25, 2];
  const shadowMapSize = !isMobile ? 1024 : 512;
  const contactShadowResolutions = !isMobile ? [512, 256] : [256, 128];

  return (
    <Canvas
      frameloop={pageVisible ? 'demand' : 'never'}
      onCreated={({ invalidate }) => {
        requestRenderRef.current = invalidate;
        setCanvasCreated(true);
        invalidate();
      }}
      shadows={!isMobile ? VSM_SHADOWS_CONFIG : false}
      dpr={dpr}
      camera={CAMERA_CONFIG}
      gl={isMobile ? GL_CONFIG_MOBILE : GL_CONFIG_DESKTOP}
      style={CANVAS_STYLE}
    >
      <CameraRig />

      <Suspense fallback={null}>
        <StudioLights
          isDark={isDark}
          shadowMapSize={shadowMapSize}
          enableShadows={!isMobile}
          enableEnvironment={!isMobile}
        />

        {/* Soft Under-Book Contact Shadows + Desk-Bounded Directional Cast Shadows */}
        <group ref={shelfGroupRef}>
          {/* L1 — Pinpoint under-book grounding (renders only beneath actual books) */}
          <ContactShadows
            key={`l1-${isDark ? 'night' : 'day'}-${isMobile ? (isSettled ? 'settled' : 'entering') : 'desktop'}`}
            frames={isMobile ? 1 : Infinity}
            position={[0, SHELF_Y - 0.002, 0]}
            opacity={isDark ? 0.55 : 0.55}
            scale={9}
            blur={isDark ? 1.1 : 0.9}
            far={isDark ? 1.5 : 2.0}
            color={isDark ? '#000000' : '#1a0a04'}
            resolution={contactShadowResolutions[0]}
          />
          {/* L2 — Close soft penumbra (renders only beneath actual books) */}
          <ContactShadows
            key={`l2-${isDark ? 'night' : 'day'}-${isMobile ? (isSettled ? 'settled' : 'entering') : 'desktop'}`}
            frames={isMobile ? 1 : Infinity}
            position={[0, SHELF_Y - 0.004, 0]}
            opacity={isDark ? 0.26 : 0.35}
            scale={18}
            blur={isDark ? 2.8 : 2.5}
            far={isDark ? 2.8 : 3.5}
            color={isDark ? '#000000' : '#1a0a04'}
            resolution={contactShadowResolutions[1]}
          />
          {/* Directional Cast Shadow Receiver Plane (bounded to wooden desk top so shadows never spill off front edge) */}
          <mesh
            position={[0, SHELF_Y - 0.005, -1.2]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[44, 7]} />
            <shadowMaterial
              transparent
              depthWrite={false}
              opacity={isDark ? 0.18 : 0.24}
              color="#000000"
            />
          </mesh>
        </group>

        <BookManager
          books={activeBooks}
          positionRef={positionRef}
          targetRef={targetRef}
          modeRef={modeRef}
          selectedIndexRef={selectedIndexRef}
          openProgressRef={openProgressRef}
          enterProgressRef={enterProgressRef}
          hoverIndexRef={hoverIndexRef}
          groupRefs={groupRefs}
          pivotRefs={pivotRefs}
          shelfGroupRef={shelfGroupRef}
          isMobile={isMobile}
          requestRenderRef={requestRenderRef}
          onActiveIndexChange={onActiveIndexChange}
        />

        {activeBooks.slice(0, mountedBookCount).map((book, i) => {
          const handlers = bookHandlers[i];
          return (
            <Book
              key={book.id || `book-${i}`}
              book={book}
              loadInsidePages={i === selectedIndex}
              isMobile={isMobile}
              groupRef={handlers.groupRef}
              pivotRef={handlers.pivotRef}
              initialPosition={INITIAL_BOOK_POS}
              onClick={handlers.onClick}
              onPointerOver={handlers.onPointerOver}
              onPointerOut={handlers.onPointerOut}
            />
          );
        })}

        <SceneWarmup
          readyToWarm={canvasCreated && mountedBookCount >= activeBooks.length}
          onReady={onSceneReady}
        />
      </Suspense>
    </Canvas>
  );
};

export const HardbackScene = React.memo(HardbackSceneComponent);
