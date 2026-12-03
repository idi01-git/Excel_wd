'use client';

import * as THREE from 'three';
import { BookData, SPINE_WRAP_T } from '@/components/sections/hardback/hardback-data';
import {
  INNER_CREAM_COLOR,
  makeCoverTexture,
  makeSpineTexture,
  PAGE_EDGE_COLOR,
  preloadBookImage,
} from '@/components/sections/hardback/hardback-textures';
import { getOptimizedCoverUrl } from '@/lib/image-optimization';
import { getBookSnapshotKey } from '@/lib/cardwall-events';

const REST_ANGLE_VARIANTS = [
  { y: -0.38, x: 0.08, z: -0.035 },
  { y: -0.44, x: 0.1, z: -0.048 },
  { y: -0.35, x: 0.07, z: -0.028 },
  { y: -0.41, x: 0.09, z: -0.042 },
  { y: -0.37, x: 0.08, z: -0.032 },
];

/**
 * Renders a single 3D book offscreen using the exact studio lighting, camera,
 * materials, and resting angle of BookShelfCanvas, returning a transparent WebP Blob.
 */
export async function renderShelfBookSnapshotBlob(
  book: BookData,
  index: number
): Promise<Blob | null> {
  if (typeof window === 'undefined') return null;

  if (book.coverImage) {
    await preloadBookImage(getOptimizedCoverUrl(book.coverImage, 800));
  }

  const width = 660;
  const height = 1040;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height, false);
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100);
  camera.position.set(0, -0.04, 6.4);

  // Exact 3-point studio exhibition lighting matching BookShelfCanvas
  const hemi = new THREE.HemisphereLight('#fff8ea', '#6e5848', 1.8);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fff6e7', 3.4);
  keyLight.position.set(4.5, 7.0, 5.5);
  keyLight.castShadow = true;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#c8d5e5', 2.2);
  rimLight.position.set(-5.0, 3.5, -4.0);
  scene.add(rimLight);

  const bounceLight = new THREE.PointLight('#d79b72', 1.1);
  bounceLight.position.set(-2.0, -1.6, 3.5);
  scene.add(bounceLight);

  const W = 1.75;
  const H = 2.62;
  const D = book.spineThickness || 0.35;
  const COVER_T = 0.038;
  const PAGE_T = D - 2 * COVER_T;
  const PAGE_RECESS = 0.055;
  const xCenter = SPINE_WRAP_T / 2;

  const spineTex = makeSpineTexture(book);
  const coverTex = makeCoverTexture(book);

  const backCoverMats = [
    new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ color: INNER_CREAM_COLOR, roughness: 0.75 }),
    new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.6 }),
  ];

  const pageBlockMats = Array.from(
    { length: 6 },
    () => new THREE.MeshStandardMaterial({ color: PAGE_EDGE_COLOR, roughness: 0.92 })
  );

  const frontCoverMats = [
    new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.46, metalness: 0.22 }),
    new THREE.MeshStandardMaterial({ color: INNER_CREAM_COLOR, roughness: 0.75 }),
  ];

  const spineWrapMats = [
    new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.48, metalness: 0.2 }),
    new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: book.spineColor, roughness: 0.55 }),
  ];

  const group = new THREE.Group();
  const rest = REST_ANGLE_VARIANTS[index % REST_ANGLE_VARIANTS.length];
  group.rotation.set(rest.x, rest.y, rest.z);

  const backGeo = new THREE.BoxGeometry(W, H, COVER_T);
  const backMesh = new THREE.Mesh(backGeo, backCoverMats);
  backMesh.position.set(xCenter, 0, -D / 2 + COVER_T / 2);
  backMesh.castShadow = true;
  backMesh.receiveShadow = true;
  group.add(backMesh);

  const pageGeo = new THREE.BoxGeometry(W - PAGE_RECESS, H - PAGE_RECESS * 2, PAGE_T);
  const pageMesh = new THREE.Mesh(pageGeo, pageBlockMats);
  pageMesh.position.set(xCenter - PAGE_RECESS / 2, 0, 0);
  pageMesh.castShadow = true;
  pageMesh.receiveShadow = true;
  group.add(pageMesh);

  const spineGeo = new THREE.BoxGeometry(SPINE_WRAP_T, H, D);
  const spineMesh = new THREE.Mesh(spineGeo, spineWrapMats);
  spineMesh.position.set(xCenter - W / 2 - SPINE_WRAP_T / 2, 0, 0);
  spineMesh.castShadow = true;
  spineMesh.receiveShadow = true;
  group.add(spineMesh);

  const frontGeo = new THREE.BoxGeometry(W, H, COVER_T);
  const frontMesh = new THREE.Mesh(frontGeo, frontCoverMats);
  frontMesh.position.set(xCenter, 0, D / 2 - COVER_T / 2);
  frontMesh.castShadow = true;
  frontMesh.receiveShadow = true;
  group.add(frontMesh);

  scene.add(group);
  renderer.render(scene, camera);

  const blob = await new Promise<Blob | null>((resolve) => {
    renderer.domElement.toBlob((b) => resolve(b), 'image/webp', 0.92);
  });

  backGeo.dispose();
  pageGeo.dispose();
  spineGeo.dispose();
  frontGeo.dispose();
  [...backCoverMats, ...pageBlockMats, ...frontCoverMats, ...spineWrapMats].forEach((m) =>
    m.dispose()
  );
  renderer.dispose();

  return blob;
}

/**
 * Ensures the top 5 shelf books have up-to-date 3D WebP snapshots on Cloudinary
 * and saves the { [snapshotKey]: url } map into SiteSetting.
 */
export async function syncTop5ShelfSnapshots(books: BookData[]): Promise<void> {
  if (typeof window === 'undefined' || books.length === 0) return;

  const top5 = books.slice(0, 5);
  let existingMap: Record<string, string> = {};

  try {
    const res = await fetch('/api/admin/editors-shelf/snapshots');
    const data = await res.json();
    if (res.ok && data.success && data.snapshots && typeof data.snapshots === 'object') {
      existingMap = data.snapshots;
    }
  } catch {
    // Ignore read failure and rebuild map
  }

  const nextMap: Record<string, string> = {};
  let changed = false;

  for (let i = 0; i < top5.length; i++) {
    const book = top5[i];
    const key = `${getBookSnapshotKey(book)}-idx${i}`;
    if (existingMap[key]) {
      nextMap[key] = existingMap[key];
      continue;
    }

    const blob = await renderShelfBookSnapshotBlob(book, i);
    if (!blob) continue;

    const formData = new FormData();
    formData.append('file', new File([blob], `shelf-snap-${book.id || i}.webp`, { type: 'image/webp' }));
    formData.append('folder', 'shelf-covers');

    try {
      const uploadRes = await fetch('/api/upload', { method: 'POST', body: formData });
      const uploadData = await uploadRes.json();
      if (uploadRes.ok && uploadData.success && uploadData.url) {
        nextMap[key] = uploadData.url;
        changed = true;
      }
    } catch {
      // Ignore individual upload errors
    }
  }

  const prevKeys = Object.keys(existingMap);
  const nextKeys = Object.keys(nextMap);
  if (!changed && prevKeys.length === nextKeys.length && prevKeys.every((k) => existingMap[k] === nextMap[k])) {
    return;
  }

  await fetch('/api/admin/editors-shelf/snapshots', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ snapshots: nextMap }),
  }).catch(() => {});
}
