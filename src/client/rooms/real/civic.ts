// Shared building blocks for the home and civic interiors (Daydaze Hospital,
// City Jail, the apartment, the music studio): an institutional shell of
// three painted walls with a wainscot and handrail, a drop ceiling with its
// grid, and wall-mounted placards. Everything lands in a `Kit`
// (`../shops/food/real/kit.ts`), and every ceiling piece faces down so the room
// still reads from the high camera. Positions are room-space meters (y up, +z
// south); walls are named by `bar.ts`'s `wallFrame` (north is the back wall).

import * as THREE from "three";
import { BOX, DOWN, FACE, Kit, sign } from "../shops/food/real/kit.ts";
import { WALL_YAW, type Wall, type wallFrame } from "./bar.ts";

type V3 = readonly [number, number, number];
/** A room's wall placement helper: what `wallFrame(halfX, backZ)` returns. */
export type Frame = ReturnType<typeof wallFrame>;

/** The paint of a three-wall shell. `wall` is the upper wall (a hex or a
 * surface material), `wainscot` the lower band, `rail` the handrail and
 * `base` the baseboard (hex strings). */
export type ShellPaint = {
  wall: THREE.Material | string;
  wainscot: string;
  rail: string;
  base: string;
  /** Height of the wainscot band in meters. */
  band?: number;
};

/**
 * The north, west and east walls of a room whose floor spans
 * `[-halfX, halfX]` by `[backZ, frontZ]`, `height` tall: painted upper wall,
 * a wainscot band, a handrail and a baseboard on the inside face. The south
 * side stays open for the camera. The wall slabs are 0.3 m thick and stand
 * just behind the floor's edge (their inner face is at the floor limit), and
 * the north one is 0.6 m longer than the floor so it closes the corners.
 */
export function wallShell(
  kit: Kit,
  frame: Frame,
  { halfX, backZ, frontZ, height }: Dims,
  paint: ShellPaint,
) {
  const band = paint.band ?? 1.0;
  const zc = (backZ + frontZ) / 2;
  for (const wall of ["N", "W", "E"] as const) {
    const len = wall === "N" ? halfX * 2 + 0.6 : frontZ - backZ;
    const a = wall === "N" ? 0 : zc;
    const body = frame.onWall(wall, a, height / 2, -0.15);
    const size = frame.sized(wall, len, height, 0.3);
    if (typeof paint.wall === "string")
      kit.box("matte", paint.wall, body, size);
    else kit.mat(paint.wall, BOX, body, size);
    const inner = wall === "N" ? halfX * 2 : len;
    kit.box(
      "matte",
      paint.wainscot,
      frame.onWall(wall, a, band / 2, 0.012),
      frame.sized(wall, inner, band, 0.024),
    );
    kit.box(
      "matte",
      paint.rail,
      frame.onWall(wall, a, band + 0.03, 0.04),
      frame.sized(wall, inner, 0.06, 0.08),
    );
    kit.box(
      "matte",
      paint.base,
      frame.onWall(wall, a, 0.06, 0.02),
      frame.sized(wall, inner, 0.12, 0.04),
    );
  }
}

/** A room's floor and height: x spans `[-halfX, halfX]`, z spans
 * `[backZ, frontZ]` (back is north), `height` is the ceiling, in meters. */
export type Dims = {
  halfX: number;
  backZ: number;
  frontZ: number;
  height: number;
};

/**
 * A drop ceiling: one down-facing plane with a 0.6 m grid of thin dark
 * runners, so it reads as ceiling tiles from below and vanishes from above.
 * The grid starts 0.6 m from the west and north edges, so it is not centered.
 * `tile` and `runner` are hex colors.
 */
export function dropCeiling(
  kit: Kit,
  { halfX, backZ, frontZ, height }: Dims,
  tile = "#dcdedb",
  runner = "#a8aba7",
) {
  const zc = (backZ + frontZ) / 2;
  kit.piece(
    "matte",
    DOWN,
    tile,
    [0, height, zc],
    [halfX * 2, 1, frontZ - backZ],
  );
  for (let x = -halfX + 0.6; x < halfX - 0.01; x += 0.6)
    kit.piece(
      "matte",
      DOWN,
      runner,
      [x, height - 0.003, zc],
      [0.025, 1, frontZ - backZ],
    );
  for (let z = backZ + 0.6; z < frontZ - 0.01; z += 0.6)
    kit.piece(
      "matte",
      DOWN,
      runner,
      [0, height - 0.003, z],
      [halfX * 2, 1, 0.025],
    );
}

/** A flat printed or lit placard (a sign, a poster, a screen) on a wall:
 * `[w, h]` meters, centered at `a` along the wall and `y` up, `out` meters off
 * the wall (3 cm by default), facing into the room. `material` is its texture. */
