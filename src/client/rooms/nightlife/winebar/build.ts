// Cellar 214 as a West Village wine bar, built into one Kit: whitewashed brick
// over a dark green paneled dado, a black-and-white tile floor, a white-marble
// bar on an oak front under hung stemware and glass-globe pendants, floor to
// ceiling oak racks of bottles, a cheese board and a by-the-glass chalkboard.
// The south side stays open for the camera. Models (stools, barrels, the
// stacked casks, cheese box, chairs) are placed in ../WineBar.tsx. Note the
// "by the glass" board lists wines and prices and is not tier-aware (unlike
// the bottle labels and the pouring game), so every age reads it.

import * as THREE from "three";
import {
  BAR,
  BARRELS,
  BOUNDS,
} from "../../../../game/venues/nightlife/wineBar.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  DOWN,
  FACE,
  GLASS,
  Kit,
  UP,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import {
  BRASS,
  boardSign,
  candle,
  coupe,
  lightPool,
  napkin,
  sconce,
  tumbler,
  WALL_YAW,
  wallFrame,
} from "../../real/bar.ts";

// Room bounds in meters: x0/x1 west/east, z0 north (the rack wall), z1 south
// (the open front).
const { x0, x1, z0, z1 } = BOUNDS;
/** Ceiling height in meters. */
export const HEIGHT = 3.4;
const frame = wallFrame(x1, z0);
// wall placement helpers: "N" back wall, "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Room width (x) and depth (z), meters. */
const LEN = x1 - x0;
const SIDE = z1 - z0;

const BRICK = surface("white_bricks", {
  scale: 0.5,
  color: "#fff6ea",
  roughness: 0.9,
});
const DADO = surface("wood_plank_wall", {
  scale: 0.6,
  color: "#2a3a30",
  roughness: 0.55,
});
const OAK = surface("wood_veneer", {
  scale: 1.2,
  color: "#6a4228",
  roughness: 0.5,
});
const BAR_TOP = surface("marble_01", {
  scale: 0.8,
  color: "#d4d0cc",
  roughness: 0.22,
});
const CEILING = surface("white_plaster_02", {
  scale: 0.5,
  color: "#bdb4a6",
  roughness: 0.95,
});
/** Unit plane for the hanging stemware stems (scaled per use). */
const PLANE = new THREE.PlaneGeometry(1, 1);
/** Warm HDR color of the globe pendants' bulbs. */
const GLOBE = new THREE.Color("#ffb86a").multiplyScalar(2.2);

/** The rack rows' heights in meters, shared with the bottles in WineBar.tsx. */
export const RACK_YS = [0.9, 1.35, 1.8, 2.25, 2.7] as const;

/**
 * Adds the wine bar's shell, bar, racks, hung stemware, pendants, barrel
 * table tops, chalkboard and sign to `kit`.
 */
