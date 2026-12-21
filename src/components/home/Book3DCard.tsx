'use client';

import React, { useRef, useState, useMemo, useEffect, Suspense } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import Link from 'next/link';
import type { MotionValue } from 'motion/react';
import { BookData, SPINE_WRAP_T } from '@/components/sections/hardback/hardback-data';
import {
  BOOK_IMAGE_CACHE,
  makeSpineTexture,
  makeCoverTexture,
  makeBackCoverTexture,
  preloadBookImage,
  PAGE_EDGE_COLOR,
  INNER_CREAM_COLOR,
} from '@/components/sections/hardback/hardback-textures';
import { getOptimizedCoverUrl } from '@/lib/image-optimization';
import {
  canRenderShelf, detectRenderQuality, disposeBookMaterials, localSnapshots, needsSnapshot,
  snapshotKey, REST_ANGLE_VARIANTS, type RenderQuality,
} from '@/lib/shelf-performance';

// ── Physically-Driven Specular Foil Glint Shader ──────────────────────────────
const sheenVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const sheenFragmentShader = `
  varying vec2 vUv;
  uniform float uProgress;
  uniform float uHover;
  uniform vec3 uColor;

  void main() {
    // Physical specular reflection wave that glides as the cover turns towards the light
    float glintPos = mix(-0.2, 1.25, uProgress);
    float diagonal = vUv.x * 0.68 + vUv.y * 0.32;
    
    // Broad, soft Gaussian-like curve for natural light diffusion on gold/cloth
    float dist = abs(diagonal - glintPos);
    float glint = smoothstep(0.40, 0.0, dist);
    
    // Soft vignette edge so it stays naturally within the cover margins
    float edge = smoothstep(0.02, 0.14, vUv.x) * smoothstep(0.98, 0.86, vUv.x) *
                 smoothstep(0.02, 0.14, vUv.y) * smoothstep(0.98, 0.86, vUv.y);
                 
    float alpha = glint * edge * uHover * 0.26;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

interface Book3DMeshProps {
  book: BookData;
  index: number;
  isHovered: boolean;
  showSheen: boolean;
  /** False while the shelf is off-screen — used to kick a render on re-entry. */
  active: boolean;
}

function Book3DMesh({ book, index, isHovered, showSheen, active }: Book3DMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const sheenMatRef = useRef<THREE.ShaderMaterial>(null);
  const progressRef = useRef(0);
  const invalidate = useThree((state) => state.invalidate);

  const W = 1.75;
  const H = 2.62;
  const D = book.spineThickness || 0.35;
  const COVER_T = 0.038;
  const PAGE_T = D - 2 * COVER_T;
  const PAGE_RECESS = 0.055;
  const xCenter = SPINE_WRAP_T / 2;

  // Textures memoized. The cover texture may redraw asynchronously once its
  // image decodes — the callback re-invalidates the demand render loop.
  const textures = useMemo(() => {
    const spineTex = makeSpineTexture(book);
    const coverTex = makeCoverTexture(book, invalidate);
    const backCoverTex = makeBackCoverTexture(book);

    return {
      spineTex,
      coverTex,
      backCoverTex,
    };
  }, [book]);

  // Living foil sheen material
  const livingSheenMaterial = useMemo(() => {
    const foilColor = new THREE.Color(book.foilColor || book.coverTextColor || '#e7b55f');
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uProgress: { value: 0 },
        uHover: { value: 0 },
        uColor: { value: foilColor },
      },
      vertexShader: sheenVertexShader,
      fragmentShader: sheenFragmentShader,
    });
  }, [book]);

  // Materials with enhanced PBR response for studio key/rim lighting
  const materials = useMemo(() => {
    // 1. Back Cover
    const backCoverMats: THREE.MeshStandardMaterial[] = [
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }), // +X
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }), // -X
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }), // +Y
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }), // -Y
      new THREE.MeshStandardMaterial({ color: INNER_CREAM_COLOR, roughness: 0.75 }), // +Z
      new THREE.MeshStandardMaterial({ map: textures.backCoverTex, roughness: 0.52, metalness: 0.15 }), // -Z
    ];

    // 2. Page Block: Warm aged deckle-edge
    const pageBlockMats: THREE.MeshStandardMaterial[] = [
      new THREE.MeshStandardMaterial({ color: PAGE_EDGE_COLOR, roughness: 0.92 }), // +X
      new THREE.MeshStandardMaterial({ color: PAGE_EDGE_COLOR, roughness: 0.92 }), // -X
      new THREE.MeshStandardMaterial({ color: PAGE_EDGE_COLOR, roughness: 0.92 }), // +Y
      new THREE.MeshStandardMaterial({ color: PAGE_EDGE_COLOR, roughness: 0.92 }), // -Y
      new THREE.MeshStandardMaterial({ color: PAGE_EDGE_COLOR, roughness: 0.92 }), // +Z
      new THREE.MeshStandardMaterial({ color: PAGE_EDGE_COLOR, roughness: 0.92 }), // -Z
    ];

    // 3. Front Cover: Clothboard with lustrous metallic foil reflections
    const frontCoverMats: THREE.MeshStandardMaterial[] = [
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }), // +X
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }), // -X
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }), // +Y
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }), // -Y
      new THREE.MeshStandardMaterial({
        map: textures.coverTex,
        roughness: 0.46,
        metalness: 0.22,
      }), // +Z (foil cover)
      new THREE.MeshStandardMaterial({ color: INNER_CREAM_COLOR, roughness: 0.75 }), // -Z
    ];

    // 4. Spine Wrap: Embossed cloth with gilded bands
    const spineWrapMats: THREE.MeshStandardMaterial[] = [
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }), // +X
      new THREE.MeshStandardMaterial({
        map: textures.spineTex,
        roughness: 0.48,
        metalness: 0.2,
      }), // -X (spine)
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }), // +Y
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }), // -Y
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }), // +Z
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }), // -Z
    ];

    return {
      backCoverMats,
      pageBlockMats,
      frontCoverMats,
      spineWrapMats,
    };
  }, [book, textures]);

  // Organic individual resting angles for a natural exhibition display
  const restAngles = useMemo(() => {
    const variants = [
      { y: -0.38, x: 0.08, z: -0.035 },
      { y: -0.44, x: 0.10, z: -0.048 },
      { y: -0.35, x: 0.07, z: -0.028 },
      { y: -0.41, x: 0.09, z: -0.042 },
      { y: -0.37, x: 0.08, z: -0.032 },
    ];
    return variants[index % variants.length];
  }, [index]);

  // Kick a frame whenever interaction state changes (hover in/out, shelf
  // re-entering the viewport) — the convergence loop below keeps rendering
  // until the springs settle, then the loop parks itself.
  useEffect(() => {
    invalidate();
  }, [isHovered, active, invalidate]);

  useFrame((_, delta) => {
    if (!active || !groupRef.current) return;

    // Clamp delta: in demand mode the first frame after a long park carries
    // the full elapsed time, which would make damp() leap straight to its
    // target (perceived as a "snap"). A ≤33ms step keeps every transition
    // buttery regardless of how long the loop was parked.
    const dt = Math.min(delta, 1 / 30);

    // Luxurious weighted spring inertia
    const targetRotY = isHovered ? 0.0 : restAngles.y;
    const targetRotX = isHovered ? 0.0 : restAngles.x;
    const targetRotZ = isHovered ? 0.0 : restAngles.z;
    const targetPosY = isHovered ? 0.12 : 0.0;
    const targetPosZ = isHovered ? 0.42 : 0.0;

    groupRef.current.rotation.y = THREE.MathUtils.damp(groupRef.current.rotation.y, targetRotY, 5.5, dt);
    groupRef.current.rotation.x = THREE.MathUtils.damp(groupRef.current.rotation.x, targetRotX, 5.5, dt);
    groupRef.current.rotation.z = THREE.MathUtils.damp(groupRef.current.rotation.z, targetRotZ, 5.5, dt);
    groupRef.current.position.y = THREE.MathUtils.damp(groupRef.current.position.y, targetPosY, 5.5, dt);
    groupRef.current.position.z = THREE.MathUtils.damp(groupRef.current.position.z, targetPosZ, 5.5, dt);

    // Physical motion-driven glint progress (only glints smoothly as the book rotates)
    const targetProgress = isHovered ? 1.0 : 0.0;
    progressRef.current = THREE.MathUtils.damp(progressRef.current, targetProgress, 4.5, dt);

    if (sheenMatRef.current) {
      sheenMatRef.current.uniforms.uProgress.value = progressRef.current;
      sheenMatRef.current.uniforms.uHover.value = progressRef.current;
    }

    // Demand-mode loop: keep requesting frames while the springs are still in
    // motion; once converged, stop invalidating and the render loop parks.
    const stillMoving =
      Math.abs(groupRef.current.rotation.y - targetRotY) > 1e-3 ||
      Math.abs(groupRef.current.rotation.x - targetRotX) > 1e-3 ||
      Math.abs(groupRef.current.rotation.z - targetRotZ) > 1e-3 ||
      Math.abs(groupRef.current.position.y - targetPosY) > 1e-3 ||
      Math.abs(groupRef.current.position.z - targetPosZ) > 1e-3 ||
      Math.abs(progressRef.current - targetProgress) > 1e-3;
    if (stillMoving) invalidate();
  });

  return (
    <group
      ref={groupRef}
      position={[0, 0, 0]}
      rotation={[restAngles.x, restAngles.y, restAngles.z]}
    >
      {/* Back Cover Board */}
      <mesh
        position={[xCenter, 0, -D / 2 + COVER_T / 2]}
        material={materials.backCoverMats}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W, H, COVER_T]} />
      </mesh>

      {/* Recessed Page Block */}
      <mesh
        position={[xCenter - PAGE_RECESS / 2, 0, 0]}
        material={materials.pageBlockMats}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W - PAGE_RECESS, H - PAGE_RECESS * 2, PAGE_T]} />
      </mesh>

      {/* Spine Wrap */}
      <mesh
        position={[xCenter - W / 2 - SPINE_WRAP_T / 2, 0, 0]}
        material={materials.spineWrapMats}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[SPINE_WRAP_T, H, D]} />
      </mesh>

      {/* Front Cover Board */}
      <mesh
        position={[xCenter, 0, D / 2 - COVER_T / 2]}
        material={materials.frontCoverMats}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W, H, COVER_T]} />
      </mesh>

      {/* Touch devices do not hover, so avoid compiling this extra shader for
          every homepage book canvas. */}
      {showSheen && (
        <mesh
          position={[xCenter, 0, D / 2 + 0.002]}
          material={livingSheenMaterial}
          ref={(m) => {
            if (m) sheenMatRef.current = m.material as THREE.ShaderMaterial;
          }}
        >
          <planeGeometry args={[W, H]} />
        </mesh>
      )}
    </group>
  );
}

export interface Book3DCardProps {
  book: BookData;
  index: number;
  /** When true, the WebGL render loop is fully parked (frameloop="never"). */
  paused?: boolean;
}

const noopEvents: any = () => ({
  enabled: false,
  priority: 0,
  handlers: {},
  connect: () => { },
  disconnect: () => { },
  update: () => { },
});

function isBookCoverCached(coverImage?: string): boolean {
  if (!coverImage) return true;
  if (typeof window === 'undefined') return false;
  const optimizedUrl = getOptimizedCoverUrl(coverImage, 800);
  const cached = BOOK_IMAGE_CACHE.get(optimizedUrl) || BOOK_IMAGE_CACHE.get(coverImage);
  return Boolean(cached && cached.complete && cached.naturalWidth > 0);
}

export function Book3DCard({ book, index, paused = false }: Book3DCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [renderQuality, setRenderQuality] = useState<RenderQuality>(detectRenderQuality);
  const [coverReady, setCoverReady] = useState<boolean>(() => isBookCoverCached(book.coverImage));

  useEffect(() => {
    const updateQuality = () => {
      setRenderQuality(detectRenderQuality());
    };

    updateQuality();
    window.addEventListener('resize', updateQuality);
    return () => window.removeEventListener('resize', updateQuality);
  }, []);

  useEffect(() => {
    if (!book.coverImage || isBookCoverCached(book.coverImage)) {
      setCoverReady(true);
      return;
    }

    let active = true;
    const optimizedUrl = getOptimizedCoverUrl(book.coverImage, 800);
    preloadBookImage(optimizedUrl).then(() => {
      if (active) setCoverReady(true);
    });

    return () => {
      active = false;
    };
  }, [book.coverImage]);

  // Mobile cover typography stays sharp. We reduce the expensive shadow pass
  // instead of dropping the canvas to a visibly soft DPR of 1.
  // Keep the same 3D composition on every device; only the GPU workload scales.
  // The lower bound of 1 keeps cover artwork crisp rather than blurry.
  const dpr: [number, number] =
    renderQuality === 'desktop' ? [1, 2] : renderQuality === 'low' ? [1, 1.25] : [1, 1.5];
  const isDesktopQuality = renderQuality === 'desktop';
  const enableShadows = renderQuality === 'desktop';
  const enableRimLight = renderQuality !== 'low';
  const enablePointLight = renderQuality === 'desktop';

  return (
    <div
      className="group relative block h-117.5 w-75 shrink-0 md:h-130 md:w-82.5 select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Link
        href="/editors-shelf"
        className="relative block w-full h-full"
        aria-label={`${book.title} by ${book.author} — view 3D volume`}
      >
        {/* Soft, rich ambient contact drop shadow */}
        <div
          aria-hidden
          className={`absolute -bottom-5 left-1/2 h-8 w-[72%] -translate-x-1/2 rounded-[100%] bg-black/45 blur-xl transition-all duration-700 ease-out ${isHovered ? 'scale-110 opacity-70 blur-2xl' : 'scale-95 opacity-35'
            }`}
        />

        {/* 3D Canvas with Studio 3-Point Exhibition Lighting & ACES Filmic Tone Mapping.
            Demand-mode render loop: renders on mount and whenever interaction or
            the spring motion requires it, then parks itself. */}
        <div className="relative w-full h-full cursor-pointer overflow-visible">
          {coverReady && (
            <Canvas
              events={noopEvents}
              frameloop="demand"
              shadows={enableShadows ? { type: THREE.PCFShadowMap } : false}
              dpr={dpr}
              camera={{ position: [0, -0.04, 6.4], fov: 32 }}
              gl={{
                antialias: true,
                alpha: true,
                stencil: false,
                powerPreference: 'high-performance',
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.12,
              }}
              className="w-full h-full pointer-events-none"
            >
              {/* Studio Hemisphere Ambient Fill */}
              <hemisphereLight args={['#fff8ea', '#6e5848', 1.8]} />

              {/* Warm Key Light (Casts soft directional shadows and specular highlights on foil) */}
              <directionalLight
                position={[4.5, 7.0, 5.5]}
                intensity={3.4}
                color="#fff6e7"
                castShadow={enableShadows}
                shadow-bias={-0.0005}
              />

              {/* Cool Studio Rim Light (Highlights spine edge and cloth texture) */}
              {enableRimLight && (
                <directionalLight position={[-5.0, 3.5, -4.0]} intensity={2.2} color="#c8d5e5" />
              )}

              {/* Warm Under-Bounce Fill */}
              {enablePointLight && (
                <pointLight position={[-2.0, -1.6, 3.5]} intensity={1.1} color="#d79b72" />
              )}

              <Suspense fallback={null}>
                <Book3DMesh
                  book={book}
                  index={index}
                  isHovered={isHovered}
                  showSheen={isDesktopQuality}
                  active={!paused}
                />
              </Suspense>
            </Canvas>
          )}
        </div>
      </Link>
    </div>
  );
}

// ── Shared Single-Canvas Shelf Renderer (1 WebGL context for all 5 books) ────

let sharedPageBlockMats: THREE.MeshStandardMaterial[] | null = null;
function getSharedPageBlockMats(): THREE.MeshStandardMaterial[] {
  if (!sharedPageBlockMats) {
    sharedPageBlockMats = Array.from(
      { length: 6 },
      () => new THREE.MeshStandardMaterial({ color: PAGE_EDGE_COLOR, roughness: 0.92 })
    );
  }
  return sharedPageBlockMats;
}

interface ShelfBookMeshProps {
  book: BookData;
  index: number;
  showSheen: boolean;
  setGroupRef: (el: THREE.Group | null) => void;
  setSheenRef: (mat: THREE.ShaderMaterial | null) => void;
}

function ShelfBookMesh({
  book,
  index,
  showSheen,
  setGroupRef,
  setSheenRef,
}: ShelfBookMeshProps) {
  const invalidate = useThree((state) => state.invalidate);

  const W = 1.75;
  const H = 2.62;
  const D = book.spineThickness || 0.35;
  const COVER_T = 0.038;
  const PAGE_T = D - 2 * COVER_T;
  const PAGE_RECESS = 0.055;
  const xCenter = SPINE_WRAP_T / 2;

  const restAngles = REST_ANGLE_VARIANTS[index % REST_ANGLE_VARIANTS.length];

  const textures = useMemo(() => {
    const spineTex = makeSpineTexture(book);
    const coverTex = makeCoverTexture(book, invalidate);
    return { spineTex, coverTex };
  }, [book, invalidate]);

  const livingSheenMaterial = useMemo(() => {
    if (!showSheen) return null;
    const foilColor = new THREE.Color(book.foilColor || book.coverTextColor || '#e7b55f');
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uProgress: { value: 0 },
        uHover: { value: 0 },
        uColor: { value: foilColor },
      },
      vertexShader: sheenVertexShader,
      fragmentShader: sheenFragmentShader,
    });
  }, [book, showSheen]);

  const materials = useMemo(() => {
    const backCoverMats: THREE.MeshStandardMaterial[] = [
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: INNER_CREAM_COLOR, roughness: 0.75 }),
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.6 }),
    ];

    const frontCoverMats: THREE.MeshStandardMaterial[] = [
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
      new THREE.MeshStandardMaterial({
        map: textures.coverTex,
        roughness: 0.46,
        metalness: 0.22,
      }),
      new THREE.MeshStandardMaterial({ color: INNER_CREAM_COLOR, roughness: 0.75 }),
    ];

    const spineWrapMats: THREE.MeshStandardMaterial[] = [
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({
        map: textures.spineTex,
        roughness: 0.48,
        metalness: 0.2,
      }),
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
    ];

    return {
      backCoverMats,
      pageBlockMats: getSharedPageBlockMats(),
      frontCoverMats,
      spineWrapMats,
    };
  }, [book, textures]);

  // The page block and textures are shared; these material arrays are per book.
  useEffect(() => () => disposeBookMaterials(materials), [materials]);
  useEffect(() => () => livingSheenMaterial?.dispose(), [livingSheenMaterial]);

  const localGroupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    if (localGroupRef.current) {
      localGroupRef.current.rotation.set(restAngles.x, restAngles.y, restAngles.z);
      localGroupRef.current.position.set(0, 0, 0);
    }
    invalidate();
  }, [restAngles, invalidate]);

  return (
    <group
      ref={(el) => {
        localGroupRef.current = el;
        setGroupRef(el);
      }}
      visible={false}
    >
      <mesh
        position={[xCenter, 0, -D / 2 + COVER_T / 2]}
        material={materials.backCoverMats}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W, H, COVER_T]} />
      </mesh>

      <mesh
        position={[xCenter - PAGE_RECESS / 2, 0, 0]}
        material={materials.pageBlockMats}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W - PAGE_RECESS, H - PAGE_RECESS * 2, PAGE_T]} />
      </mesh>

      <mesh
        position={[xCenter - W / 2 - SPINE_WRAP_T / 2, 0, 0]}
        material={materials.spineWrapMats}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[SPINE_WRAP_T, H, D]} />
      </mesh>

      <mesh
        position={[xCenter, 0, D / 2 - COVER_T / 2]}
        material={materials.frontCoverMats}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W, H, COVER_T]} />
      </mesh>

      {livingSheenMaterial && (
        <mesh
          position={[xCenter, 0, D / 2 + 0.002]}
          material={livingSheenMaterial}
          ref={(m) => {
            setSheenRef(m ? (m.material as THREE.ShaderMaterial) : null);
          }}
        >
          <planeGeometry args={[W, H]} />
        </mesh>
      )}
    </group>
  );
}

interface ShelfScissorRendererProps {
  books: BookData[];
  slotRefs: React.MutableRefObject<(HTMLDivElement | null)[]>;
  groupRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  sheenRefs: React.MutableRefObject<(THREE.ShaderMaterial | null)[]>;
  hoveredIndex: number | null;
  scrollX: MotionValue<number>;
  active: boolean;
  isMobile: boolean;
  onMobileFocusChange?: (index: number | null) => void;
  decodedSnapshots: React.RefObject<Set<string>>;
  renderQuality: RenderQuality;
  onWebGLReady?: () => void;
}

function ShelfScissorRenderer({
  books,
  slotRefs,
  groupRefs,
  sheenRefs,
  hoveredIndex,
  scrollX,
  active,
  isMobile,
  onMobileFocusChange,
  decodedSnapshots,
  renderQuality,
  onWebGLReady,
}: ShelfScissorRendererProps) {
  const booksCount = books.length;
  const { gl, scene, camera, invalidate } = useThree();
  const progressRefs = useRef<number[]>(Array.from({ length: booksCount }, () => 0));
  const lastMobileFocusRef = useRef<number | null>(null);
  const notifiedReadyRef = useRef(false);
  const captureEnabledRef = useRef(false);
  const encodingRef = useRef(false);
  const failedCaptures = useRef(new Set<string>());

  useEffect(() => {
    const prevAutoClear = gl.autoClear;
    gl.autoClear = false;
    gl.setClearColor(0x000000, 0);
    return () => {
      gl.autoClear = prevAutoClear;
      gl.setScissorTest(false);
    };
  }, [gl]);

  // Submit shader links while the shelf is approaching. compile() queues the
  // programs without polling disposed materials if navigation interrupts warmup.
  useEffect(() => {
    if (active || notifiedReadyRef.current || document.hidden) return;
    let frame = requestAnimationFrame(() => {
      if (document.hidden || gl.getContext().isContextLost()) return;
      gl.compile(scene, camera);
      // Spread first-use uploads over separate frames, nearest books first.
      const maps = new Set<THREE.Texture>();
      scene.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        const list = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of list) {
          if (material.map) maps.add(material.map);
        }
      });
      const pending = maps.values();
      const upload = () => {
        if (document.hidden || gl.getContext().isContextLost()) return;
        const next = pending.next();
        if (next.done) return;
        gl.initTexture(next.value);
        frame = requestAnimationFrame(upload);
      };
      frame = requestAnimationFrame(upload);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, books, camera, gl, scene, renderQuality]);

  // Let scrolling and hover take priority over the optional GPU readback.
  useEffect(() => {
    captureEnabledRef.current = false;
    if (!active || hoveredIndex !== null) return;
    let timer: number;
    let idleId: number | undefined;
    const cancel = () => {
      captureEnabledRef.current = false;
      window.clearTimeout(timer);
      if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
    };
    const enable = () => {
      captureEnabledRef.current = true;
      invalidate();
    };
    const schedule = (delay: number) => {
      cancel();
      timer = window.setTimeout(() => {
        if (window.requestIdleCallback) idleId = window.requestIdleCallback(enable, { timeout: 1500 });
        else enable();
      }, delay);
    };
    schedule(1200);
    const deferCapture = () => schedule(300);
    const unsubscribe = scrollX.on('change', deferCapture);
    window.addEventListener('scroll', deferCapture, { passive: true });
    return () => {
      window.removeEventListener('scroll', deferCapture);
      cancel();
      unsubscribe();
    };
  }, [active, hoveredIndex, invalidate, scrollX]);

  useEffect(() => {
    if (!active) return;
    // R3F already batches invalidations into the next render frame.
    const unsubscribe = scrollX.on('change', () => invalidate());
    const onResize = () => invalidate();
    window.addEventListener('resize', onResize);

    // Ensure a render fires the instant the first book slot enters the viewport
    // (before horizontal scrollX begins changing).
    const firstSlot = slotRefs.current[0];
    let slotObserver: IntersectionObserver | undefined;
    if (firstSlot && typeof IntersectionObserver !== 'undefined') {
      slotObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            invalidate();
          }
        },
        { rootMargin: '25% 0px 25% 0px' }
      );
      slotObserver.observe(firstSlot);
    }

    return () => {
      unsubscribe();
      window.removeEventListener('resize', onResize);
      slotObserver?.disconnect();
    };
  }, [scrollX, slotRefs, invalidate, active]);

  useEffect(() => {
    invalidate();
  }, [hoveredIndex, active, booksCount, invalidate]);

  // Priority 1 disables R3F's default full-canvas render pass so only scissored slots render.
  useFrame((_, delta) => {
    if (!canRenderShelf(active, document.hidden)) return;
    const canvasEl = gl.domElement;
    const canvasRect = canvasEl.getBoundingClientRect();
    if (canvasRect.width === 0 || canvasRect.height === 0) return;

    const dt = Math.min(delta, 1 / 30);
    const poseAlpha = 1 - Math.exp(-5.5 * dt);
    const sheenAlpha = 1 - Math.exp(-4.5 * dt);
    let anyMoving = false;
    let renderedAny = false;

    const persp = camera as THREE.PerspectiveCamera;

    // 1. Capture at most one un-cached resting 3D book snapshot per idle frame
    // (only after initial render has settled) so first-visit load stays fast.
    if (captureEnabledRef.current && !encodingRef.current && hoveredIndex === null) {
      for (let j = 0; j < booksCount; j++) {
        const book = books[j];
        const group = groupRefs.current[j];
        const slotEl = slotRefs.current[j];
        if (!book || !group || !slotEl) continue;

        const snapKey = snapshotKey(book, j, renderQuality);
        if (!needsSnapshot(snapKey, decodedSnapshots.current, failedCaptures.current)) continue;

        const optimizedCover = book.coverImage ? getOptimizedCoverUrl(book.coverImage, 800) : '';
        const coverLoaded =
          !optimizedCover ||
          Boolean(
            BOOK_IMAGE_CACHE.get(optimizedCover)?.complete ||
              (book.coverImage && BOOK_IMAGE_CACHE.get(book.coverImage)?.complete)
          );
        if (!coverLoaded) continue;

        const capW = slotEl.offsetWidth || 330;
        const capH = slotEl.offsetHeight || 520;
        if (capW <= 0 || capH <= 0 || capW > canvasRect.width || capH > canvasRect.height) continue;

        const rest = REST_ANGLE_VARIANTS[j % REST_ANGLE_VARIANTS.length];
        const prevRx = group.rotation.x;
        const prevRy = group.rotation.y;
        const prevRz = group.rotation.z;
        const prevPy = group.position.y;
        const prevPz = group.position.z;

        group.rotation.set(rest.x, rest.y, rest.z);
        group.position.set(0, 0, 0);

        if (Math.abs(persp.aspect - capW / capH) > 1e-4) {
          persp.aspect = capW / capH;
          persp.updateProjectionMatrix();
        }

        gl.setScissorTest(false);
        gl.setClearColor(0x000000, 0);
        gl.clear(true, true, true);
        gl.setScissorTest(true);
        gl.setViewport(0, 0, capW, capH);
        gl.setScissor(0, 0, capW, capH);
        gl.clearDepth();

        group.visible = true;
        gl.render(scene, persp);
        group.visible = false;

        try {
          const pixelRatio = gl.getPixelRatio();
          const sx = 0;
          const sw = Math.round(capW * pixelRatio);
          const sh = Math.round(capH * pixelRatio);
          const sy = gl.domElement.height - sh;
          if (sw > 0 && sh > 0 && sy >= 0 && sw <= gl.domElement.width) {
            const out = document.createElement('canvas');
            out.width = sw;
            out.height = sh;
            const outCtx = out.getContext('2d');
            if (outCtx) {
              outCtx.drawImage(gl.domElement, sx, sy, sw, sh, 0, 0, sw, sh);
              encodingRef.current = true;
              out.toBlob((blob) => {
                const finish = (value?: string) => {
                  if (value) localSnapshots.set(snapKey, value);
                  else failedCaptures.current.add(snapKey);
                  encodingRef.current = false;
                  if (captureEnabledRef.current) invalidate();
                };
                if (!blob?.size) return finish();
                const reader = new FileReader();
                reader.onloadend = () => finish(typeof reader.result === 'string' ? reader.result : undefined);
                reader.readAsDataURL(blob);
              }, 'image/webp', 0.92);
            }
          }
        } catch {
          encodingRef.current = false;
          failedCaptures.current.add(snapKey);
        }

        group.rotation.set(prevRx, prevRy, prevRz);
        group.position.set(0, prevPy, prevPz);
        break;
      }
    }

    gl.setScissorTest(false);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, true, true);
    gl.setScissorTest(true);

    // Pre-measure slots once per frame so mobile can focus the book nearest viewport center
    const slotRects: (DOMRect | null)[] = Array.from({ length: booksCount }, (_, i) => {
      const slotEl = slotRefs.current[i];
      return slotEl ? slotEl.getBoundingClientRect() : null;
    });

    let mobileFocusedIdx: number | null = null;
    if (isMobile && active) {
      const viewportCenterX = canvasRect.left + canvasRect.width / 2;
      let bestDist = Infinity;
      for (let i = 0; i < booksCount; i++) {
        const rect = slotRects[i];
        if (!rect || rect.width <= 0) continue;
        const bookCenterX = rect.left + rect.width / 2;
        const dist = Math.abs(bookCenterX - viewportCenterX);
        if (dist < rect.width * 0.52 && dist < bestDist) {
          bestDist = dist;
          mobileFocusedIdx = i;
        }
      }
      if (mobileFocusedIdx !== lastMobileFocusRef.current) {
        lastMobileFocusRef.current = mobileFocusedIdx;
        onMobileFocusChange?.(mobileFocusedIdx);
      }
    } else if (lastMobileFocusRef.current !== null) {
      lastMobileFocusRef.current = null;
      onMobileFocusChange?.(null);
    }

    for (let i = 0; i < booksCount; i++) {
      const group = groupRefs.current[i];
      const rect = slotRects[i];
      if (!group || !rect) continue;

      const isHovered = isMobile ? mobileFocusedIdx === i : hoveredIndex === i;
      const rest = REST_ANGLE_VARIANTS[i % REST_ANGLE_VARIANTS.length];
      const targetRotY = isHovered ? 0.0 : rest.y;
      const targetRotX = isHovered ? 0.0 : rest.x;
      const targetRotZ = isHovered ? 0.0 : rest.z;
      const targetPosY = isHovered ? 0.12 : 0.0;
      const targetPosZ = isHovered ? 0.42 : 0.0;
      const targetProgress = isHovered ? 1.0 : 0.0;

      if (active) {
        group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetRotY, poseAlpha);
        group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, targetRotX, poseAlpha);
        group.rotation.z = THREE.MathUtils.lerp(group.rotation.z, targetRotZ, poseAlpha);
        group.position.y = THREE.MathUtils.lerp(group.position.y, targetPosY, poseAlpha);
        group.position.z = THREE.MathUtils.lerp(group.position.z, targetPosZ, poseAlpha);

        const prevProg = progressRefs.current[i] ?? 0;
        const nextProg = THREE.MathUtils.lerp(prevProg, targetProgress, sheenAlpha);
        progressRefs.current[i] = nextProg;

        const sheenMat = sheenRefs.current[i];
        if (sheenMat) {
          sheenMat.uniforms.uProgress.value = nextProg;
          sheenMat.uniforms.uHover.value = nextProg;
        }

        const stillMoving =
          Math.abs(group.rotation.y - targetRotY) > 1e-3 ||
          Math.abs(group.rotation.x - targetRotX) > 1e-3 ||
          Math.abs(group.rotation.z - targetRotZ) > 1e-3 ||
          Math.abs(group.position.y - targetPosY) > 1e-3 ||
          Math.abs(group.position.z - targetPosZ) > 1e-3 ||
          Math.abs(nextProg - targetProgress) > 1e-3;
        if (stillMoving) anyMoving = true;
      }

      const left = rect.left - canvasRect.left;
      const width = rect.width;
      const height = rect.height;
      const bottom = canvasRect.bottom - rect.bottom;

      if (
        width <= 0 ||
        height <= 0 ||
        left + width <= 0 ||
        left >= canvasRect.width ||
        bottom + height <= 0 ||
        bottom >= canvasRect.height
      ) {
        continue;
      }

      const aspect = width / height;
      if (Math.abs(persp.aspect - aspect) > 1e-4) {
        persp.aspect = aspect;
        persp.updateProjectionMatrix();
      }

      gl.setViewport(left, bottom, width, height);
      gl.setScissor(left, bottom, width, height);
      gl.clearDepth();

      group.visible = true;
      gl.render(scene, persp);
      group.visible = false;
      renderedAny = true;
    }

    gl.setScissorTest(false);

    if (renderedAny && !notifiedReadyRef.current) {
      notifiedReadyRef.current = true;
      requestAnimationFrame(() => onWebGLReady?.());
    }

    if (anyMoving && active) {
      invalidate();
    }
  }, 1);

  return null;
}

export interface BookShelfCanvasProps {
  books: BookData[];
  slotRefs: React.MutableRefObject<(HTMLDivElement | null)[]>;
  hoveredIndex: number | null;
  scrollX: MotionValue<number>;
  paused?: boolean;
  onMobileFocusChange?: (index: number | null) => void;
  decodedSnapshots: React.RefObject<Set<string>>;
  renderQuality: RenderQuality;
  onWebGLReady?: () => void;
}

export function BookShelfCanvas({
  books,
  slotRefs,
  hoveredIndex,
  scrollX,
  paused = false,
  onMobileFocusChange,
  decodedSnapshots,
  renderQuality,
  onWebGLReady,
}: BookShelfCanvasProps) {
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const sheenRefs = useRef<(THREE.ShaderMaterial | null)[]>([]);

  const dpr: [number, number] =
    renderQuality === 'desktop' ? [1, 2] : renderQuality === 'low' ? [1, 1.25] : [1, 1.5];
  const isDesktopQuality = renderQuality === 'desktop';
  const enableShadows = renderQuality === 'desktop';
  const enableRimLight = renderQuality !== 'low';
  const enablePointLight = renderQuality === 'desktop';

  return (
    <Canvas
      events={noopEvents}
      frameloop="demand"
      shadows={enableShadows ? { type: THREE.PCFShadowMap } : false}
      dpr={dpr}
      camera={{ position: [0, -0.04, 6.4], fov: 32 }}
      gl={{
        antialias: true,
        alpha: true,
        stencil: false,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.12,
      }}
      style={{ pointerEvents: 'none' }}
      className="pointer-events-none h-full w-full"
    >
      <hemisphereLight args={['#fff8ea', '#6e5848', 1.8]} />
      <directionalLight
        position={[4.5, 7.0, 5.5]}
        intensity={3.4}
        color="#fff6e7"
        castShadow={enableShadows}
        shadow-bias={-0.0005}
      />
      {enableRimLight && (
        <directionalLight position={[-5.0, 3.5, -4.0]} intensity={2.2} color="#c8d5e5" />
      )}
      {enablePointLight && (
        <pointLight position={[-2.0, -1.6, 3.5]} intensity={1.1} color="#d79b72" />
      )}

      <Suspense fallback={null}>
        {books.map((book, i) => (
          <ShelfBookMesh
            key={book.id || `shelf-book-${i}`}
            book={book}
            index={i}
            showSheen={isDesktopQuality}
            setGroupRef={(el) => {
              groupRefs.current[i] = el;
            }}
            setSheenRef={(mat) => {
              sheenRefs.current[i] = mat;
            }}
          />
        ))}
      </Suspense>

      <ShelfScissorRenderer
        books={books}
        slotRefs={slotRefs}
        groupRefs={groupRefs}
        sheenRefs={sheenRefs}
        hoveredIndex={hoveredIndex}
        scrollX={scrollX}
        decodedSnapshots={decodedSnapshots}
        renderQuality={renderQuality}
        active={!paused}
        isMobile={!isDesktopQuality}
        onMobileFocusChange={onMobileFocusChange}
        onWebGLReady={onWebGLReady}
      />
    </Canvas>
  );
}
