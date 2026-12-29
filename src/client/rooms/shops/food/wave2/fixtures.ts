// Small fixtures the second wave of food interiors share, drawn into a
// `Kit` (food/real/kit.ts): ceiling pendants and paper lanterns, a stack of
// bowls, a tip jar, a chopstick holder and a rack of tickets. Everything is
// vertex-colored and merged by the Kit, so a room full of them is a few draw
// calls. Lit parts use the "glow" finish (past 1.0, so the bloom pass picks
// them up) and carry no real light. Used by the ramen, sushi, bistro and
// patisserie rooms and borrowed by the skate diner and espresso lab (see
// ../../README.md for the shops rooms; ../real/kit.ts for `Kit`).

import * as THREE from "three";
import { canvasTex } from "../../../shared/materials.ts";
import { CONE, CYL, DOWN, type Kit } from "../real/kit.ts";

/** An (x, y, z) triple in meters. */
type V3 = readonly [number, number, number];

/** A unit-diameter disc facing down: the lit underside of a shade. */
export const DISC_DOWN = new THREE.CircleGeometry(0.5, 24).rotateX(Math.PI / 2);

/**
 * A dome pendant lamp: a cord from the ceiling at `ceiling`, an enamel dome
 * `d` wide and a glowing bulb face under it. `drop` is the cord length.
 */
export function pendant(
  kit: Kit,
  [x, z]: readonly [number, number],
  ceiling: number,
  drop: number,
  d: number,
  shade: THREE.ColorRepresentation,
  glow: THREE.ColorRepresentation,
) {
  const top = ceiling - drop;
  kit.cyl("matte", "#1c1816", [x, ceiling - drop / 2, z], 0.012, drop);
  kit.piece("gloss", CONE, shade, [x, top - d * 0.16, z], [d, d * 0.32, d]);
  kit.piece(
    "glow",
    DISC_DOWN,
    glow,
    [x, top - d * 0.31, z],
    [d * 0.85, 1, d * 0.85],
  );
  kit.sphere(
    "glow",
    glow,
    [x, top - d * 0.3, z],
    [d * 0.26, d * 0.26, d * 0.26],
  );
}

/**
 * A round paper lantern (a chochin): a lit red body with a black cap and foot
 * and three thin ribs, hung on a cord from `ceiling`. `d` is its width, `h`
 * its height; its base hangs at `y`.
 */
export function lantern(
  kit: Kit,
  [x, y, z]: V3,
  ceiling: number,
  d: number,
  h: number,
  color: THREE.ColorRepresentation,
) {
  kit.cyl(
    "matte",
    "#1c1816",
    [x, (ceiling + y + h) / 2, z],
    0.01,
    ceiling - y - h,
  );
  kit.piece("glow", CYL, color, [x, y + h / 2, z], [d, h * 0.86, d]);
  kit.cyl("matte", "#17120f", [x, y + h - 0.012, z], d * 0.5, 0.025);
  kit.cyl("matte", "#17120f", [x, y + 0.012, z], d * 0.5, 0.025);
  for (const k of [0.3, 0.5, 0.7])
    kit.cyl("matte", "#2a1a14", [x, y + h * k, z], d * 1.01, 0.008);
}

/** A stack of `n` bowls `d` wide, base at y, rims alternating two colors. */
export function bowlStack(
  kit: Kit,
  [x, y, z]: V3,
  n: number,
  d: number,
  body: THREE.ColorRepresentation,
  rim: THREE.ColorRepresentation,
) {
  for (let i = 0; i < n; i++) {
    kit.cyl("gloss", body, [x, y + 0.03 + i * 0.045, z], d, 0.06);
    kit.cyl("gloss", rim, [x, y + 0.058 + i * 0.045, z], d * 1.02, 0.008);
  }
}

