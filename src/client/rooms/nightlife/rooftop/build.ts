// The Skylark as a Lower Manhattan rooftop bar, built into one Kit: a painted
// parapet under glass rails with a steel cap, a pergola over the bar at 2.6 m
// with patio heaters beside it, a reclaimed-wood bar under a white marble top
// with a back cabinet, a chalkboard menu and no-smoking placards, candles and
// glasses, a distant water tower. The sky, light and skyline are RoofSky.
// Models (stools, tables, planters) and the fire pit are in ../RooftopBar.tsx.
// Note the chalk "tonight" menu names drinks and prices and is not tier-aware
// (unlike the bottle labels), so every age reads it.

import {
  BAR,
  HIGH_TABLES,
  KIOSK,
} from "../../../../game/venues/nightlife/rooftop.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  CONE,
  CYL,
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
  boardSign,
  candle,
  coupe,
  napkin,
  tumbler,
} from "../../real/bar.ts";
import { hdr } from "../../shared/materials.ts";

/**
 * Deck bounds in meters: glass rails at x = ±RAIL_X and z = RAIL_Z (north),
 * the lobby door wall at z = LOBBY_Z (south), and the street far below at
 * y = STREET_Y. Exported for ../RooftopBar.tsx's floor, skyline and sky.
 */
export const RAIL_X = 8.2;
export const RAIL_Z = -6;
export const LOBBY_Z = 7.1;
export const STREET_Y = -30;
/** Deck depth (z extent) and its center z, meters. */
const SIDE = LOBBY_Z - RAIL_Z;
const MID_Z = (LOBBY_Z + RAIL_Z) / 2;

// Materials: painted stucco parapet, reclaimed wood bar, darker back cabinet,
// white marble, pergola timber, and the water tower's staves.
const STUCCO = surface("white_plaster_02", {
  scale: 0.6,
  color: "#e8e2d8",
  roughness: 0.95,
});
const WOOD = surface("wood_veneer", {
  scale: 1.2,
  color: "#7a5a3c",
  roughness: 0.6,
});
const CABINET = surface("wood_veneer", {
  scale: 1.2,
  color: "#4a3a2c",
  roughness: 0.6,
});
const MARBLE = surface("marble_01", {
  scale: 0.8,
  color: "#e8e4e0",
  roughness: 0.25,
});
const TIMBER = surface("wood_plank_wall", {
  scale: 0.8,
  color: "#6a5a48",
  roughness: 0.8,
});
const TANK = surface("wood_plank_wall", {
  scale: 0.5,
  color: "#7a5a3a",
  roughness: 0.9,
});

/** Where the chalk menu's A-frame stands along the bar. */
const MENU_X = -6;

/** The bar counter body's height in meters (the marble top sits just above it). */
export const COUNTER_Y = 1.04;

/**
 * Adds the roof's parapet and glass rails (south rail only from the kiosk
 * east), the pergola over the bar, patio heaters, the bar and back cabinet,
 * high tables, the chalk menu, placards and the distant water tower to `kit`.
 */
