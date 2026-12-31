// The Midnight Horn (an uptown club on Park Avenue, styled as a Greenwich
// Village basement jazz club), built into one Kit: scuffed wood floor, brick walls hung with framed black-and-white
// photos, a low black ceiling with exposed pipe, a wood stage with an upright
// piano, an upright bass and a drum kit under amber spots with a little haze,
// red velvet stage drapes, a marble bar down the east wall, candlelit round
// tables, a handwritten set-times board (a drink minimum at 18+, a tea and soda bar
// at 13+) and a cover-charge sign. The south
// side stays open for the camera. Models (tables, chairs, stools, radio) are
// placed in ../JazzClub.tsx. Note the "tonight" board (cover and "2 drink
// min.") is not tier-aware, unlike the bottle labels on the back bar.

import * as THREE from "three";
import {
  BAND,
  BAR,
  BOUNDS,
  setsBoard,
  STAGE,
  TABLES,
} from "../../../../game/venues/nightlife/jazzClub.ts";
import { activeTier } from "../../../../game/core/age.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  CYL,
  DOWN,
  FACE,
  GLASS,
  Kit,
  UP,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import {
  BRASS,
  boardSign,
  candle,
  coupe,
  exitSign,
  framedPicture,
  hazeCone,
  lightPool,
  napkin,
  parCan,
  sconce,
  tumbler,
  upright,
  WALL_YAW,
  wallFrame,
} from "../../real/bar.ts";

// Room bounds in meters: x0/x1 west/east, z0 north (the stage wall), z1 south
// (the open front).
const { x0, x1, z0, z1 } = BOUNDS;
/** Ceiling height in meters (a low basement ceiling). */
export const HEIGHT = 3.2;
const frame = wallFrame(x1, z0);
// wall placement helpers: "N" back wall, "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Room width (x), depth (z) and the z of its center, meters. */
const LEN = x1 - x0;
const SIDE = z1 - z0;
const ZC = (z0 + z1) / 2;

const BRICK = surface("brick_wall_13", {
  scale: 0.5,
  color: "#8a6a5e",
  roughness: 0.9,
});
const WOOD = surface("wood_veneer", {
  scale: 1.2,
  color: "#5a3820",
  roughness: 0.5,
});
const MARBLE = surface("marble_01", {
  scale: 0.8,
  color: "#c8c4c0",
  roughness: 0.25,
});
const CURTAIN = surface("velour_velvet", {
  scale: 1,
  color: "#6a1424",
  roughness: 0.9,
});
/** The warm amber of the spots, haze and light pools (sRGB hex). */
const AMBER = "#ffa848";

/**
 * Adds the jazz club's shell, stage, band gear, bar and table settings to
 * `kit`. The band's gear sits at BAND[i].at (piano, bass, drums, horn); the
 * musicians themselves are CrowdFigures in ../JazzClub.tsx.
 */
