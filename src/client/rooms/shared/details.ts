// Small set dressing for every room, added to a room's Batch so a wall of
// posters, a row of plants or a whole diner's condiments costs one draw call
// per material. Every material here is shared (and `surface()` caches by its
// arguments), so pieces from different helpers in one Batch merge too. Pieces
// are authored in a `Frame` (`place.ts`) in meters, with y up.
import * as THREE from "three";
import { surface } from "../../city/worldTexture.ts";
import type { Batch } from "./batch.ts";
import { canvasTex, GOLD, hdr } from "./materials.ts";
import { drawPosters, POSTER_COLS, POSTER_ROWS } from "./posterArt.ts";
import { inFrame, type Frame } from "./place.ts";

// Small set dressing for every room, added to a room's Batch so a wall of
// posters, a row of plants or a whole diner's condiments costs one draw call
// per material. Every material here is shared, so pieces from different
// helpers in one Batch merge too.

/** Poster art; it glows a little, so it reads in a dark club too. */
const POSTER_ART = canvasTex(128 * POSTER_COLS, 128 * POSTER_ROWS, drawPosters);
/** The poster material (lit, and self-lit at 0.35 so it reads in a dark club). */
export const POSTER = new THREE.MeshStandardMaterial({
  map: POSTER_ART,
  emissiveMap: POSTER_ART,
  emissive: "#ffffff",
  emissiveIntensity: 0.35,
  roughness: 0.45,
});
/** The default poster frame: dark, slightly metallic. */
export const FRAME_BLACK = new THREE.MeshStandardMaterial({
  color: "#141016",
  roughness: 0.4,
  metalness: 0.3,
});
/** How many designs the atlas holds (eight). */
export const POSTER_COUNT = POSTER_COLS * POSTER_ROWS;

const FOLIAGE = new THREE.MeshStandardMaterial({
  color: "#2f7a44",
  roughness: 0.6,
});
const SOIL = new THREE.MeshStandardMaterial({ color: "#2a1a10" });
const WHITE = new THREE.MeshStandardMaterial({
  color: "#f4f0ea",
  roughness: 0.7,
});
const CHROME = new THREE.MeshStandardMaterial({
  color: "#e8eaf0",
  metalness: 1,
  roughness: 0.18,
});
const DARK = new THREE.MeshStandardMaterial({
  color: "#1a1418",
  roughness: 0.5,
});
const KETCHUP = new THREE.MeshStandardMaterial({
  color: "#c8141e",
  roughness: 0.3,
});
const MUSTARD = new THREE.MeshStandardMaterial({
  color: "#f2c21a",
  roughness: 0.3,
});
const WIRE = new THREE.MeshBasicMaterial({ color: "#1a1418" });

/** Bulb materials by hex, so the same color is always one material. */
const bulbs = new Map<string, THREE.MeshBasicMaterial>();
/** A bright, unlit bulb color, shared per hex so every bulb merges. */
export function bulb(hex: string) {
  let m = bulbs.get(hex);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      color: hdr(hex, 2.2),
      toneMapped: false,
    });
    bulbs.set(hex, m);
  }
  return m;
}

// Unit geometries scaled per piece: BOX is 1 m on a side, CYL and POT are 1 m
// tall with radius 1 (POT narrows to 0.75 at the bottom), BALL and LEAF are
// unit spheres. Never edited (the Batch copies them).
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10);
const POT = new THREE.CylinderGeometry(1, 0.75, 1, 12);
const BALL = new THREE.SphereGeometry(1, 6, 4);
const LEAF = new THREE.SphereGeometry(1, 6, 4);

/**
 * A framed poster on a wall, art `design` (0 to 7) from the shared atlas.
 * It faces +z in `frame` (x along the wall, y up); `w` by `h` meters, in a
 * `border` slab 3 cm deep and 6 cm larger. A `design` outside 0 to 7 wraps.
 */
