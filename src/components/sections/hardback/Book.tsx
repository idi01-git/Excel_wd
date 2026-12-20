'use client';

import React, { useMemo, useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useThree } from '@react-three/fiber';
import {
  BookData,
  COVER_THICK,
  SPINE_WRAP_T,
  PAGE_INSET,
} from './hardback-data';
import {
  makeSpineTexture,
  makeCoverTexture,
  makeBackCoverTexture,
  makeInsidePageTexture,
  makeInsideCoverTexture,
  PAGE_EDGE_COLOR,
  INNER_CREAM_COLOR,
} from './hardback-textures';

import { coverBox, pageBox, spineBox } from './book-geometry';

interface BookProps {
  book: BookData;
  loadInsidePages?: boolean;
  isMobile?: boolean;
  groupRef?: (node: THREE.Group | null) => void;
  pivotRef?: (node: THREE.Group | null) => void;
  initialPosition?: [number, number, number];
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onPointerOver?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: (e: ThreeEvent<PointerEvent>) => void;
}

const BookComponent: React.FC<BookProps> = ({
  book,
  loadInsidePages = false,
  isMobile = false,
  groupRef,
  pivotRef,
  initialPosition = [0, 0, 0],
  onClick,
  onPointerOver,
  onPointerOut,
}) => {
  const invalidate = useThree((state) => state.invalidate);
  const localGroupRef = useRef<THREE.Group | null>(null);
  const initialPosAppliedRef = useRef(false);
  const W = book.width;
  const H = book.height;
  const D = book.spineThickness;
  const PAGE_T = D - 2 * COVER_THICK;
  const PAGE_T_SAFE = Math.max(0.02, PAGE_T - 0.002);
  const xCenter = SPINE_WRAP_T / 2;

  // Apply initialPosition & initial hidden state strictly once on mount so React re-renders never reset animated book transforms
  useLayoutEffect(() => {
    if (!initialPosAppliedRef.current && localGroupRef.current) {
      localGroupRef.current.position.set(
        initialPosition[0],
        initialPosition[1],
        initialPosition[2]
      );
      localGroupRef.current.visible = false;
      initialPosAppliedRef.current = true;
    }
  }, [initialPosition]);

  // Outer textures cached globally; inside spread pages generated lazily when opened
  const outerTextures = useMemo(() => {
    const spineTex = makeSpineTexture(book, invalidate);
    const coverTex = makeCoverTexture(book, invalidate);
    const backCoverTex = makeBackCoverTexture(book);

    return {
      spineTex,
      coverTex,
      backCoverTex,
    };
  }, [book, invalidate]);

  const insideTextures = useMemo(() => {
    if (!loadInsidePages) return null;
    return {
      insidePageTex: makeInsidePageTexture(book),
      insideCoverTex: makeInsideCoverTexture(book),
    };
  }, [book, loadInsidePages]);

  // Deduplicated per-book materials (9 unique materials -> 24 box face slots)
  // while keeping exact roughness/metalness per face and per-book independent opacity
  const materials = useMemo(() => {
    const coverEdgeMat = new THREE.MeshStandardMaterial({
      color: book.coverColor,
      roughness: 0.7,
      transparent: false,
      depthWrite: true,
    });
    const spineEdgeMat = new THREE.MeshStandardMaterial({
      color: book.spineColor,
      roughness: 0.6,
      transparent: false,
      depthWrite: true,
    });
    const backCoverInnerMat = new THREE.MeshStandardMaterial({
      color: INNER_CREAM_COLOR,
      roughness: 0.7,
      transparent: false,
      depthWrite: true,
    });
    const backCoverOuterMat = new THREE.MeshStandardMaterial({
      map: outerTextures.backCoverTex,
      roughness: 0.58,
      metalness: 0.08,
      transparent: false,
      depthWrite: true,
    });
    const pageEdgeMat = new THREE.MeshStandardMaterial({
      color: PAGE_EDGE_COLOR,
      roughness: 0.95,
      transparent: false,
      depthWrite: true,
    });
    const insidePageMat = new THREE.MeshStandardMaterial({
      ...(insideTextures?.insidePageTex
        ? { map: insideTextures.insidePageTex }
        : { color: INNER_CREAM_COLOR }),
      roughness: 0.95,
      transparent: false,
      depthWrite: true,
    });
    const frontCoverOuterMat = new THREE.MeshStandardMaterial({
      map: outerTextures.coverTex,
      roughness: 0.55,
      metalness: 0.1,
      transparent: false,
      depthWrite: true,
    });
    const frontCoverInnerMat = new THREE.MeshStandardMaterial({
      ...(insideTextures?.insideCoverTex
        ? { map: insideTextures.insideCoverTex }
        : { color: INNER_CREAM_COLOR }),
      roughness: 0.85,
      transparent: false,
      depthWrite: true,
    });
    const spineOuterMat = new THREE.MeshStandardMaterial({
      map: outerTextures.spineTex,
      roughness: 0.6,
      transparent: false,
      depthWrite: true,
    });

    // Exact face ordering [+X, -X, +Y, -Y, +Z, -Z]
    const backCoverMats: THREE.MeshStandardMaterial[] = [
      coverEdgeMat,
      spineEdgeMat,
      coverEdgeMat,
      coverEdgeMat,
      backCoverInnerMat,
      backCoverOuterMat,
    ];

    const pageBlockMats: THREE.MeshStandardMaterial[] = [
      pageEdgeMat,
      pageEdgeMat,
      pageEdgeMat,
      pageEdgeMat,
      insidePageMat,
      pageEdgeMat,
    ];

    const frontCoverMats: THREE.MeshStandardMaterial[] = [
      coverEdgeMat,
      spineEdgeMat,
      coverEdgeMat,
      coverEdgeMat,
      frontCoverOuterMat,
      frontCoverInnerMat,
    ];

    const spineWrapMats: THREE.MeshStandardMaterial[] = [
      spineEdgeMat,
      spineOuterMat,
      spineEdgeMat,
      spineEdgeMat,
      spineEdgeMat,
      spineEdgeMat,
    ];

    const uniqueMats: THREE.MeshStandardMaterial[] = [
      coverEdgeMat,
      spineEdgeMat,
      backCoverInnerMat,
      backCoverOuterMat,
      pageEdgeMat,
      insidePageMat,
      frontCoverOuterMat,
      frontCoverInnerMat,
      spineOuterMat,
    ];

    return {
      backCoverMats,
      pageBlockMats,
      frontCoverMats,
      spineWrapMats,
      uniqueMats,
    };
  }, [book, outerTextures, insideTextures]);

  // Release GPU storage when a book leaves the window. Cached canvas pixels
  // remain reusable and Three uploads them again if the book returns.
  useEffect(() => () => {
    for (const texture of Object.values(outerTextures)) texture.dispose();
  }, [outerTextures]);
  useEffect(() => () => {
    if (insideTextures) for (const texture of Object.values(insideTextures)) texture.dispose();
  }, [insideTextures]);

  // Clean up per-instance unique materials on unmount (shared textures & box geometries stay cached)
  useEffect(() => {
    invalidate();
    return () => {
      materials.uniqueMats.forEach((m) => m.dispose());
    };
  }, [materials, invalidate]);

  return (
    <group
      ref={(node) => {
        localGroupRef.current = node;
        groupRef?.(node);
      }}
      onClick={onClick}
      onPointerOver={isMobile ? undefined : onPointerOver}
      onPointerOut={isMobile ? undefined : onPointerOut}
    >
      {/* 1. Back Cover */}
      <mesh
        position={[xCenter, 0, -D / 2 + COVER_THICK / 2]}
        scale={[W, H, COVER_THICK]}
        geometry={coverBox}
        material={materials.backCoverMats}
        castShadow
      />

      {/* 2. Page Block (flush with spine seam & slightly inset in Z to eliminate coplanar Z-fighting) */}
      <mesh
        position={[xCenter + 0.002, 0, -D / 2 + COVER_THICK + PAGE_T / 2]}
        scale={[W - 0.004, H - PAGE_INSET, PAGE_T_SAFE]}
        geometry={pageBox}
        material={materials.pageBlockMats}
        castShadow
      />

      {/* 3. Spine Wrap */}
      <mesh
        position={[xCenter - W / 2 - SPINE_WRAP_T / 2, 0, 0]}
        scale={[SPINE_WRAP_T, H, D]}
        geometry={spineBox}
        material={materials.spineWrapMats}
        castShadow
      />

      {/* 4. Front Cover (inside hinge pivot group) */}
      <group
        ref={pivotRef}
        position={[xCenter - W / 2, 0, D / 2 - COVER_THICK / 2]}
      >
        <mesh
          position={[W / 2, 0, 0]}
          scale={[W, H, COVER_THICK]}
          geometry={coverBox}
          material={materials.frontCoverMats}
          castShadow
        />
      </group>
    </group>
  );
};

export const Book = React.memo(BookComponent);