/** A tip jar: a glass jar with a few bills and a paper label. */
export function tipJar(kit: Kit, [x, y, z]: V3) {
  kit.cyl("gloss", "#cfe3e0", [x, y + 0.09, z], 0.12, 0.18);
  kit.box(
    "matte",
    "#6f9d62",
    [x, y + 0.07, z],
    [0.07, 0.09, 0.03],
    [0, 0.5, 0.15],
  );
  kit.box(
    "matte",
    "#8fb07a",
    [x + 0.01, y + 0.05, z],
    [0.06, 0.07, 0.03],
    [0, -0.3, -0.1],
  );
  kit.cyl("metal", "#9a9da0", [x, y + 0.185, z], 0.125, 0.015);
  kit.box("matte", "#f2eddc", [x, y + 0.09, z + 0.061], [0.08, 0.04, 0.004]);
}

/**
 * A chopstick caddy at (x, y, z) (its base): a lacquered box with `n` pairs
 * standing in it, fanned along its length and turned by `yaw` radians.
 * `n` must be 2 or more (a single pair would divide by zero when spacing).
 */
export function chopsticks(kit: Kit, [x, y, z]: V3, n = 6, yaw = 0) {
  kit.box("gloss", "#2a1a14", [x, y + 0.04, z], [0.2, 0.08, 0.07], [0, yaw, 0]);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1) - 0.5) * 0.15;
    kit.cyl("matte", "#d9bd8a", [x + u * c, y + 0.12, z - u * s], 0.008, 0.17, [
      0.06 * (i % 2 ? 1 : -1),
      0,
      0.05 * (i % 3 ? 1 : -1),
    ]);
  }
}

/**
 * A ticket rail: a steel bar from `x0` to `x1` at height `y`, with paper
 * order tickets hanging off it at seeded spacing (`rnd` returns 0..1).
 */
export function ticketRail(
  kit: Kit,
  [x0, x1]: readonly [number, number],
  y: number,
  z: number,
  rnd: () => number,
) {
  kit.box("metal", "#b8bcc0", [(x0 + x1) / 2, y, z], [x1 - x0, 0.02, 0.02]);
  for (const x of [x0, x1])
    kit.box("metal", "#8e9296", [x, y - 0.06, z], [0.02, 0.14, 0.02]);
  let at = x0 + 0.08;
  while (at < x1 - 0.06) {
    const len = 0.08 + rnd() * 0.07;
    kit.box(
      "matte",
      rnd() > 0.3 ? "#f1eee2" : "#ecd9a0",
      [at, y - len / 2 - 0.01, z + 0.012],
      [0.05, len, 0.002],
      [0, 0, (rnd() - 0.5) * 0.12],
    );
    at += 0.06 + rnd() * 0.07;
  }
}

/** A flat strip of light (a fluorescent tube in a kitchen) of size (w, d) under a hood at (x, y, z), facing down. */
export function tube(
  kit: Kit,
  [x, y, z]: V3,
  [w, d]: readonly [number, number],
  color: THREE.ColorRepresentation,
) {
  kit.box("metal", "#cfd1cf", [x, y + 0.012, z], [w + 0.06, 0.02, d + 0.06]);
  kit.piece("glow", DOWN, color, [x, y - 0.002, z], [w, 1, d]);
}

/** The lazily created shared steam material. */
let steamMat: THREE.MeshBasicMaterial | undefined;
/**
 * A soft white wisp for steam standing over a pot: a radial fade, drawn once
 * and shared. Put it on a crossed pair of upright planes; it is static, so
 * it reads as haze rather than motion.
 */
export function steam(): THREE.MeshBasicMaterial {
  steamMat ??= new THREE.MeshBasicMaterial({
    map: canvasTex(64, 128, (ctx) => {
      const g = ctx.createRadialGradient(32, 80, 2, 32, 64, 62);
      g.addColorStop(0, "rgba(255,255,255,0.22)");
      g.addColorStop(0.5, "rgba(255,255,255,0.07)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 128);
    }),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  return steamMat;
}