export function poster(
  b: Batch,
  frame: Frame,
  design: number,
  w = 0.6,
  h = 0.8,
  border: THREE.Material = FRAME_BLACK,
) {
  const at = inFrame(b, frame);
  at.add(BOX, border, { scale: [w + 0.06, h + 0.06, 0.03] });
  const art = new THREE.PlaneGeometry(w, h);
  const d = ((design % POSTER_COUNT) + POSTER_COUNT) % POSTER_COUNT;
  const col = d % POSTER_COLS;
  const row = Math.floor(d / POSTER_COLS);
  const uv = art.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(
      i,
      (col + uv.getX(i)) / POSTER_COLS,
      1 - (row + 1 - uv.getY(i)) / POSTER_ROWS,
    );
  at.add(art, POSTER, { position: [0, 0, 0.017] });
}

/**
 * A potted plant standing at `frame`, about `s` (times 1 m) tall: a clay pot
 * (or `pot`), soil and nine leaves fanned around by a seed from the frame's
 * place, so neighbors do not match.
 */
export function plant(b: Batch, frame: Frame, s = 1, pot?: THREE.Material) {
  const at = inFrame(b, frame);
  const potMat =
    pot ?? surface("clay_roof_tiles", { scale: 3, color: "#c86a4a" });
  at.add(POT, potMat, {
    position: [0, 0.16 * s, 0],
    scale: [0.16 * s, 0.32 * s, 0.16 * s],
  });
  at.add(CYL, SOIL, {
    position: [0, 0.31 * s, 0],
    scale: [0.14 * s, 0.02, 0.14 * s],
  });
  const seed = (frame.x ?? 0) * 3.1 + (frame.z ?? 0) * 1.7;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seed;
    const h = (0.35 + ((i * 37) % 7) * 0.04) * s;
    const tilt = 0.35 + (i % 3) * 0.2;
    at.add(LEAF, FOLIAGE, {
      position: [
        Math.cos(a) * 0.1 * s,
        0.32 * s + h * 0.8,
        Math.sin(a) * 0.1 * s,
      ],
      rotation: [Math.sin(a) * tilt, -a, -Math.cos(a) * tilt],
      scale: [0.07 * s, h, 0.025 * s],
    });
  }
}

/**
 * A string of bulbs sagging from `a` to `b` (meters, room space), `count`
 * bulbs in `color` on a dark wire. The wire dips by up to `sag` meters at the
 * middle and each bulb hangs 5 cm below it. Unlike `poster` it takes room
 * coordinates, not a frame.
 */
export function stringLights(
  batch: Batch,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  count = 12,
  color = "#ffd27a",
  sag = 0.35,
) {
  const p = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const mat = bulb(color);
  for (let i = 0; i <= count + 1; i++) {
    const t = i / (count + 1);
    p.set(
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag,
      a[2] + (b[2] - a[2]) * t,
    );
    if (i > 0) {
      const len = p.distanceTo(prev);
      const mid = p.clone().add(prev).multiplyScalar(0.5);
      const seg = BOX.clone().scale(0.012, 0.012, len);
      seg.lookAt(p.clone().sub(prev));
      batch.add(seg, WIRE, { position: [mid.x, mid.y, mid.z] });
    }
    if (i > 0 && i <= count)
      batch.add(BALL, mat, {
        position: [p.x, p.y - 0.05, p.z],
        scale: [0.035, 0.05, 0.035],
      });
    prev.copy(p);
  }
}

/**
 * A diner table's clutter, at `frame` on the tabletop (y = the tabletop): a
 * chrome napkin holder, salt and pepper, ketchup and mustard, and a menu card.
 * The condiments sit off to either side of the holder along local x.
 */
