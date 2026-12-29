// Player 2, styled like a Brooklyn arcade bar, built into one Kit: dark painted brick
// over a black wainscot, a dark ceiling with ducts and warm bar bulbs, a
// dark-wood bar with tap towers and a chalkboard tap list (beer at 18+, soda
// at 13+, game/venues/nightlife/arcadeBar.ts), a token machine,
// a high-score screen, game flyers and scuffed checkered floor wear. The
// cabinets, pinball and air hockey stay in ../ArcadeBar.tsx. The south side
// stays open for the camera. Merged by ../ArcadeBar.tsx into one group.
// Note the chalkboard "on tap" list is not tier-aware (unlike the bottle
// labels), so it shows beer names to every age.

import { BAR, tapBoard } from "../../../../game/venues/nightlife/arcadeBar.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  DOWN,
  FACE,
  GLASS,
  Kit,
  PRINT,
  UP,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import {
  BRASS,
  bareBulb,
  boardSign,
  candle,
  exitSign,
  ledStrip,
  lightPool,
  tumbler,
  WALL_YAW,
  wallFrame,
} from "../../real/bar.ts";
import { poster } from "../../shared/details.ts";
import { hdr } from "../../shared/materials.ts";
import { activeTier } from "../../../../game/core/age.ts";

/** Ceiling height in meters. */
export const HEIGHT = 3.4;
/**
 * Inner faces in meters: side walls at x = ±X, back wall at z = BACK, open
 * front at z = FRONT.
 */
const X = 6.1;
const BACK = -5.9;
const FRONT = 6;
const frame = wallFrame(X, BACK);
// wall placement helpers: "N" back wall, "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Room depth (z extent) and its center z, meters. */
const SIDE = FRONT - BACK;
const ZC = (FRONT + BACK) / 2;

const BRICK = surface("brick_wall_13", {
  scale: 0.5,
  color: "#4a3c4c",
  roughness: 0.9,
});
const WOOD = surface("wood_veneer", {
  scale: 1.2,
  color: "#3a2418",
  roughness: 0.5,
});
const TOP = surface("marble_01", {
  scale: 0.8,
  color: "#2a2a2e",
  roughness: 0.3,
});
/** Tap handle colors (sRGB hex); only the first two are used per tower. */
const TAP_COLORS = [
  "#c8a028",
  "#2a6a48",
  "#a8302a",
  "#2a4a8a",
  "#c86a28",
  "#5a3a78",
];

/** The bar-back's shelf heights, shared with the bottles in ArcadeBar.tsx. */
export const SHELVES = [1.55, 2.1] as const;

