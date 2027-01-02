// The closet's fabrics as three.js textures (catalog: src/game/avatar/fabrics.ts).
// File fabrics load their grey color map, normal and packed surface maps from
// public/textures/fabrics/; the rest are painted here on a canvas, in greys
// so the garment's dye sets the hue. Each fabric is built once and shared by
// every doll; materials never dispose them. Used by `HumanDoll.tsx` for the
// garments' cloth materials.
import * as THREE from "three";
import { fabric } from "../../../game/avatar/fabrics.ts";

/** What a cloth material needs from a fabric. */
export interface FabricMaps {
  /** Grey color map (sRGB) the garment's dye multiplies. */
  readonly map: THREE.Texture;
  /** The weave's normal map; null for the painted fabrics. */
  readonly normalMap: THREE.Texture | null;
  /** Packed linear roughness/metalness for PBR fabrics, shared by both slots. */
  readonly surfaceMap: THREE.Texture | null;
  /** Roughness and metalness the fabric asks of the material, or null to keep the garment's. */
  readonly feel: { roughness: number; metalness?: number } | null;
}

/** Side (px) of a painted fabric tile. */
const SIZE = 256;
// base fabric maps by fabric id, built once
const cache = new Map<string, FabricMaps>();
// loads the file fabrics' webp maps
const loader = new THREE.TextureLoader();

/** A tiling texture; flipY off to match glTF's UVs, like the garments' own. */
function tiled(texture: THREE.Texture, repeat: number, srgb: boolean) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.flipY = false;
  texture.anisotropy = 4;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Runs `draw` at the nine wrapped offsets, so what crosses an edge tiles. */
function wrapped(draw: (dx: number, dy: number) => void) {
  for (const dx of [-SIZE, 0, SIZE])
    for (const dy of [-SIZE, 0, SIZE]) draw(dx, dy);
}

/** A tiny deterministic random source, so a pattern is the same everywhere. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const grey = (v: number) => `rgb(${v},${v},${v})`;

/** Paints one drawn fabric (`id` is a painted fabric's id from `fabrics.ts`)
 * into a SIZE square: pale cloth with its pattern in darker grey (or, for lace,
 * pale lines on a dark net). Random patterns are seeded from the id. */
