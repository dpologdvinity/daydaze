// The Back Room as an East Village speakeasy, built into one Kit: exposed dark
// brick over paneled wainscot, a low ceiling with beams and a copper pipe, a
// walnut bar under a foxed antique mirror, oxblood leather booths, an upright
// piano, a bookcase that is the door, bare Edison bulbs, candles, a
// reservation chalkboard and a framed menu. The south side stays open for the
// camera. Models (stools, chairs, barrels, plants, armchair, wall clock, bust)
// are placed in ../BackRoom.tsx. Note the framed "the list" below names
// cocktails with prices and is not tier-aware (unlike the bottle labels), so
// it reads the same at every age.

import * as THREE from "three";
import {
  BAR,
  BOOTHS,
  BOUNDS,
  PIANO,
} from "../../../../game/venues/nightlife/backRoom.ts";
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
  bareBulb,
  boardSign,
  candle,
  coupe,
  ledStrip,
  lightPool,
  napkin,
  tumbler,
  upright,
  WALL_YAW,
  wallFrame,
} from "../../real/bar.ts";
import { canvasTex } from "../../shared/materials.ts";

// Room bounds in meters: x0/x1 west/east, z0 north (the bar wall), z1 south
// (the open front, where the bookcase door stands).
const { x0, x1, z0, z1 } = BOUNDS;
/** Ceiling height in meters (low, for a speakeasy). */
export const HEIGHT = 2.8;
const frame = wallFrame(x1, z0);
// wall placement helpers: "N" back wall, "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Room width (x) and depth (z), meters. */
const LEN = x1 - x0;
const SIDE = z1 - z0;

const BRICK = surface("dark_brick_wall", {
  scale: 0.5,
  color: "#8a6a5a",
  roughness: 0.9,
});
const PANEL = surface("wood_plank_wall", {
  scale: 0.6,
  color: "#3a2418",
  roughness: 0.6,
});
const WALNUT = surface("wood_veneer", {
  scale: 1.2,
  color: "#4a2a1a",
  roughness: 0.45,
});
const RUG = surface("carpet_red", { scale: 0.6, color: "#e0988a" });
/** Foxed (spotted, aged) antique mirror: dark metal with a faint warm glow. */
const MIRROR = new THREE.MeshStandardMaterial({
  color: "#6a5a4a",
  metalness: 0.85,
  roughness: 0.32,
  emissive: "#1c1008",
  emissiveIntensity: 1,
});
/** Unit plane for mirrors and the book-spine face (scaled per use). */
const PLANE = new THREE.PlaneGeometry(1, 1);
/** Oxblood leather for the booth benches and the bar bumper. */
const LEATHER = "#4a1414";

/** Book spines for the bookcase that hides the door: four rows of colored
 * spines with a gold band, laid out by a small deterministic pattern. */
function spines() {
  return canvasTex(256, 256, (ctx) => {
    const colors = [
      "#6a1a1a",
      "#1a3a2a",
      "#2a2a5a",
      "#5a4a1a",
      "#3a1a3a",
      "#1a1a1a",
    ];
    for (let row = 0; row < 4; row++) {
      let x = 0;
      let k = row * 7;
      while (x < 256) {
        const w = 8 + ((k * 7) % 9);
        ctx.fillStyle = colors[k % colors.length] ?? "#1a1a1a";
        ctx.fillRect(x, row * 64 + 6, w - 1, 56 - ((k * 3) % 10));
        ctx.fillStyle = "#c8a050";
        ctx.fillRect(x + 2, row * 64 + 18, w - 5, 2);
        x += w;
        k++;
      }
    }
  });
}
/** Shared material carrying the spines canvas. */
const BOOKS = new THREE.MeshStandardMaterial({ map: spines(), roughness: 0.8 });

/** The bottle shelves' heights, shared with the bottles in BackRoom.tsx. */
export const SHELVES = [1.35, 1.9, 2.4] as const;

