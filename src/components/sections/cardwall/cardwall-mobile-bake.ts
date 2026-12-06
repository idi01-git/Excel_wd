import * as THREE from "three";
import { HERO_IMAGE_CACHE, preloadHeroImage } from "@/lib/cardwall-events";

export interface BakeCardItem {
  id: number;
  title: string;
  bg: string;
  image?: string;
}

export interface BakeViewConfig {
  baseRotY: number;
  topView: number;
  perspective: number;
  originX: number;
  originY: number;
  zNear: number;
  zFar: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface BakeInput {
  vw: number;
  vh: number;
  cfg: BakeViewConfig;
  cards: BakeCardItem[];
  centers: Array<{ x: number; y: number }>;
  offscreenCards: boolean[];
  cardW: number;
  cardH: number;
  cardThickness: number;
  getCoverUrl: (url: string) => string;
}

const BAKED_SNAPSHOT_CACHE = new Map<string, string>();

export function buildBakeCacheKey(
  vw: number,
  vh: number,
  dpr: number,
  cards: BakeCardItem[],
  getCoverUrl: (url: string) => string
): string {
  const sig = cards
    .map((c) => (c.image ? getCoverUrl(c.image) : c.bg))
    .join("|");
  return `${Math.round(vw)}x${Math.round(vh)}@${dpr.toFixed(2)}:${sig}`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createCardFaceTexture(
  card: BakeCardItem,
  cardW: number,
  cardH: number,
  getCoverUrl: (url: string) => string
): THREE.CanvasTexture | null {
  const scale = 2;
  const w = cardW * scale;
  const h = cardH * scale;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, w, h, 14 * scale);
  ctx.clip();

  const coverUrl = card.image ? getCoverUrl(card.image) : "";
  const img = coverUrl ? HERO_IMAGE_CACHE.get(coverUrl) : undefined;

  if (coverUrl && img && img.complete && img.naturalWidth > 0) {
    ctx.fillStyle = "#141413";
    ctx.fillRect(0, 0, w, h);

    // object-cover center crop
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = w / h;
    let drawW = w;
    let drawH = h;
    let drawX = 0;
    let drawY = 0;
    if (imgRatio > boxRatio) {
      drawW = h * imgRatio;
      drawX = (w - drawW) / 2;
    } else {
      drawH = w / imgRatio;
      drawY = (h - drawH) / 2;
    }

    try {
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    } catch {
      ctx.restore();
      return null;
    }

    // Matching vertical dark gradient overlay
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(0,0,0,0.55)");
    grad.addColorStop(0.45, "rgba(0,0,0,0.18)");
    grad.addColorStop(1, "rgba(0,0,0,0.75)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Fallback gradient if no image
    const fallbackGrad = ctx.createLinearGradient(0, 0, w * 0.4, h);
    const hexMatch = card.bg.match(/#[0-9a-fA-F]{3,8}/g);
    fallbackGrad.addColorStop(0, hexMatch?.[0] || "#383834");
    fallbackGrad.addColorStop(1, hexMatch?.[1] || "#1c1c1a");
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // Static edge gloss
  const gloss = ctx.createLinearGradient(0, 0, 0, h);
  gloss.addColorStop(0, "rgba(255,255,255,0.14)");
  gloss.addColorStop(0.28, "rgba(255,255,255,0)");
  gloss.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export async function bakeMobileCardwallSnapshot(
  input: BakeInput
): Promise<string | null> {
  const {
    vw,
    vh,
    cfg,
    cards,
    centers,
    offscreenCards,
    cardW,
    cardH,
    cardThickness,
    getCoverUrl,
  } = input;

  if (vw <= 0 || vh <= 0 || cards.length === 0 || centers.length === 0) {
    return null;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const cacheKey = buildBakeCacheKey(vw, vh, dpr, cards, getCoverUrl);
  const cached = BAKED_SNAPSHOT_CACHE.get(cacheKey);
  if (cached) return cached;

  // Ensure visible card images are ready in HERO_IMAGE_CACHE with CORS enabled
  const missingUrls = new Set<string>();
  cards.forEach((card, i) => {
    if (offscreenCards[i] || !card.image) return;
    const url = getCoverUrl(card.image);
    const existing = HERO_IMAGE_CACHE.get(url);
    if (!existing || !existing.complete || existing.naturalWidth === 0) {
      missingUrls.add(url);
    }
  });
  if (missingUrls.size > 0) {
    await Promise.allSettled([...missingUrls].map(preloadHeroImage));
  }

  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(vw, vh, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, vw, vh, 0, -50000, 50000);
  camera.position.set(0, 0, 20000);

  const frontGeo = new THREE.PlaneGeometry(cardW, cardH);
  const sideEdgeGeo = new THREE.PlaneGeometry(cardThickness, cardH - 28);
  const topEdgeGeo = new THREE.PlaneGeometry(cardW - 28, cardThickness);

  const sideMat = new THREE.MeshBasicMaterial({ color: 0xe4d4ad, side: THREE.DoubleSide });
  const topMat = new THREE.MeshBasicMaterial({ color: 0xf3e7ce, side: THREE.DoubleSide });
  const bottomMat = new THREE.MeshBasicMaterial({ color: 0xc5b286, side: THREE.DoubleSide });

  const disposables: Array<{ dispose: () => void }> = [
    frontGeo,
    sideEdgeGeo,
    topEdgeGeo,
    sideMat,
    topMat,
    bottomMat,
  ];
  const textureByUrl = new Map<string, THREE.CanvasTexture>();
  const matByUrl = new Map<string, THREE.MeshBasicMaterial>();

  const originXpx = (cfg.originX / 100) * vw;
  const originYpx = (cfg.originY / 100) * vh;
  const rx = THREE.MathUtils.degToRad(-cfg.topView);
  const ry = THREE.MathUtils.degToRad(cfg.baseRotY);

  try {
    for (let i = 0; i < cards.length; i++) {
      if (offscreenCards[i]) continue;
      const card = cards[i];
      const layout = centers[i];
      if (!layout) continue;

      const t = cards.length > 1 ? i / (cards.length - 1) : 0;
      const zOffset = cfg.zNear + t * (cfg.zFar - cfg.zNear);
      const scale = cfg.perspective / (cfg.perspective - zOffset);
      const projX = originXpx + (layout.x - originXpx) * scale;
      const projY = originYpx + (layout.y - originYpx) * scale;

      const cacheId = card.image ? getCoverUrl(card.image) : `bg:${card.bg}`;
      let frontMat = matByUrl.get(cacheId);
      if (!frontMat) {
        const tex = createCardFaceTexture(card, cardW, cardH, getCoverUrl);
        if (!tex) {
          return null;
        }
        textureByUrl.set(cacheId, tex);
        disposables.push(tex);
        frontMat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.02,
          side: THREE.DoubleSide,
        });
        matByUrl.set(cacheId, frontMat);
        disposables.push(frontMat);
      }

      const slotGroup = new THREE.Group();
      // Place slots cleanly apart along Z in OrthographicCamera so tilted cards stack strictly in order without intersecting
      slotGroup.position.set(projX, vh - projY, i * 400);
      slotGroup.scale.setScalar(scale);

      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.set(rx, ry, 0, "XYZ");

      const frontMesh = new THREE.Mesh(frontGeo, frontMat);
      tiltGroup.add(frontMesh);

      const halfW = cardW / 2;
      const halfH = cardH / 2;
      const halfThick = cardThickness / 2;

      const leftEdge = new THREE.Mesh(sideEdgeGeo, sideMat);
      leftEdge.position.set(-halfW, 0, -halfThick);
      leftEdge.rotation.y = -Math.PI / 2;
      tiltGroup.add(leftEdge);

      const rightEdge = new THREE.Mesh(sideEdgeGeo, sideMat);
      rightEdge.position.set(halfW, 0, -halfThick);
      rightEdge.rotation.y = Math.PI / 2;
      tiltGroup.add(rightEdge);

      const topEdge = new THREE.Mesh(topEdgeGeo, topMat);
      topEdge.position.set(0, halfH, -halfThick);
      topEdge.rotation.x = -Math.PI / 2;
      tiltGroup.add(topEdge);

      const bottomEdge = new THREE.Mesh(topEdgeGeo, bottomMat);
      bottomEdge.position.set(0, -halfH, -halfThick);
      bottomEdge.rotation.x = Math.PI / 2;
      tiltGroup.add(bottomEdge);

      slotGroup.add(tiltGroup);
      scene.add(slotGroup);
    }

    renderer.render(scene, camera);

    const dataUrl = renderer.domElement.toDataURL("image/webp", 0.92);
    if (!dataUrl || dataUrl === "data:,") return null;

    BAKED_SNAPSHOT_CACHE.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return null;
  } finally {
    disposables.forEach((d) => d.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