export function buildCellar(kit: Kit) {
  kit.mat(CEILING, DOWN, [0, HEIGHT, 0], [LEN, 1, SIDE]);
  for (const z of [-3.4, 0, 3.4])
    kit.piece("matte", DOWN, "#2a1c14", [0, HEIGHT - 0.01, z], [LEN, 1, 0.34]);

  for (const wall of ["N", "W", "E"] as const) {
    const L = wall === "N" ? LEN : SIDE;
    kit.mat(
      BRICK,
      BOX,
      onWall(wall, 0, HEIGHT / 2, -0.1),
      sized(wall, L, HEIGHT, 0.2),
    );
    kit.mat(DADO, BOX, onWall(wall, 0, 0.55, 0.03), sized(wall, L, 1.1, 0.06));
    kit.box(
      "matte",
      "#1a241e",
      onWall(wall, 0, 1.13, 0.05),
      sized(wall, L, 0.06, 0.09),
    );
    kit.box(
      "matte",
      "#141a16",
      onWall(wall, 0, 0.07, 0.05),
      sized(wall, L, 0.14, 0.08),
    );
  }
  kit.mat(wearMaterial(), UP, [-1, 0.006, -2.4], [8.8, 1, 1.8]);
  kit.mat(wearMaterial(), UP, [0, 0.006, 3.6], [6, 1, 3]);
  lightPool(kit, [-1, -2.6], 7.5, "#ffb070", 0.15);
  lightPool(kit, [5.4, 0.3], 5, "#ff9a5a", 0.14);

  // ---- the bar: an oak front, a white-marble top, a brass rail, candles ----
  const bw = BAR.x1 - BAR.x0;
  const bx = (BAR.x0 + BAR.x1) / 2;
  const bz = (BAR.z0 + BAR.z1) / 2;
  kit.mat(OAK, BOX, [bx, 0.52, bz], [bw, 1.04, BAR.z1 - BAR.z0]);
  for (let x = BAR.x0 + 0.5; x < BAR.x1 - 0.3; x += 0.9)
    kit.box("matte", "#3e2412", [x, 0.5, BAR.z1 + 0.006], [0.74, 0.7, 0.014]);
  kit.mat(BAR_TOP, BOX, [bx, 1.065, bz + 0.04], [bw + 0.12, 0.05, 0.96]);
  kit.cyl("metal", BRASS, [bx, 0.2, BAR.z1 + 0.25], 0.05, bw - 0.2, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (let x = BAR.x0 + 0.5; x <= BAR.x1 - 0.4; x += 1.5)
    kit.cyl("metal", BRASS, [x, 0.1, BAR.z1 + 0.25], 0.03, 0.2);
  for (let x = BAR.x0 + 0.5; x < BAR.x1; x += 1.8) {
    candle(kit, [x, 1.09, BAR.z1 - 0.1]);
    napkin(kit, [x + 0.5, 1.09, BAR.z1 + 0.1], x);
  }
  coupe(kit, [-3.8, 1.09, BAR.z1 + 0.05], "#e8d890");
  coupe(kit, [-2.2, 1.09, BAR.z1 + 0.08], "#a02a40");
  tumbler(kit, [-0.4, 1.09, BAR.z1 + 0.06]);
  coupe(kit, [1.4, 1.09, BAR.z1 + 0.05], "#e8d890");
  coupe(kit, [2.6, 1.09, BAR.z1 + 0.08], "#a02a40");
  // a cheese board: a round oak board, wedges and a knife
  kit.cyl("matte", "#8a5a30", [-3.3, 1.1, BAR.z1 - 0.12], 0.36, 0.03);
  for (const [dx, dz, c] of [
    [-0.06, 0.04, "#efe0a0"],
    [0.07, 0.0, "#e8a850"],
    [0.0, -0.08, "#f2eee0"],
  ] as const)
    kit.box(
      "matte",
      c,
      [-3.3 + dx, 1.13, BAR.z1 - 0.12 + dz],
      [0.1, 0.04, 0.08],
      [0, dx * 6, 0],
    );

  // ---- floor-to-ceiling oak racks behind the bar ----
  kit.box("matte", "#241810", [bx, 1.6, z0 + 0.06], [bw + 0.2, 3.2, 0.1]);
  for (const y of RACK_YS)
    kit.mat(OAK, BOX, [bx, y - 0.02, z0 + 0.3], [bw, 0.03, 0.4]);
  for (let x = BAR.x0; x <= BAR.x1 + 0.01; x += bw / 4)
    kit.mat(OAK, BOX, [x, 1.8, z0 + 0.3], [0.06, 2.6, 0.4]);
  kit.mat(OAK, BOX, [bx, 0.45, z0 + 0.3], [bw, 0.9, 0.4]);
  for (let x = BAR.x0 + 0.5; x < BAR.x1 - 0.3; x += 1.0)
    kit.box("matte", "#3e2412", [x, 0.45, z0 + 0.51], [0.84, 0.7, 0.014]);

  // ---- stemware hung over the bar on a rail, and glass-globe pendants ----
  kit.box("matte", "#2a1c14", [bx, 2.5, BAR.z1 - 0.3], [bw - 1, 0.05, 0.14]);
  for (const x of [BAR.x0 + 0.6, BAR.x1 - 0.6])
    kit.cyl(
      "metal",
      BRASS,
      [x, (2.5 + HEIGHT) / 2, BAR.z1 - 0.3],
      0.01,
      HEIGHT - 2.5,
    );
  for (let x = BAR.x0 + 1; x < BAR.x1 - 0.9; x += 0.3) {
    kit.mat(GLASS, PLANE, [x, 2.3, BAR.z1 - 0.3], [0.006, 0.2, 0.006]);
    kit.mat(
      GLASS,
      new THREE.CylinderGeometry(0.5, 0.2, 1, 12),
      [x, 2.15, BAR.z1 - 0.3],
      [0.09, 0.1, 0.09],
    );
  }
  for (const x of [-3.6, -1.4, 0.8, 2.8]) globe(kit, [x, HEIGHT, -3.2], 1.0);
  for (const [bx2, bz2] of BARRELS) globe(kit, [bx2, HEIGHT, bz2], 1.1);

  // ---- barrel tables: oak tops, candles, glasses (barrels are models) ----
  for (const [x, z] of BARRELS) {
    kit.cyl("matte", "#6a4228", [x, 1.04, z], 0.72, 0.045);
    candle(kit, [x, 1.065, z]);
    coupe(kit, [x - 0.2, 1.065, z + 0.12], "#e8d890");
    coupe(kit, [x + 0.18, 1.065, z - 0.1], "#a02a40");
  }

  // ---- boards, sconces, the sign ----
  kit.mat(
    boardSign(
      "wb-glass",
      "by the glass",
      [
        "Pinot Gris ...... 14",
        "Grenache ........ 15",
        "Cab. Franc ..... 16",
        "Orange wine .... 15",
        "Sparkling ....... 13",
        "Sherry (2oz) .... 9",
      ],
      { w: 320, h: 400 },
    ),
    FACE,
    onWall("E", -4.4, 1.7, 0.03),
    [0.9, 1.12, 1],
    [0, WALL_YAW.E, 0],
  );
  for (const [da, dy, w, h] of [
    [0, 0.58, 1.0, 0.05],
    [0, -0.58, 1.0, 0.05],
    [-0.48, 0, 0.05, 1.16],
    [0.48, 0, 0.05, 1.16],
  ] as const)
    kit.box(
      "matte",
      "#2a1c14",
      onWall("E", -4.4 + da, 1.7 + dy, 0.035),
      sized("E", w, h, 0.04),
    );
  for (const a of [-4.4, 4.2]) sconce(kit, onWall("W", a, 2.1, 0), WALL_YAW.W);
  for (const a of [-1, 3]) sconce(kit, onWall("E", a, 2.1, 0), WALL_YAW.E);
  kit.mat(
    sign(
      "wb-sign",
      256,
      64,
      (ctx, w, h) => {
        ctx.fillStyle = "#1a241e";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#a8843f";
        ctx.lineWidth = 3;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = "#e8d8a8";
        ctx.textAlign = "center";
        ctx.font = `italic 700 ${h * 0.46}px Georgia, serif`;
        ctx.fillText("Cellar 214", w / 2, h * 0.64);
      },
      0.5,
    ),
    FACE,
    onWall("N", 4.6, 2.4, 0.03),
    [1.5, 0.38, 1],
  );
}

/** A glass-globe pendant: a cord, a brass cap, a clear shell round a lit bulb. */
function globe(
  kit: Kit,
  [x, y, z]: readonly [number, number, number],
  drop: number,
) {
  kit.cyl("matte", "#141211", [x, y - drop / 2, z], 0.008, drop);
  kit.cyl("metal", BRASS, [x, y - drop, z], 0.05, 0.05);
  kit.mat(
    GLASS,
    new THREE.SphereGeometry(0.5, 16, 12),
    [x, y - drop - 0.14, z],
    [0.28, 0.28, 0.28],
  );
  kit.sphere("glow", GLOBE, [x, y - drop - 0.14, z], [0.1, 0.1, 0.1]);
}
