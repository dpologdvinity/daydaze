// The building kit of the real food interiors (turo-turo, boba cafe, bakery,
// halo-halo cafe): shared geometries, a handful of vertex-colored finishes,
// a `Kit` that merges every posed piece into one mesh per material, cached
// painted signs, and the soft contact-shadow decals. Everything built here is
// static: a room builds its Kit once in `useMemo`. Despite the "food" name, the
// bookshop, florist, market, video, vinyl and other shop fit-outs use it too;
// wave 2 (../wave2) and wave 3 (../wave3) add fixtures and shells on top. Part
// of the shops rooms (see ../../README.md). Units are meters; +y up, +z is
// the south (door) side of a room.

import * as THREE from "three";
import { Batch } from "../../../shared/batch.ts";
import { isMesh } from "../../../../world/guards.ts";
import { canvasTex } from "../../../shared/materials.ts";

/** Unit box centered on the origin; scale it to the piece's size in meters. */
export const BOX = new THREE.BoxGeometry(1, 1, 1);
/** Unit-diameter, unit-height cylinder along y. */
export const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
/** A cone, open at the base. */
export const CONE = new THREE.ConeGeometry(0.5, 1, 20, 1, true);
/** A unit-diameter sphere. */
export const SPHERE = new THREE.SphereGeometry(0.5, 16, 12);
/** A unit square facing down: ceiling fixtures, culled when seen from above. */
export const DOWN = new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2);
/** A unit square facing up: decals on the floor and on counter tops. */
export const UP = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** A unit square facing +z (a sign on a wall that faces the front door). */
export const FACE = new THREE.PlaneGeometry(1, 1);

/** The vertex-colored finishes a piece can have. */
export type Finish = "matte" | "gloss" | "metal" | "glow";

/**
 * The four shared finish materials, one instance each for the whole game (so
 * a room's merged meshes batch to at most four draws plus its surface sets).
 * They are never disposed with a room.
 */
const FINISHES: Record<Finish, THREE.Material> = {
  matte: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
  }),
  gloss: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.28,
    metalness: 0.05,
  }),
  metal: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.7,
  }),
  // lit fixtures: past 1.0 so the bloom pass picks them up
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};

/** Clear glass: sneeze guards, case tops, cooler doors. */
export const GLASS = new THREE.MeshStandardMaterial({
  color: "#d4ecea",
  roughness: 0.05,
  metalness: 0.1,
  transparent: true,
  opacity: 0.16,
  depthWrite: false,
});

/**
 * A non-indexed copy of `geometry` with every vertex colored `color` (may
 * exceed 1 for lit fixtures), so one merged mesh can carry many colors.
 */
