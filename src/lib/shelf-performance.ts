import type { BookData } from '../components/sections/hardback/hardback-data';

export type RenderQuality = 'desktop' | 'balanced' | 'low';

// Changing lighting, camera or material recipes requires a new snapshot version.
export const REST_ANGLE_VARIANTS = [
  { y: -0.38, x: 0.08, z: -0.035 },
  { y: -0.44, x: 0.1, z: -0.048 },
  { y: -0.35, x: 0.07, z: -0.028 },
  { y: -0.41, x: 0.09, z: -0.042 },
  { y: -0.37, x: 0.08, z: -0.032 },
];

export function snapshotKey(book: BookData, index: number, quality: RenderQuality = 'desktop') {
  return JSON.stringify([
    'shelf-v2', quality, index, REST_ANGLE_VARIANTS[index % REST_ANGLE_VARIANTS.length],
    book.id, book.coverImage, book.coverColor, book.coverTextColor, book.spineColor,
    book.spineTextColor, book.spineThickness, book.title, book.author, book.foilColor,
    book.motif, book.language,
  ]);
}

export function remoteSnapshot(book: BookData, index: number, snapshots?: Record<string, string>) {
  const legacy = `${book.id || ''}-${book.coverImage || 'procedural'}-${book.coverColor || ''}-idx${index}`;
  return snapshots?.[snapshotKey(book, index)] || snapshots?.[legacy];
}

// Evict references only. A mounted mesh may still own the underlying texture.
export class RecentCache<T> extends Map<string, T> {
  private readonly limit: number;
  constructor(limit: number) { super(); this.limit = limit; }

  override get(key: string) {
    const value = super.get(key);
    if (value !== undefined) {
      super.delete(key);
      super.set(key, value);
    }
    return value;
  }

  override set(key: string, value: T) {
    super.delete(key);
    super.set(key, value);
    if (this.size > this.limit) super.delete(this.keys().next().value!);
    return this;
  }
}

export function canRenderShelf(nearby: boolean, hidden: boolean) {
  return nearby && !hidden;
}

export function needsSnapshot(key: string, decoded: ReadonlySet<string>, failed: ReadonlySet<string>) {
  return !decoded.has(key) && !localSnapshots.has(key) && !failed.has(key);
}

type Disposable = { dispose(): void };

export function disposeBookMaterials(materials: {
  backCoverMats: Disposable[];
  frontCoverMats: Disposable[];
  spineWrapMats: Disposable[];
}) {
  for (const group of [materials.backCoverMats, materials.frontCoverMats, materials.spineWrapMats]) {
    for (const material of group) material.dispose();
  }
}

export const localSnapshots = new RecentCache<string>(15);

export function shadowFrames(mobile: boolean, fullyOpen: boolean) {
  return mobile ? 1 : fullyOpen ? 0 : Infinity;
}

export function detectRenderQuality(): RenderQuality {
  if (typeof window === 'undefined') return 'desktop';
  if (window.innerWidth >= 768) return 'desktop';

  const device = navigator as Navigator & { deviceMemory?: number };
  const connection = (navigator as Navigator & {
    connection?: { effectiveType?: string; saveData?: boolean };
  }).connection;
  const lowCapacity =
    connection?.saveData === true ||
    connection?.effectiveType === 'slow-2g' ||
    connection?.effectiveType === '2g' ||
    (typeof device.deviceMemory === 'number' && device.deviceMemory <= 4) ||
    navigator.hardwareConcurrency <= 4;
  return lowCapacity ? 'low' : 'balanced';
}