/** Adds Player 2's shell, bar dressing and wall clutter to `kit`. */
export function buildArcade(kit: Kit) {
  kit.piece("matte", DOWN, "#09080d", [0, HEIGHT, ZC], [2 * X, 1, SIDE]);
  // ducts and a sprinkler line, flat against the ceiling so the camera above sees in
  kit.piece(
    "metal",
    DOWN,
    "#3a3a42",
    [0, HEIGHT - 0.01, -1.2],
    [2 * X, 1, 0.5],
  );
  kit.piece(
    "metal",
    DOWN,
    "#6a1a14",
    [0, HEIGHT - 0.01, 2.6],
    [2 * X, 1, 0.08],
  );

  for (const wall of ["N", "W", "E"] as const) {
    const L = wall === "N" ? 2 * X : SIDE;
    const a = wall === "N" ? 0 : ZC;
    kit.mat(
      BRICK,
      BOX,
      onWall(wall, a, HEIGHT / 2, -0.1),
      sized(wall, L, HEIGHT, 0.2),
    );
    kit.box(
      "matte",
      "#0c0a10",
      onWall(wall, a, 0.6, 0.03),
      sized(wall, L, 1.2, 0.06),
    );
    kit.box(
      "matte",
      "#17141c",
      onWall(wall, a, 1.23, 0.05),
      sized(wall, L, 0.06, 0.09),
    );
  }
  // scuffs: before the cabinets, down the pinball row, along the bar
  kit.mat(wearMaterial(), UP, [0, 0.006, -3.6], [11, 1, 1.8]);
  kit.mat(wearMaterial(), UP, [-4.4, 0.006, 0.5], [2, 1, 6]);
  kit.mat(wearMaterial(), UP, [4.6, 0.006, 1], [1.6, 1, 6.4]);
  lightPool(kit, [4.7, 1], 5, "#ff9a4a", 0.14);

  // ---- bar (east side, x from BAR.front to BAR.back): dark wood front, steel kick, marble top, tap towers ----
  const bl = BAR.z1 - BAR.z0;
  const bcz = (BAR.z0 + BAR.z1) / 2;
  const bcx = (BAR.front + BAR.back) / 2;
  kit.mat(WOOD, BOX, [bcx, 0.52, bcz], [BAR.back - BAR.front, 1.04, bl]);
  for (let z = BAR.z0 + 0.5; z < BAR.z1 - 0.3; z += 0.9)
    kit.box(
      "matte",
      "#241408",
      [BAR.front - 0.006, 0.5, z],
      [0.014, 0.7, 0.74],
    );
  kit.box("metal", "#8c8f94", [BAR.front - 0.02, 0.06, bcz], [0.03, 0.12, bl]);
  kit.mat(
    TOP,
    BOX,
    [bcx - 0.06, 1.065, bcz],
    [BAR.back - BAR.front + 0.12, 0.05, bl + 0.1],
  );
  kit.cyl("metal", BRASS, [BAR.front - 0.18, 0.2, bcz], 0.05, bl - 0.2, [
    Math.PI / 2,
    0,
    0,
  ]);
  // tap towers with colored handles, a drip tray, a till screen, glasses
  for (const z of [0.2, 1.0, 1.8]) {
    kit.cyl("metal", "#d0d2d6", [5.5, 1.28, z], 0.06, 0.42);
    kit.box("metal", "#d0d2d6", [5.44, 1.46, z], [0.14, 0.04, 0.04]);
    TAP_COLORS.slice(0, 2).forEach((c, i) =>
      kit.cyl("gloss", c, [5.44, 1.58, z + (i ? 0.05 : -0.05)], 0.035, 0.22),
    );
  }
  kit.box("metal", "#8c8f94", [5.4, 1.1, 1.0], [0.3, 0.015, 2.0]);
  kit.box("matte", "#0b0b0f", [5.78, 1.2, 3.2], [0.1, 0.2, 0.26], [0, 0, 0.1]);
  kit.box(
    "glow",
    hdr("#7dffb0", 0.7),
    [5.73, 1.2, 3.2],
    [0.004, 0.16, 0.22],
    [0, 0, 0.1],
  );
  for (const [z, c] of [
    [-1.2, "#c8902a"],
    [-0.4, undefined],
    [2.7, "#c8902a"],
    [3.4, undefined],
  ] as const)
    tumbler(kit, [5.45, 1.09, z], c);
  candle(kit, [5.5, 1.09, 2.4]);
  // bar-back: dark shelf unit with glass shelves lit from below
  kit.box("matte", "#1a120c", [X - 0.15, 0.5, bcz], [0.3, 1.0, bl - 0.4]);
  for (const y of SHELVES) {
    kit.mat(GLASS, BOX, [X - 0.17, y - 0.02, bcz], [0.24, 0.025, bl - 0.6]);
    ledStrip(
      kit,
      [X - 0.26, y - 0.045, bcz],
      [0.012, 0.012, bl - 0.7],
      hdr("#ff9a3a", 1.1),
    );
  }
  kit.box(
    "matte",
    "#120c08",
    onWall("E", bcz, 2.0, 0.03),
    sized("E", bl - 0.4, 1.9, 0.04),
  );
  // warm bar bulbs
  for (const z of [-0.6, 0.8, 2.2, 3.4]) bareBulb(kit, [4.6, HEIGHT, z], 1.0);

  // ---- the token machine and the beer list, east wall ----
  kit.box("matte", "#26262e", [X - 0.3, 0.8, -3.6], [0.55, 1.6, 0.6]);
  kit.box(
    "glow",
    hdr("#ffd060", 1.1),
    [X - 0.58, 1.35, -3.6],
    [0.01, 0.3, 0.4],
  );
  kit.box("metal", "#8c8f94", [X - 0.58, 0.95, -3.6], [0.015, 0.12, 0.16]);
  kit.mat(
    sign(
      "ab-tokens",
      128,
      40,
      (ctx, w, h) => {
        ctx.fillStyle = "#26262e";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#ffd060";
        ctx.textAlign = "center";
        ctx.font = `800 ${h * 0.5}px ${PRINT}`;
        ctx.fillText("TOKENS 4/$1", w / 2, h * 0.68);
      },
      0.6,
    ),
    FACE,
    [X - 0.59, 1.52, -3.6],
    [0.5, 0.15, 1],
    [0, -Math.PI / 2, 0],
  );
  const taps = tapBoard(activeTier());
  kit.mat(
    boardSign(`ab-taps-${activeTier()}`, taps.title, taps.lines, {
      w: 320,
      h: 400,
    }),
    FACE,
    onWall("E", 5.1, 1.75, 0.03),
    [0.8, 1.0, 1],
    [0, WALL_YAW.E, 0],
  );
  for (const [da, dy, w, h] of [
    [0, 0.52, 0.9, 0.05],
    [0, -0.52, 0.9, 0.05],
    [-0.42, 0, 0.05, 1.05],
    [0.42, 0, 0.05, 1.05],
  ] as const)
    kit.box(
      "matte",
      "#17141c",
      onWall("E", 5.1 + da, 1.75 + dy, 0.035),
      sized("E", w, h, 0.04),
    );

  // ---- high-score screen and flyers, west wall ----
  kit.mat(
    sign(
      "ab-scores",
      128,
      96,
      (ctx, w, h) => {
        ctx.fillStyle = "#05040a";
        ctx.fillRect(0, 0, w, h);
        ctx.textAlign = "left";
        ctx.fillStyle = "#ffd84f";
        ctx.font = `700 ${h * 0.14}px ${PRINT}`;
        ctx.fillText("HIGH SCORES", w * 0.12, h * 0.17);
        [
          "AAA 48210",
          "MJO 41990",
          "KIK 37450",
          "ZEE 30120",
          "TOM 25800",
        ].forEach((l, i) => {
          ctx.fillStyle = i === 0 ? "#7dff6b" : "#4fe3ff";
          ctx.fillText(l, w * 0.12, h * 0.34 + i * h * 0.14);
        });
      },
      1.0,
    ),
    FACE,
    onWall("W", -4.0, 2.3, 0.04),
    [1.0, 0.75, 1],
    [0, WALL_YAW.W, 0],
  );
  kit.box(
    "matte",
    "#17141c",
    onWall("W", -4.0, 2.3, 0.025),
    sized("W", 1.08, 0.83, 0.03),
  );
  [-1.6, -0.2, 1.2, 2.6].forEach((z, i) =>
    poster(
      kit.batch,
      { x: -X + 0.04, y: 2.55, z, ry: WALL_YAW.W },
      [5, 2, 7, 0][i] ?? 0,
      0.55,
      0.75,
    ),
  );
  exitSign(kit, onWall("W", 5.2, 2.7, 0.04), WALL_YAW.W);
}