function tinted(geometry: THREE.BufferGeometry, color: THREE.Color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const n = g.getAttribute("position").count;
  const rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(rgb, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  return g;
}

/** An (x, y, z) triple in meters, or an (x, y, z) rotation in radians (Euler XYZ). */
type V3 = readonly [number, number, number];

/**
 * Collects posed pieces and merges each material's into one mesh (`build`).
 * Every method returns the kit so calls chain. `position` is the piece's
 * center, `scale` or `size` its dimensions in meters.
 */
export class Kit {
  readonly batch = new Batch();

  /** A vertex-colored piece. `color` is a hex string or an HDR color. */
  piece(
    finish: Finish,
    geometry: THREE.BufferGeometry,
    color: THREE.ColorRepresentation,
    position: V3,
    scale: V3,
    rotation?: V3,
  ) {
    this.batch.add(tinted(geometry, new THREE.Color(color)), FINISHES[finish], {
      position: [...position],
      scale: [...scale],
      rotation: rotation ? [...rotation] : undefined,
    });
    return this;
  }

  /** A vertex-colored box of `size` (width, height, depth) centered at `position`. */
  box(
    finish: Finish,
    color: THREE.ColorRepresentation,
    position: V3,
    size: V3,
    rotation?: V3,
  ) {
    return this.piece(finish, BOX, color, position, size, rotation);
  }

  /** A cylinder: `d` is the diameter, `h` the height, along y. */
  cyl(
    finish: Finish,
    color: THREE.ColorRepresentation,
    position: V3,
    d: number,
    h: number,
    rotation?: V3,
  ) {
    return this.piece(finish, CYL, color, position, [d, h, d], rotation);
  }

  /** A vertex-colored ellipsoid whose axis lengths are `size` (a diameter per axis). */
  sphere(
    finish: Finish,
    color: THREE.ColorRepresentation,
    position: V3,
    size: V3,
  ) {
    return this.piece(finish, SPHERE, color, position, size);
  }

  /** A piece in any material (a surface set, glass, a painted sign). */
  mat(
    material: THREE.Material,
    geometry: THREE.BufferGeometry,
    position: V3,
    scale: V3,
    rotation?: V3,
  ) {
    this.batch.add(geometry, material, {
      position: [...position],
      scale: [...scale],
      rotation: rotation ? [...rotation] : undefined,
    });
    return this;
  }

  /** Merges everything added so far into one mesh per material, as a group. */
  build() {
    return this.batch.build();
  }
}

/** The handwritten font stack for menu boards, price tags and chalk. */
export const HAND =
  "'Caveat', 'Segoe Print', 'Bradley Hand', 'Comic Neue', 'Comic Sans MS', cursive";
/** A bold sans for printed menus and lightboxes. */
export const PRINT = "'Helvetica Neue', 'Arial', 'Liberation Sans', sans-serif";

/** Painted-sign materials by key, shared across rooms so each canvas is drawn once. */
const signs = new Map<string, THREE.MeshStandardMaterial>();

/**
 * A painted sign as a material, cached by `key`: the canvas is drawn once.
 * `glow` above 0 makes it a lit sign (a lightbox or a screen) that shows
 * its colors in the dark too.
 */
export function sign(
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  glow = 0,
) {
  const cached = signs.get(key);
  if (cached) return cached;
  const map = canvasTex(w, h, (ctx) => draw(ctx, w, h));
  const m = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.55,
    ...(glow > 0
      ? { emissiveMap: map, emissive: "#ffffff", emissiveIntensity: glow }
      : {}),
  });
  signs.set(key, m);
  return m;
}

/**
 * Draws `text` wrapped to `maxW` px with the context's current font and
 * alignment, the first line's baseline at `y`, lines `lineH` px apart.
 * Returns the y just below the last line.
 */
export function paragraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
) {
  let line = "";
  let at = y;
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) {
      ctx.fillText(line, x, at);
      line = word;
      at += lineH;
    } else line = next;
  }
  if (line) ctx.fillText(line, x, at);
  return at + lineH;
}

