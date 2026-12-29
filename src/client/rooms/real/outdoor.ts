// Shared pieces for the outdoor sport rooms (skatepark, paintball, mini-golf)
// that stand at street level: a ring of distant towers for RoofSky to show
// round the horizon, with its lit-window texture, and chain-link or net fence
// that never stretches (the diamonds are 0.1 m at any length). Used by the
// skatepark, paintball, driving-range and mini-golf rooms.

import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import { canvasTex } from "../shared/materials.ts";
import { seeded } from "../shops/food/real/kit.ts";

/** Lit office and apartment windows for the skyline at night: a 64 px tile of
 * 8 px cells, 55 percent of the windows lit, drawn from a fixed seed (31). */
export const WINDOWS = canvasTex(
  64,
  64,
  (ctx) => {
    ctx.fillStyle = "#12182c";
    ctx.fillRect(0, 0, 64, 64);
    const rnd = seeded(31);
    for (let y = 2; y < 64; y += 8)
      for (let x = 2; x < 64; x += 8) {
        ctx.fillStyle = rnd() < 0.55 ? "#ffd98a" : "#2a3350";
        ctx.fillRect(x, y, 4, 5);
      }
  },
  [1, 1],
);

/**
 * Towers round the horizon, `near` to `far` meters out, as one merged mesh.
 * `arc` limits them to a stretch of the compass (radians either side of
 * +z), so a seaside room can leave the sea side empty. Heights run from
 * `low` to `high`; the faces' windows are meant to tile at one size (one tile
 * per 4 m, see the note on the UVs below). `streetY` is the ground height the
 * towers stand on. `count` towers are spread evenly over the arc with a small
 * jitter, at random distances, widths and depths (8 to 22 m), from `seed`.
 */
export function distantSkyline(
  streetY: number,
  {
    near = 70,
    far = 150,
    count = 48,
    low = 14,
    high = 60,
    arc = Math.PI,
    seed = 5,
  }: {
    near?: number;
    far?: number;
    count?: number;
    low?: number;
    high?: number;
    arc?: number;
    seed?: number;
  } = {},
): THREE.BufferGeometry {
  const rnd = seeded(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count - 0.5) * 2 * arc + (rnd() - 0.5) * 0.05;
    const dist = near + rnd() * (far - near);
    const w = 8 + rnd() * 14;
    const d = 8 + rnd() * 14;
    const h = low + rnd() * (high - low);
    const g = new THREE.BoxGeometry(w, h, d);
    // window tiles: one 64 px tile per 4 m (note: the width scale is the
    // tower's x width on every face, so the side faces are not exact)
    const uv = g.getAttribute("uv");
    for (let k = 0; k < uv.count; k++)
      uv.setXY(k, uv.getX(k) * (w / 4), uv.getY(k) * (h / 4));
    g.translate(Math.sin(a) * dist, streetY + h / 2, Math.cos(a) * dist);
    parts.push(g);
  }
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  if (!merged) throw new Error("Skyline parts have mismatched attributes.");
  return merged;
}

/**
 * Wire mesh, alpha-cut, either a galvanized chain link (the default color) or
 * a dark net. A new texture and material per call. Its map expects UVs
 * repeating once per `cell` of the geometry (see `wireGeometry`).
 */
export function wireMaterial(color = "#7f8a86", metalness = 0.4) {
  const map = canvasTex(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(16, 0);
    ctx.lineTo(32, 16);
    ctx.lineTo(16, 32);
    ctx.closePath();
    ctx.stroke();
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.6,
    metalness,
  });
}

/** A flat run of wire `len` long and `h` high (meters, in the local XY plane),
 * its diamonds `cell` meters across. */
export function wireGeometry(len: number, h: number, cell = 0.1) {
  const g = new THREE.PlaneGeometry(len, h);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * (len / cell), uv.getY(i) * (h / cell));
  return g;
}

/** Poured concrete in a cool gray, mottled, the color under a normal map
 * (`rx` by `ry` repeats across the floor). */
export function concreteTexture(rx: number, ry: number): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = "#bfbebc";
      ctx.fillRect(0, 0, 128, 128);
      const rnd = seeded(41);
      for (let i = 0; i < 90; i++) {
        const g = 150 + Math.floor(rnd() * 70);
        ctx.fillStyle = `rgba(${g},${g},${g + 2},0.22)`;
        const s = 6 + rnd() * 22;
        ctx.fillRect(rnd() * 128, rnd() * 128, s, s);
      }
    },
    [rx, ry],
  );
}