export function placard(
  kit: Kit,
  frame: Frame,
  wall: Wall,
  a: number,
  y: number,
  [w, h]: readonly [number, number],
  material: THREE.Material,
  out = 0.03,
) {
  kit.mat(
    material,
    FACE,
    frame.onWall(wall, a, y, out),
    [w, h, 1],
    [0, WALL_YAW[wall], 0],
  );
}

/** A box mounted flush on a wall (its back on the wall plane): `a` along it, `y`
 * up (its center), sized `len` along the wall, `h` high, `t` thick (out into
 * the room). */
export function wallBox(
  kit: Kit,
  frame: Frame,
  wall: Wall,
  finish: "matte" | "gloss" | "metal",
  color: THREE.ColorRepresentation,
  a: number,
  y: number,
  len: number,
  h: number,
  t: number,
) {
  kit.box(
    finish,
    color,
    frame.onWall(wall, a, y, t / 2),
    frame.sized(wall, len, h, t),
  );
}

/**
 * A simple text placard material: `lines` centered on a colored ground (`bg`,
 * ink `ink`), on a `w` by `h` pixel canvas cached by `key`. The type shrinks
 * so the widest line fits 90 percent of the width. `frame` is an optional
 * border color, `font` the weight (default "700") and `glow` makes it lit.
 */
export function textSign(
  key: string,
  w: number,
  h: number,
  bg: string,
  ink: string,
  lines: readonly string[],
  { glow = 0, font = "700", frame = "" } = {},
) {
  return sign(
    key,
    w,
    h,
    (ctx) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      if (frame) {
        ctx.strokeStyle = frame;
        ctx.lineWidth = Math.max(2, h * 0.03);
        ctx.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h - h * 0.08);
      }
      ctx.fillStyle = ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const step = h / (lines.length + 0.6);
      const face = "'Helvetica Neue', Arial, 'Liberation Sans', sans-serif";
      // shrink the type until the widest line fits inside the sign
      let px = Math.round(step * 0.62);
      ctx.font = `${font} ${px}px ${face}`;
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (widest > w * 0.9) {
        px = Math.floor((px * w * 0.9) / widest);
        ctx.font = `${font} ${px}px ${face}`;
      }
      lines.forEach((l, i) => ctx.fillText(l, w / 2, step * (i + 0.8)));
    },
    glow,
  );
}

/** A pleated curtain run from `[x0, z0]` to `[x1, z1]` and from `y0` up to
 * `y1`: thin alternating panels (one every 10 cm, each 11 cm wide, offset
 * +-2.5 cm from the line so they zigzag), in `color`, with an optional mesh band
 * 0.52 m deep along the top. The zigzag offset is across the line only for a
 * run along x or z. */
export function pleatedCurtain(
  kit: Kit,
  [x0, z0]: readonly [number, number],
  [x1, z1]: readonly [number, number],
  [y0, y1]: readonly [number, number],
  color: string,
  mesh?: string,
) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.round(len / 0.1));
  const yaw = Math.atan2(x1 - x0, z1 - z0);
  const along = z1 - z0 ? "z" : "x";
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const wob = (i % 2 ? 1 : -1) * 0.025;
    const px = x0 + (x1 - x0) * t;
    const pz = z0 + (z1 - z0) * t;
    const h = mesh ? 0.52 : 0;
    const body: V3 = [
      px + (along === "z" ? wob : 0),
      (y0 + y1 - h) / 2,
      pz + (along === "x" ? wob : 0),
    ];
    const size: V3 = [0.11, y1 - y0 - h, 0.02];
    kit.box("matte", color, body, size, [0, yaw + Math.PI / 2, 0]);
    if (mesh)
      kit.box(
        "matte",
        mesh,
        [body[0], y1 - h / 2, body[2]],
        [0.11, h, 0.008],
        [0, yaw + Math.PI / 2, 0],
      );
  }
}

/**
 * Painted cinderblock: grout lines every 0.2 m (the courses) from `y0` to
 * `y1` along `wall`, `len` long centered on `a`, drawn as hairline boxes (12 mm
 * tall, 4 mm proud of the wall) so the flat paint reads as block. Only the
 * horizontal courses are drawn, not the vertical joints.
 */
export function blockCourses(
  kit: Kit,
  frame: Frame,
  wall: Wall,
  a: number,
  len: number,
  [y0, y1]: readonly [number, number],
  color = "#a9ada6",
) {
  for (let y = y0 + 0.2; y < y1 - 0.01; y += 0.2)
    kit.box(
      "matte",
      color,
      frame.onWall(wall, a, y, 0.004),
      frame.sized(wall, len, 0.012, 0.008),
    );
}