export function tableSetting(b: Batch, frame: Frame) {
  const at = inFrame(b, frame);
  at.add(BOX, CHROME, { position: [0, 0.006, 0], scale: [0.12, 0.012, 0.07] });
  at.add(BOX, WHITE, { position: [0, 0.06, 0], scale: [0.1, 0.09, 0.05] });
  for (const z of [-0.03, 0.03])
    at.add(BOX, CHROME, { position: [0, 0.06, z], scale: [0.11, 0.1, 0.004] });
  at.add(CYL, WHITE, {
    position: [0.12, 0.035, 0.02],
    scale: [0.018, 0.07, 0.018],
  });
  at.add(CYL, DARK, {
    position: [0.16, 0.035, 0.02],
    scale: [0.018, 0.07, 0.018],
  });
  for (const x of [0.12, 0.16])
    at.add(CYL, CHROME, {
      position: [x, 0.075, 0.02],
      scale: [0.019, 0.015, 0.019],
    });
  at.add(CYL, KETCHUP, {
    position: [-0.13, 0.08, 0.01],
    scale: [0.025, 0.16, 0.025],
  });
  at.add(CYL, MUSTARD, {
    position: [-0.19, 0.08, 0.01],
    scale: [0.025, 0.16, 0.025],
  });
  for (const x of [-0.13, -0.19])
    at.add(CYL, WHITE, {
      position: [x, 0.175, 0.01],
      scale: [0.01, 0.03, 0.01],
    });
  // a menu card folded into a tent
  for (const s of [-1, 1])
    at.add(BOX, POSTER, {
      position: [0.02, 0.06, -0.09 + s * 0.018],
      rotation: [s * 0.3, 0, 0],
      scale: [0.1, 0.12, 0.004],
    });
}

// paper flags in their own colors (vertex colors), so a whole room of
// bunting is one draw call; faintly self-lit so they read in a dim room
const FLAG = new THREE.MeshStandardMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
  roughness: 0.8,
  emissive: "#ffffff",
  emissiveIntensity: 0.08,
});

/**
 * Bunting or papel picado: `count` paper flags hanging from a line sagging
 * from `a` to `b` (room space, meters), cycling through `colors`. Each flag is
 * `size` wide and 1.2 `size` tall, hangs from the line, and turns to run along
 * it. The line itself is not drawn.
 */
export function bunting(
  batch: Batch,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  count: number,
  colors: readonly string[],
  sag = 0.3,
  size = 0.22,
) {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const yaw = Math.atan2(-dz, dx);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const flag = new THREE.PlaneGeometry(size, size * 1.2).translate(
      0,
      -size * 0.6,
      0,
    );
    batch.add(painted(flag, colors[i % colors.length] ?? "#ffffff"), FLAG, {
      position: [
        a[0] + dx * t,
        a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag,
        a[2] + dz * t,
      ],
      rotation: [0, yaw, 0],
    });
  }
}

/** Glossy plastic in each piece's own color (see `painted`): a room's balls,
 * bins or toys of every color in one draw call. */
export const GLOSS = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.2,
  metalness: 0.1,
});

/** A copy of `geometry` colored `hex` through a vertex color attribute,
 * for the vertex-colored materials (GLOSS). */
export function painted(geometry: THREE.BufferGeometry, hex: string) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const rgb = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) rgb.set([c.r, c.g, c.b], k * 3);
  g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  return g;
}

/** A rug of `w` by `d` meters at `frame`, a woven pattern tinted `color`, with
 * a gold edge 3 cm wider on every side. */
export function rug(
  b: Batch,
  frame: Frame,
  w: number,
  d: number,
  color: string,
) {
  const at = inFrame(b, frame);
  at.add(BOX, surface("fabric_pattern_05", { scale: 1.5, color }), {
    position: [0, 0.006, 0],
    scale: [w, 0.012, d],
  });
  at.add(BOX, GOLD, {
    position: [0, 0.004, 0],
    scale: [w + 0.06, 0.008, d + 0.06],
  });
}

/** A shelf board `w` meters long and `depth` deep at `frame`, 3 cm thick, its
 * top at the frame's y. */
export function shelf(
  b: Batch,
  frame: Frame,
  w: number,
  mat: THREE.Material,
  depth = 0.26,
) {
  inFrame(b, frame).add(BOX, mat, {
    position: [0, -0.015, 0],
    scale: [w, 0.03, depth],
  });
}
