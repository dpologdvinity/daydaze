// Materials and helpers shared by every room, so pieces from different files
// batch into the same draw call (a `Batch` merges per material, so two pieces
// batch only if they use the very same material object). Also the canvas
// texture helpers the rooms draw their signs and labels with.
import * as THREE from "three";
import { makeCanvas } from "../../canvas.ts";

/** A color pushed past 1.0 so bloom picks it up. */
export const hdr = (hex: string, k: number) =>
  new THREE.Color(hex).multiplyScalar(k);

/** Polished gold trim and fixtures. */
export const GOLD = new THREE.MeshStandardMaterial({
  color: "#f6c46a",
  metalness: 1,
  roughness: 0.25,
  envMapIntensity: 1.5,
});

/** Near-black lacquer, for bars, tables and cabinets. */
export const LACQUER = new THREE.MeshStandardMaterial({
  color: "#0d0610",
  metalness: 0.3,
  roughness: 0.3,
  envMapIntensity: 0.6,
});

/** An unlit neon-bright material in `hex`, boosted by `k` past 1 so it blooms.
 * Not shared: each call makes a new one (`Neon` caches per color and `k`). */
export const neonMat = (hex: string, k = 4) =>
  new THREE.MeshBasicMaterial({ color: hdr(hex, k), toneMapped: false });

/**
 * A vertical gradient texture, `w` by `h` pixels, from the first stop (top) to
 * the last (bottom); stops are [offset 0..1, CSS color]. Note it leaves the
 * color space at the default, unlike `canvasTex`.
 */
export function gradientTex(stops: [number, string][], w = 4, h = 128) {
  const { canvas, ctx } = makeCanvas(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return new THREE.CanvasTexture(canvas);
}

/**
 * A sRGB texture drawn by `draw` on a `w` by `h` canvas, 8x anisotropy, tiled
 * `repeat` times ([u, v]) when given. The caller owns (and may dispose) it.
 */
export function canvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeat?: [number, number],
) {
  const { canvas, ctx } = makeCanvas(w, h);
  draw(ctx);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}