/** Adds the speakeasy's shell, bar, booths, piano and clutter to `kit`. */
export function buildBackRoom(kit: Kit) {
  // ceiling: near-black plaster, three beams across, a copper pipe along
  kit.piece("matte", DOWN, "#0e0a08", [0, HEIGHT, 0], [LEN, 1, SIDE]);
  for (const z of [-3.4, 0, 3.4])
    kit.piece("matte", DOWN, "#241810", [0, HEIGHT - 0.01, z], [LEN, 1, 0.3]);
  kit.piece("metal", DOWN, "#9a5a38", [0, HEIGHT - 0.02, 2.2], [LEN, 1, 0.1]);

  for (const wall of ["N", "W", "E"] as const) {
    const L = wall === "N" ? LEN : SIDE;
    kit.mat(
      BRICK,
      BOX,
      onWall(wall, 0, HEIGHT / 2, -0.1),
      sized(wall, L, HEIGHT, 0.2),
    );
    kit.mat(PANEL, BOX, onWall(wall, 0, 0.6, 0.03), sized(wall, L, 1.2, 0.06));
    kit.box(
      "matte",
      "#241410",
      onWall(wall, 0, 1.23, 0.05),
      sized(wall, L, 0.06, 0.09),
    );
    kit.box(
      "matte",
      "#1a100c",
      onWall(wall, 0, 0.07, 0.05),
      sized(wall, L, 0.14, 0.08),
    );
    kit.box(
      "matte",
      "#241410",
      onWall(wall, 0, HEIGHT - 0.06, 0.06),
      sized(wall, L, 0.12, 0.12),
    );
  }

  // the floor: a rug under the middle, scuffs, pools of candlelight
  kit.mat(RUG, UP, [-1, 0.008, 0.4], [4.6, 1, 3.4]);
  kit.mat(wearMaterial(), UP, [-1, 0.01, -3.0], [8.4, 1, 1.8]);
  kit.mat(wearMaterial(), UP, [0, 0.01, 4.2], [5, 1, 2.4]);
  lightPool(kit, [-1, -3.6], 7, "#ff9a3a", 0.16);
  lightPool(kit, [6.0, -0.4], 5, "#ff8a4a", 0.16);

  // ---- the bar: walnut, a leather bumper, a brass rail, an antique mirror ----
  const bw = BAR.x1 - BAR.x0;
  const bx = (BAR.x0 + BAR.x1) / 2;
  const bz = (BAR.z0 + BAR.z1) / 2;
  kit.mat(WALNUT, BOX, [bx, 0.52, bz], [bw, 1.04, BAR.z1 - BAR.z0]);
  for (let x = BAR.x0 + 0.5; x < BAR.x1 - 0.3; x += 0.9)
    kit.box("matte", "#2e1a10", [x, 0.5, BAR.z1 + 0.006], [0.74, 0.7, 0.014]);
  kit.mat(WALNUT, BOX, [bx, 1.065, bz], [bw + 0.1, 0.05, 0.9]);
  kit.cyl("matte", LEATHER, [bx, 1.11, BAR.z1 + 0.02], 0.08, bw + 0.1, [
    0,
    0,
    Math.PI / 2,
  ]);
  kit.cyl("metal", BRASS, [bx, 0.2, BAR.z1 + 0.25], 0.05, bw - 0.2, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (let x = BAR.x0 + 0.5; x <= BAR.x1 - 0.4; x += 1.5)
    kit.cyl("metal", BRASS, [x, 0.1, BAR.z1 + 0.25], 0.03, 0.2);
  // back bar cabinet, three mirror panels, shelves lit dimly from under
  kit.mat(WALNUT, BOX, [bx, 0.5, z0 + 0.2], [bw, 1.0, 0.36]);
  kit.mat(WALNUT, BOX, [bx, 1.02, z0 + 0.2], [bw + 0.1, 0.04, 0.42]);
  for (let i = 0; i < 3; i++)
    kit.mat(
      MIRROR,
      PLANE,
      [bx + (i - 1) * (bw / 3), 2.0, z0 + 0.012],
      [bw / 3 - 0.04, 2.0, 1],
    );
  for (let i = 0; i <= 3; i++)
    kit.box(
      "metal",
      BRASS,
      [BAR.x0 + (i * bw) / 3, 2.0, z0 + 0.02],
      [0.05, 2.0, 0.03],
    );
  for (const y of SHELVES) {
    kit.mat(GLASS, BOX, [bx, y - 0.02, z0 + 0.2], [bw, 0.025, 0.24]);
    ledStrip(
      kit,
      [bx, y - 0.045, z0 + 0.3],
      [bw - 0.2, 0.01, 0.01],
      new THREE.Color("#ff9a3a").multiplyScalar(0.9),
    );
  }
  for (let i = 0; i <= 3; i++)
    kit.box(
      "matte",
      "#241410",
      [BAR.x0 + 0.03 + (i * (bw - 0.06)) / 3, 2.0, z0 + 0.2],
      [0.05, 2.1, 0.24],
    );
  // on the bar: candles, coupes, tumblers, napkins
  for (const x of [-4.2, -2.2, -0.2, 1.8]) {
    candle(kit, [x, 1.09, bz + 0.1]);
    napkin(kit, [x + 0.5, 1.09, bz + 0.3], x);
  }
  coupe(kit, [-3.5, 1.09, bz + 0.3], "#c8a050");
  tumbler(kit, [-1.4, 1.09, bz + 0.28], "#8a4a1a");
  coupe(kit, [0.6, 1.09, bz + 0.3]);
  tumbler(kit, [2.4, 1.09, bz + 0.26], "#8a4a1a");

  // ---- booths on the east wall: high leather benches, tables, candles ----
  for (const {
    table: [tx, tz],
  } of BOOTHS) {
    kit.box("matte", LEATHER, [tx + 1.1, 0.23, tz], [0.9, 0.45, 1.8]);
    kit.box("matte", LEATHER, [tx + 1.5, 0.7, tz], [0.2, 1.4, 1.8]);
    for (let z = tz - 0.8; z <= tz + 0.8; z += 0.2)
      for (const y of [0.7, 1.0, 1.25])
        kit.box("metal", BRASS, [tx + 1.395, y, z], [0.016, 0.03, 0.03]);
    kit.mat(WALNUT, BOX, [tx, 0.74, tz], [1.0, 0.05, 1.2]);
    kit.cyl("metal", BRASS, [tx, 0.37, tz], 0.08, 0.72);
    kit.cyl("metal", BRASS, [tx, 0.015, tz], 0.4, 0.03);
    candle(kit, [tx, 0.765, tz]);
    coupe(kit, [tx - 0.25, 0.765, tz + 0.3], "#c8a050");
    tumbler(kit, [tx + 0.2, 0.765, tz - 0.3], "#8a4a1a");
  }

  // ---- the piano corner ----
  upright(kit, [x0, (PIANO.z0 + PIANO.z1) / 2], 0, 1.8);
  candle(kit, [x0 + 0.2, 1.34, (PIANO.z0 + PIANO.z1) / 2 + 0.5]);
  lightPool(kit, [-6.8, 0.1], 3.4, "#ffa860", 0.16);

  // ---- the bookcase door by the entrance (south edge of the room at z1, its
  // spines facing north into the room) ----
  kit.mat(WALNUT, BOX, [-3.6, 1.3, z1 - 0.2], [2.2, 2.6, 0.4]);
  kit.mat(BOOKS, PLANE, [-3.6, 1.3, z1 - 0.41], [2.0, 2.4, 1], [0, Math.PI, 0]);

  // ---- Edison bulbs over the bar and the room ----
  for (let x = BAR.x0 + 0.6; x < BAR.x1; x += 1.6)
    bareBulb(kit, [x, HEIGHT, -3.6], 1.0);
  for (const [x, z] of [
    [-3, 1],
    [0.5, 1.4],
    [3, 0.6],
    [6, 3],
  ] as const)
    bareBulb(kit, [x, HEIGHT, z], 0.8);

  // ---- boards and frames ----
  // the reservation chalkboard, north wall past the bar
  kit.mat(
    boardSign(
      "br-res",
      "reservations",
      [
        "7:30  Parker x2",
        "8:00  Okafor x4",
        "8:15  Ruiz x2",
        "9:00  walk-ins!",
        "10:30  Bell x6",
      ],
      { w: 320, h: 400 },
    ),
    FACE,
    onWall("N", 5.4, 1.7, 0.03),
    [0.9, 1.1, 1],
  );
  for (const [da, dy, w, h] of [
    [0, 0.56, 1.0, 0.05],
    [0, -0.56, 1.0, 0.05],
    [-0.48, 0, 0.05, 1.12],
    [0.48, 0, 0.05, 1.12],
  ] as const)
    kit.box(
      "matte",
      "#241410",
      onWall("N", 5.4 + da, 1.7 + dy, 0.035),
      sized("N", w, h, 0.04),
    );
  // a framed cocktail list on the west wall, and a brass plaque by the piano
  kit.mat(
    boardSign(
      "br-menu",
      "the list",
      [
        "Old Cartographer 15",
        "Smoke & Honey 16",
        "Rye Sour 14",
        "Bitter Orange 15",
        "House Martini 16",
      ],
      { bg: "#e8e0c8", ink: "#2a1c10", w: 320, h: 400 },
    ),
    FACE,
    onWall("W", 3.6, 1.8, 0.03),
    [0.6, 0.75, 1],
    [0, WALL_YAW.W, 0],
  );
  kit.mat(
    sign("br-plaque", 256, 32, (ctx, w, h) => {
      ctx.fillStyle = "#8a6a30";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#2a1c08";
      ctx.textAlign = "center";
      ctx.font = `700 ${h * 0.5}px serif`;
      ctx.fillText("PLEASE KEEP VOICES LOW", w / 2, h * 0.65);
    }),
    FACE,
    onWall("W", -5.6, 2.0, 0.03),
    [0.5, 0.12, 1],
    [0, WALL_YAW.W, 0],
  );
}