/** The lazily created shared shadow-decal material. */
let blob: THREE.MeshBasicMaterial | undefined;
/** A soft dark radial decal, the contact shadow under a table or a fixture. */
function blobMaterial() {
  blob ??= new THREE.MeshBasicMaterial({
    map: canvasTex(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
      g.addColorStop(0, "rgba(12,8,4,0.55)");
      g.addColorStop(0.6, "rgba(12,8,4,0.22)");
      g.addColorStop(1, "rgba(12,8,4,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return blob;
}

/** Contact shadows on the floor: `[x, z, width, depth]` each. */
export function contactShadows(
  kit: Kit,
  spots: readonly (readonly [number, number, number, number])[],
) {
  for (const [x, z, w, d] of spots)
    kit.mat(blobMaterial(), UP, [x, 0.006, z], [w, 1, d]);
}

/** The lazily created shared floor-wear material. */
let wear: THREE.MeshBasicMaterial | undefined;
/** Foot-traffic wear: dark smudges where people queue and walk, drawn as one
 * translucent decal over the floor. */
export function wearMaterial() {
  wear ??= new THREE.MeshBasicMaterial({
    map: canvasTex(256, 192, (ctx) => {
      ctx.clearRect(0, 0, 256, 192);
      // a seeded scatter, so the wear is the same every load
      let s = 7;
      const rnd = () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
      };
      for (let i = 0; i < 46; i++) {
        const x = rnd() * 256;
        const y = rnd() * 192;
        const r = 8 + rnd() * 26;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(40,28,16,${0.05 + rnd() * 0.07})`);
        g.addColorStop(1, "rgba(40,28,16,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return wear;
}

/**
 * Disposes the geometry of every mesh in a built Kit group, including meshes
 * a room added to it later (a ceiling, say). Materials are not disposed: the
 * finishes, signs, wear and shadow decals are shared and stay.
 */
export function disposeGroup(group: THREE.Group) {
  group.traverse((o) => {
    if (isMesh(o)) o.geometry.dispose();
  });
}

/** A deterministic pseudo-random sequence in [0, 1), so a room's clutter is
 * the same on every load. */
export function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * A recessed troffer in a drop ceiling: a light frame and a glowing lens,
 * both facing down so they vanish when the room is seen from above.
 */
export function troffer(
  kit: Kit,
  [x, y, z]: V3,
  [w, d]: readonly [number, number],
  color: THREE.ColorRepresentation,
) {
  kit.piece(
    "matte",
    DOWN,
    "#cfcdc4",
    [x, y - 0.004, z],
    [w + 0.08, 1, d + 0.08],
  );
  kit.piece("glow", DOWN, color, [x, y - 0.012, z], [w, 1, d]);
}

/**
 * A steel wire shelving unit centered at (x, z) of size (w, d, h): four posts
 * and `levels` boards from y = 0.25 up to h - 0.1 (`levels` must be 2 or more).
 * Returns the y of each board's top so the caller can stock it.
 */
export function steelShelf(
  kit: Kit,
  [x, z]: readonly [number, number],
  [w, d, h]: V3,
  levels: number,
) {
  const tops: number[] = [];
  for (const px of [x - w / 2 + 0.02, x + w / 2 - 0.02])
    for (const pz of [z - d / 2 + 0.02, z + d / 2 - 0.02])
      kit.cyl("metal", "#aeb3b8", [px, h / 2, pz], 0.03, h);
  for (let i = 0; i < levels; i++) {
    const y = 0.25 + (i * (h - 0.35)) / (levels - 1);
    kit.box("metal", "#bfc4c8", [x, y, z], [w, 0.025, d]);
    tops.push(y + 0.0125);
  }
  return tops;
}

/** A round wall clock of diameter `d` facing +z (south), hung with its center at (x, y, z) against a north wall. */
export function wallClock(kit: Kit, [x, y, z]: V3, d = 0.34) {
  kit.piece(
    "gloss",
    CYL,
    "#1c1a18",
    [x, y, z + 0.015],
    [d, 0.03, d],
    [Math.PI / 2, 0, 0],
  );
  kit.piece(
    "matte",
    CYL,
    "#ece8dc",
    [x, y, z + 0.032],
    [d - 0.04, 0.01, d - 0.04],
    [Math.PI / 2, 0, 0],
  );
  kit.box(
    "matte",
    "#1c1a18",
    [x, y + d * 0.14, z + 0.042],
    [0.012, d * 0.3, 0.004],
  );
  kit.box(
    "matte",
    "#1c1a18",
    [x + d * 0.12, y, z + 0.042],
    [d * 0.24, 0.01, 0.004],
  );
}

/** A napkin dispenser standing at (x, y, z) (its base), turned by `yaw` radians: a chrome box with the napkins showing. */
export function napkinBox(kit: Kit, [x, y, z]: V3, yaw = 0) {
  kit.box(
    "metal",
    "#cfd2d6",
    [x, y + 0.06, z],
    [0.13, 0.12, 0.08],
    [0, yaw, 0],
  );
  kit.box(
    "matte",
    "#f1eee6",
    [x, y + 0.125, z],
    [0.11, 0.02, 0.06],
    [0, yaw, 0],
  );
}

/** A condiment bottle standing at (x, y, z) (its base): a body, a shoulder and a cap, `h` tall and `d` across; colors are plain soda/sauce hues, no brands. */
export function bottle(
  kit: Kit,
  [x, y, z]: V3,
  body: THREE.ColorRepresentation,
  cap: THREE.ColorRepresentation,
  h = 0.18,
  d = 0.045,
) {
  kit.cyl("gloss", body, [x, y + h * 0.4, z], d, h * 0.8);
  kit.cyl("gloss", body, [x, y + h * 0.84, z], d * 0.5, h * 0.12);
  kit.cyl("matte", cap, [x, y + h * 0.95, z], d * 0.55, h * 0.1);
}