function paint(id: string, ctx: CanvasRenderingContext2D) {
  const n = SIZE;
  ctx.fillStyle = grey(235);
  ctx.fillRect(0, 0, n, n);
  const rand = rng(id.length * 7919 + id.charCodeAt(0));
  switch (id) {
    case "corduroy":
      for (let x = 0; x < n; x += 16) {
        ctx.fillStyle = grey(250);
        ctx.fillRect(x, 0, 11, n);
        ctx.fillStyle = grey(170);
        ctx.fillRect(x + 11, 0, 5, n);
      }
      break;
    case "lace":
      // scalloped rings in a net
      ctx.fillStyle = grey(120);
      ctx.fillRect(0, 0, n, n);
      ctx.strokeStyle = grey(250);
      ctx.lineWidth = 5;
      for (let y = 0; y <= n; y += 32)
        for (let x = 0; x <= n; x += 32) {
          ctx.beginPath();
          ctx.arc(x + ((y / 32) % 2) * 16, y, 13, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = grey(250);
          ctx.fillRect(x + ((y / 32) % 2) * 16 - 3, y - 3, 6, 6);
        }
      break;
    case "plaid":
      // wide soft bands both ways, thin dark lines between: a tartan check
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = grey(70);
      for (const [at, w] of [
        [0, 56],
        [96, 24],
        [160, 8],
      ] as const) {
        ctx.fillRect(at, 0, w, n);
        ctx.fillRect(0, at, n, w);
      }
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = grey(60);
      for (const at of [84, 150, 176]) {
        ctx.fillRect(at, 0, 2, n);
        ctx.fillRect(0, at, n, 2);
      }
      ctx.globalAlpha = 1;
      break;
    case "stripes":
      ctx.fillStyle = grey(110);
      for (let y = 0; y < n; y += 32) ctx.fillRect(0, y, n, 14);
      break;
    case "polka":
      ctx.fillStyle = grey(105);
      for (let y = 0; y < n; y += 64)
        for (let x = 0; x < n; x += 64) {
          ctx.beginPath();
          ctx.arc(x + 16 + ((y / 64) % 2) * 32, y + 16, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    case "gingham":
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = grey(60);
      for (let i = 0; i < n; i += 64) {
        ctx.fillRect(i, 0, 32, n);
        ctx.fillRect(0, i, n, 32);
      }
      ctx.globalAlpha = 1;
      break;
    case "camo":
      ctx.fillStyle = grey(235);
      ctx.fillRect(0, 0, n, n);
      for (const tone of [175, 125, 70])
        for (let i = 0; i < 9; i++) {
          const cx = rand() * n;
          const cy = rand() * n;
          const r = 22 + rand() * 30;
          const sx = 0.6 + rand() * 1.1;
          ctx.fillStyle = grey(tone);
          wrapped((dx, dy) => {
            ctx.beginPath();
            ctx.ellipse(
              cx + dx,
              cy + dy,
              r * sx,
              r,
              rand() * 3,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          });
        }
      break;
    case "tiedye":
      // rings spreading from a few knots
      for (let k = 0; k < 3; k++) {
        const cx = rand() * n;
        const cy = rand() * n;
        wrapped((dx, dy) => {
          for (let r = 150; r > 0; r -= 12) {
            ctx.fillStyle = grey(r % 24 === 0 ? 235 : 110 + (r % 60));
            ctx.beginPath();
            ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }
      break;
    case "houndstooth": {
      // the real weave: a 2/2 twill over yarns dyed four dark, four light,
      // in both directions; the twill's diagonal is what makes the teeth.
      // Two 8-yarn repeats across the tile, 16 px a yarn.
      const dark = (yarn: number) => yarn % 8 < 4;
      for (let j = 0; j < 16; j++)
        for (let i = 0; i < 16; i++) {
          const warpUp = (((i - j) % 4) + 4) % 4 < 2;
          const isDark = warpUp ? dark(i) : dark(j);
          ctx.fillStyle = grey(isDark ? 70 : 235);
          ctx.fillRect(i * 16, j * 16, 16, 16);
        }
      break;
    }
    case "floral":
      for (let i = 0; i < 6; i++) {
        const cx = rand() * n;
        const cy = rand() * n;
        wrapped((dx, dy) => {
          ctx.fillStyle = grey(120);
          for (let p = 0; p < 6; p++) {
            ctx.beginPath();
            ctx.ellipse(
              cx + dx + Math.cos((p * Math.PI) / 3) * 13,
              cy + dy + Math.sin((p * Math.PI) / 3) * 13,
              12,
              8,
              (p * Math.PI) / 3,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
          ctx.fillStyle = grey(250);
          ctx.beginPath();
          ctx.arc(cx + dx, cy + dy, 6, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      break;
  }
}

/**
 * Meters of cloth per UV unit on a garment, from its triangles' 3D and UV
 * areas: every community garment packs its UVs at its own scale (a dress
 * may spread one UV tile over its whole skirt, a tee over a hand's width),
 * so a fabric tiled per UV unit changes size from garment to garment.
 */
export function metersPerUv(geometry: THREE.BufferGeometry): number {
  const pos = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const index = geometry.index;
  if (!pos || !uv) return 1;
  const n = index ? index.count : pos.count;
  const at = (i: number) => (index ? index.getX(i) : i);
  let world = 0;
  let flat = 0;
  for (let i = 0; i + 2 < n; i += 3) {
    const a = at(i);
    const b = at(i + 1);
    const c = at(i + 2);
    const abx = pos.getX(b) - pos.getX(a);
    const aby = pos.getY(b) - pos.getY(a);
    const abz = pos.getZ(b) - pos.getZ(a);
    const acx = pos.getX(c) - pos.getX(a);
    const acy = pos.getY(c) - pos.getY(a);
    const acz = pos.getZ(c) - pos.getZ(a);
    world += Math.hypot(
      aby * acz - abz * acy,
      abz * acx - abx * acz,
      abx * acy - aby * acx,
    );
    const ux = uv.getX(b) - uv.getX(a);
    const uy = uv.getY(b) - uv.getY(a);
    const vx = uv.getX(c) - uv.getX(a);
    const vy = uv.getY(c) - uv.getY(a);
    flat += Math.abs(ux * vy - uy * vx);
  }
  return flat > 0 && world > 0 ? Math.sqrt(world / flat) : 1;
}

/** The tee's meters per UV unit: the fabric repeats were tuned on it. */
const REFERENCE_SCALE = 1.7;

// garment-fitted clones by "<fabric id>:<geometry uuid>"; evicted (and the
// clones disposed) when their geometry is disposed
const fitted = new Map<string, FabricMaps>();

/**
 * The fabric's textures tiled for one garment, so a check or a weave is the
 * same size on a dress as on a tee (metersPerUv). The clones share the base
 * image; one set per fabric, detail tier and garment geometry.
 */
export function fabricMapsFor(
  id: string | undefined,
  geometry: THREE.BufferGeometry,
  rich = true,
): FabricMaps | null {
  const base = fabricMaps(id, rich);
  const entry = fabric(id);
  if (!base || !entry) return null;
  const key = `${entry.id}:${geometry.uuid}:${rich}`;
  const hit = fitted.get(key);
  if (hit) return hit;
  const repeat = (entry.repeat * metersPerUv(geometry)) / REFERENCE_SCALE;
  const fit = (t: THREE.Texture) => {
    const c = t.clone();
    c.repeat.set(repeat, repeat);
    c.needsUpdate = true;
    return c;
  };
  const made = {
    map: fit(base.map),
    normalMap: base.normalMap ? fit(base.normalMap) : null,
    surfaceMap: base.surfaceMap ? fit(base.surfaceMap) : null,
    feel: base.feel,
  };
  fitted.set(key, made);
  const evict = () => {
    geometry.removeEventListener("dispose", evict);
    fitted.delete(key);
    made.map.dispose();
    made.normalMap?.dispose();
    made.surfaceMap?.dispose();
  };
  geometry.addEventListener("dispose", evict);
  return made;
}

/** The textures for a fabric id, or null for an unknown id. File fabrics load
 * asynchronously (the texture fills in when its image arrives). Shared: do not dispose. */
export function fabricMaps(
  id: string | undefined,
  rich = true,
): FabricMaps | null {
  const entry = fabric(id);
  if (!entry) return null;
  const key = `${entry.id}:${rich}`;
  const hit = cache.get(key);
  if (hit) return hit;
  // Satin and silk use the same fine weave images with separate tile sizes
  // and finishes; do not load or upload copies of the shared source.
  if (entry.fileId) {
    const shared = fabricMaps(entry.fileId, rich);
    if (!shared) return null;
    const made = { ...shared, feel: entry.feel ?? null };
    cache.set(key, made);
    return made;
  }
  let map: THREE.Texture;
  let normalMap: THREE.Texture | null = null;
  let surfaceMap: THREE.Texture | null = null;
  const other = cache.get(`${entry.id}:${!rich}`);
  if (entry.kind === "file") {
    const base = `/textures/fabrics/${entry.id}`;
    map = other?.map ?? tiled(loader.load(`${base}.webp`), entry.repeat, true);
    if (rich) {
      normalMap = tiled(loader.load(`${base}_n.webp`), entry.repeat, false);
      if (entry.surface)
        surfaceMap = tiled(loader.load(`${base}_rm.webp`), entry.repeat, false);
    }
  } else if (other) {
    map = other.map;
  } else {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (ctx) paint(entry.id, ctx);
    map = tiled(new THREE.CanvasTexture(canvas), entry.repeat, true);
  }
  const made = { map, normalMap, surfaceMap, feel: entry.feel ?? null };
  cache.set(key, made);
  return made;
}