export function buildRoof(kit: Kit) {
  kit.mat(wearMaterial(), UP, [-1, 0.006, -3.2], [7, 1, 1.6]);
  kit.mat(wearMaterial(), UP, [0, 0.006, 5.5], [8, 1, 2.4]);

  // ---- parapet, glass above it, a steel cap; south rail from the kiosk east ----
  const runs: readonly [number, number, number, number][] = [
    [0, RAIL_Z, 2 * RAIL_X, 0.3],
    [-RAIL_X, MID_Z, 0.3, SIDE],
    [RAIL_X, MID_Z, 0.3, SIDE],
    [(KIOSK.x1 + RAIL_X) / 2, LOBBY_Z, RAIL_X - KIOSK.x1, 0.3],
  ];
  for (const [x, z, w, d] of runs) {
    kit.mat(STUCCO, BOX, [x, 0.27, z], [w, 0.54, d]);
    kit.box("matte", "#cfc8bc", [x, 0.57, z], [w + 0.04, 0.05, d + 0.04]);
    kit.mat(
      GLASS,
      BOX,
      [x, 0.85, z],
      [w > d ? w : 0.03, 0.55, w > d ? 0.03 : d],
    );
    kit.box(
      "metal",
      "#8c9096",
      [x, 1.14, z],
      [w > d ? w : 0.05, 0.04, w > d ? 0.05 : d],
    );
  }
  for (let x = -RAIL_X + 1; x < RAIL_X; x += 2)
    kit.box("metal", "#8c9096", [x, 0.85, RAIL_Z + 0.02], [0.04, 0.55, 0.04]);

  // ---- pergola over the bar at 2.6 m, patio heaters by the lounge and tables ----
  const [px0, px1] = [-5.1, 1.9] as const;
  const [pz0, pz1] = [-5.5, -3.4] as const;
  const px = [px0, px1];
  const pz = [pz0, pz1];
  for (const x of px)
    for (const z of pz) kit.mat(TIMBER, CYL, [x, 1.3, z], [0.14, 2.6, 0.14]);
  for (const z of pz)
    kit.mat(
      TIMBER,
      BOX,
      [(px0 + px1) / 2, 2.62, z],
      [px1 - px0 + 0.4, 0.16, 0.14],
    );
  for (let x = px0 - 0.1; x <= px1 + 0.1; x += 0.35)
    kit.mat(
      TIMBER,
      BOX,
      [x, 2.72, (pz0 + pz1) / 2],
      [0.07, 0.08, pz1 - pz0 + 0.5],
    );
  for (const [x, z] of [
    [-4.6, 0.2],
    [3.4, 2.0],
  ] as const) {
    kit.cyl("metal", "#2a2c30", [x, 1.1, z], 0.05, 2.2);
    kit.cyl("metal", "#2a2c30", [x, 0.02, z], 0.4, 0.04);
    kit.piece("metal", CONE, "#8c9096", [x, 2.3, z], [0.7, 0.25, 0.7]);
    kit.sphere("glow", hdr("#ff8a3a", 1.6), [x, 2.2, z], [0.12, 0.12, 0.12]);
  }

  // ---- the bar: reclaimed wood, a marble top, a back cabinet, candles ----
  const bw = BAR.x1 - BAR.x0;
  const bx = (BAR.x0 + BAR.x1) / 2;
  const bz = (BAR.front + BAR.back) / 2;
  kit.mat(WOOD, BOX, [bx, 0.52, bz], [bw, COUNTER_Y, BAR.front - BAR.back]);
  for (let x = BAR.x0 + 0.4; x < BAR.x1 - 0.2; x += 0.8)
    kit.box("matte", "#3a2a1c", [x, 0.5, BAR.front + 0.006], [0.7, 0.7, 0.014]);
  kit.mat(
    MARBLE,
    BOX,
    [bx, 1.07, bz + 0.05],
    [bw + 0.1, 0.06, BAR.front - BAR.back + 0.1],
  );
  kit.cyl("metal", BRASS, [bx, 0.2, BAR.front + 0.22], 0.05, bw - 0.2, [
    0,
    0,
    Math.PI / 2,
  ]);
  kit.mat(CABINET, BOX, [bx, 0.5, -5.75], [bw, 1, 0.35]);
  kit.mat(CABINET, BOX, [bx, 1.1, -5.86], [bw - 0.4, 0.2, 0.14]);
  for (const x of [-3.9, -2.4, -0.9, 0.6]) {
    candle(kit, [x, 1.1, -4.6], "#d8c8a8");
    napkin(kit, [x + 0.4, 1.1, -4.4], x);
  }
  coupe(kit, [-4.2, 1.1, -4.5], "#e8d890");
  tumbler(kit, [-3.1, 1.1, -4.5], "#c89a3a");
  coupe(kit, [-1.6, 1.1, -4.5], "#e07a6a");
  tumbler(kit, [-0.4, 1.1, -4.5]);
  kit.cyl("matte", "#e8e0d0", [1.0, 1.12, -4.6], 0.2, 0.06);
  for (const dz of [-0.04, 0.04])
    kit.sphere("gloss", "#6aa832", [1.0, 1.17, -4.6 + dz], [0.06, 0.05, 0.06]);

  // high tables: marble tops on dark pedestals, a candle each
  for (const [x, z] of HIGH_TABLES) {
    kit.mat(MARBLE, CYL, [x, 1.08, z], [0.76, 0.04, 0.76]);
    kit.cyl("metal", "#2a2c30", [x, 0.54, z], 0.08, 1.08);
    kit.cyl("metal", "#2a2c30", [x, 0.02, z], 0.42, 0.04);
    candle(kit, [x, 1.1, z], "#d8c8a8");
  }

  // ---- the chalk menu on an A-frame (west of the bar, clear of the Meshy
  // feather bar that stands east of it), and the placards on the north rail ----
  kit.mat(
    boardSign(
      "sk-menu",
      "tonight",
      [
        "Skyline Spritz ... 15",
        "Rooftop Old Fashioned 17",
        "Frozen Rosé ...... 14",
        "Mezcal Mule ...... 16",
        "Draft beer ........ 8",
      ],
      { w: 320, h: 400 },
    ),
    FACE,
    [MENU_X, 0.95, -4.55],
    [0.8, 1.0, 1],
  );
  for (const dx of [-0.42, 0.42])
    kit.box(
      "matte",
      "#3a2a1c",
      [MENU_X + dx, 0.95, -4.55],
      [0.05, 1.2, 0.05],
      [0, 0, dx * 0.12],
    );
  kit.box("matte", "#3a2a1c", [MENU_X, 1.5, -4.55], [0.9, 0.05, 0.05]);
  for (const [x, text] of [
    [6.4, "NO SMOKING"],
    [-6.8, "PLEASE KEEP IT DOWN"],
  ] as const)
    kit.mat(
      sign(`sk-plac-${text}`, 128, 40, (ctx, w, h) => {
        ctx.fillStyle = "#1c1a1e";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#e8e4d8";
        ctx.textAlign = "center";
        ctx.font = `800 ${h * 0.42}px ${PRINT}`;
        ctx.fillText(text, w / 2, h * 0.66);
      }),
      FACE,
      [x, 0.9, RAIL_Z + 0.04],
      [0.6, 0.19, 1],
    );

  // ---- a wooden water tower on a neighbouring roof, far across the avenue ----
  const [wx, wy, wz] = [26, STREET_Y + 26, -36];
  for (const [dx, dz] of [
    [-1.6, -1.6],
    [1.6, -1.6],
    [-1.6, 1.6],
    [1.6, 1.6],
  ] as const)
    kit.box("metal", "#2a2c30", [wx + dx, wy + 2.5, wz + dz], [0.2, 5, 0.2]);
  kit.mat(TANK, CYL, [wx, wy + 6.5, wz], [4, 4, 4]);
  for (const dy of [5.6, 6.5, 7.4])
    kit.cyl("metal", "#2a2c30", [wx, wy + dy, wz], 4.1, 0.1);
  kit.piece("matte", CONE, "#4a3a2c", [wx, wy + 9.1, wz], [4.4, 1.6, 4.4]);
  kit.cyl("metal", "#2a2c30", [wx, wy + 0.1, wz], 4.6, 0.2);
}