export function buildJazz(kit: Kit) {
  // low black ceiling with exposed pipe and a spot rail over the stage
  kit.piece("matte", DOWN, "#0a0808", [0, HEIGHT, ZC], [LEN, 1, SIDE]);
  for (const [z, w, c] of [
    [-2.2, 0.12, "#2a2a2e"],
    [1.4, 0.16, "#4a3228"],
    [3.8, 0.1, "#2a2a2e"],
  ] as const)
    kit.piece("metal", DOWN, c, [0, HEIGHT - 0.01, z], [LEN, 1, w]);
  kit.piece("matte", DOWN, "#161416", [0, HEIGHT - 0.01, -3.6], [8.4, 1, 0.2]);

  for (const wall of ["N", "W", "E"] as const) {
    const L = wall === "N" ? LEN : SIDE;
    const a = wall === "N" ? 0 : ZC;
    kit.mat(
      BRICK,
      BOX,
      onWall(wall, a, HEIGHT / 2, -0.15),
      sized(wall, L, HEIGHT, 0.3),
    );
    kit.box(
      "matte",
      "#1a1210",
      onWall(wall, a, 0.08, 0.03),
      sized(wall, L, 0.16, 0.06),
    );
  }
  // wear: scuffs by the bar, the door and the stage apron
  kit.mat(wearMaterial(), UP, [6.6, 0.006, 0], [2.4, 1, 7]);
  kit.mat(wearMaterial(), UP, [0, 0.006, 4.2], [8, 1, 3]);
  kit.mat(wearMaterial(), UP, [0, 0.006, -2.8], [9, 1, 2]);
  lightPool(kit, [0, -2.6], 8, AMBER, 0.2);
  lightPool(kit, [6.8, 0], 4.6, "#ff9a4a", 0.14);

  // ---- the stage: a wood deck with a black apron, drapes, spots ----
  const sw = STAGE.x1 - STAGE.x0;
  const sd = STAGE.z1 - STAGE.z0;
  kit.mat(
    WOOD,
    BOX,
    [0, STAGE.height / 2, (STAGE.z0 + STAGE.z1) / 2],
    [sw, STAGE.height, sd],
  );
  kit.box(
    "matte",
    "#0c0a0a",
    [0, STAGE.height / 2 - 0.02, STAGE.z1 + 0.006],
    [sw - 0.1, STAGE.height - 0.1, 0.012],
  );
  for (const side of [-1, 1]) {
    kit.mat(
      CURTAIN,
      BOX,
      [side * (STAGE.x1 + 0.2), HEIGHT / 2, z0 + 0.4],
      [1.4, HEIGHT, 0.3],
    );
    for (let i = -2; i <= 2; i++)
      kit.box(
        "matte",
        "#3a0a14",
        [side * (STAGE.x1 + 0.2) + i * 0.26, HEIGHT / 2, z0 + 0.56],
        [0.04, HEIGHT, 0.04],
      );
  }
  for (const x of [-3.2, 0, 3.2]) {
    parCan(kit, [x, HEIGHT - 0.5, -3.6], [x * 0.1, -1, -0.5], AMBER);
    hazeCone(
      kit,
      [x, HEIGHT - 0.5, -3.6],
      [x * 0.9, STAGE.height, -5.6],
      0.7,
      AMBER,
      0.05,
    );
  }
  // the horn player's spot
  const horn = BAND[3];
  if (horn) lightPool(kit, horn.at, 2.4, AMBER, 0.3);

  // piano against the back wall, bass, and a drum kit
  const [px, pz] = BAND[0]?.at ?? [0, 0];
  upright(kit, [px, pz - 1.05], -Math.PI / 2, 1.5);
  const [bx, bz] = BAND[1]?.at ?? [0, 0];
  kit.mat(
    WOOD,
    new THREE.LatheGeometry(
      [
        [0.01, 0],
        [0.28, 0.1],
        [0.32, 0.45],
        [0.22, 0.75],
        [0.27, 1.0],
        [0.12, 1.25],
        [0.01, 1.3],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      16,
    ).scale(1, 1, 0.4),
    [bx + 0.45, STAGE.height, bz + 0.2],
    [1, 1, 1],
    [0, 0, -0.15],
  );
  kit.box(
    "matte",
    "#0e0c0e",
    [bx + 0.3, STAGE.height + 1.6, bz + 0.2],
    [0.06, 0.8, 0.05],
    [0, 0, -0.15],
  );
  const [dx, dz] = BAND[2]?.at ?? [0, 0];
  const dy = STAGE.height;
  kit.mat(
    CURTAIN,
    CYL,
    [dx, dy + 0.34, dz + 0.65],
    [0.7, 0.45, 0.7],
    [Math.PI / 2, 0, 0],
  );
  kit.cyl("metal", "#c8c8cc", [dx, dy + 0.34, dz + 0.4], 0.7, 0.01, [
    Math.PI / 2,
    0,
    0,
  ]);
  for (const tx of [-0.4, 0.4])
    kit.mat(CURTAIN, CYL, [dx + tx, dy + 0.78, dz + 0.45], [0.34, 0.2, 0.34]);
  kit.cyl(
    "matte",
    "#d8d0c0",
    [dx - 0.1, dy + 0.62, dz + 0.1],
    0.36,
    0.14,
    [0.2, 0, 0],
  );
  kit.cyl("metal", BRASS, [dx + 0.8, dy + 1.15, dz + 0.3], 0.46, 0.012);
  kit.cyl("metal", "#2a2a2e", [dx + 0.8, dy + 0.58, dz + 0.3], 0.02, 1.15);
  kit.cyl(
    "metal",
    BRASS,
    [dx - 0.85, dy + 1.0, dz + 0.5],
    0.4,
    0.012,
    [0.1, 0, 0],
  );
  kit.cyl("metal", "#2a2a2e", [dx - 0.85, dy + 0.5, dz + 0.5], 0.02, 1.0);

  // ---- the bar down the east wall: wood front, marble top, brass rail ----
  const bw = BAR.x1 - BAR.x0;
  const bz0 = BAR.z0;
  const bz1 = BAR.z1;
  const bcz = (bz0 + bz1) / 2;
  kit.mat(WOOD, BOX, [(BAR.x0 + BAR.x1) / 2, 0.52, bcz], [bw, 1.04, bz1 - bz0]);
  for (let z = bz0 + 0.5; z < bz1 - 0.3; z += 0.9)
    kit.box("matte", "#3a2210", [BAR.x0 - 0.006, 0.5, z], [0.014, 0.7, 0.74]);
  kit.mat(
    MARBLE,
    BOX,
    [(BAR.x0 + BAR.x1) / 2 - 0.1, 1.065, bcz],
    [bw + 0.24, 0.05, bz1 - bz0 + 0.1],
  );
  kit.cyl("metal", BRASS, [BAR.x0 - 0.24, 0.2, bcz], 0.05, bz1 - bz0 - 0.2, [
    Math.PI / 2,
    0,
    0,
  ]);
  // bar-back: a shelf unit on the east wall with a mirror
  kit.mat(WOOD, BOX, [x1 - 0.15, 0.5, bcz], [0.3, 1.0, bz1 - bz0 - 0.4]);
  kit.box(
    "matte",
    "#1a1210",
    onWall("E", bcz, 2.0, 0.03),
    sized("E", bz1 - bz0 - 0.4, 2.0, 0.04),
  );
  for (const y of [1.3, 1.85, 2.4])
    kit.mat(
      GLASS,
      BOX,
      [x1 - 0.17, y - 0.02, bcz],
      [0.26, 0.025, bz1 - bz0 - 0.6],
    );
  // on the bar: candles, glasses
  for (const z of [-2.6, -0.6, 1.4, 2.8]) {
    candle(kit, [BAR.x0 + 0.3, 1.09, z]);
    napkin(kit, [BAR.x0 + 0.1, 1.09, z + 0.3], z);
  }
  tumbler(kit, [BAR.x0 + 0.22, 1.09, -1.4], "#8a4a1a");
  coupe(kit, [BAR.x0 + 0.3, 1.09, 0.4], "#e8d890");
  tumbler(kit, [BAR.x0 + 0.2, 1.09, 2.2]);

  // ---- tables: a candle and a glass or two (tables, chairs are models) ----
  TABLES.forEach(([x, z], i) => {
    candle(kit, [x, 0.77, z]);
    if (i % 2 === 0) tumbler(kit, [x + 0.15, 0.77, z + 0.1], "#8a4a1a");
    else coupe(kit, [x - 0.15, 0.77, z - 0.08], "#e8d890");
    napkin(kit, [x - 0.1, 0.77, z + 0.22], i);
  });

  // ---- walls: framed photos, the board, the cover sign, sconces, exit ----
  const photo = ["#8a8a8a", "#3a3a3a"] as const;
  framedPicture(kit, frame, "N", -7, 1.9, 0.7, 0.5, "jz-p1", photo, "#101010");
  framedPicture(
    kit,
    frame,
    "N",
    7,
    1.8,
    0.5,
    0.7,
    "jz-p2",
    photo,
    "#161616",
    true,
  );
  framedPicture(
    kit,
    frame,
    "W",
    -3.2,
    1.9,
    0.7,
    0.5,
    "jz-p3",
    photo,
    "#181818",
  );
  framedPicture(
    kit,
    frame,
    "W",
    -1.6,
    1.8,
    0.45,
    0.6,
    "jz-p4",
    photo,
    "#0e0e0e",
    true,
  );
  framedPicture(
    kit,
    frame,
    "W",
    0.2,
    1.95,
    0.7,
    0.5,
    "jz-p5",
    photo,
    "#121212",
  );
  framedPicture(
    kit,
    frame,
    "W",
    2.0,
    1.85,
    0.45,
    0.6,
    "jz-p6",
    photo,
    "#1a1a1a",
    true,
  );
  const sets = setsBoard(activeTier());
  kit.mat(
    boardSign(`jz-sets-${activeTier()}`, sets.title, sets.lines, {
      w: 320,
      h: 400,
    }),
    FACE,
    onWall("W", 4.2, 1.7, 0.03),
    [0.8, 1.0, 1],
    [0, WALL_YAW.W, 0],
  );
  for (const [da, dyy, w, h] of [
    [0, 0.52, 0.9, 0.05],
    [0, -0.52, 0.9, 0.05],
    [-0.42, 0, 0.05, 1.05],
    [0.42, 0, 0.05, 1.05],
  ] as const)
    kit.box(
      "matte",
      "#1a1210",
      onWall("W", 4.2 + da, 1.7 + dyy, 0.035),
      sized("W", w, h, 0.04),
    );
  for (const a of [-3, 3]) sconce(kit, onWall("N", a, 2.1, 0), 0);
  for (const a of [-4, 5]) sconce(kit, onWall("W", a, 2.1, 0), WALL_YAW.W);
  exitSign(kit, onWall("W", 5.4, 2.6, 0.04), WALL_YAW.W);
}
