// The Velvet Room's furniture and wall dressing that is plain geometry: the
// oxblood banquette on the west wall with its two cocktail tables, the high-top
// at the bar's east end, the handwritten specials board, the chandelier's
// chain and the small things that make a bar look used. Added to the room's
// Kit. The models (chairs, chandelier, mirror, plants) are in ../VelvetRoom.tsx.
// Note the "tonight" specials board names cocktails and prices and is not
// tier-aware (unlike the bottle labels), so every age reads it.

import { FACE, Kit } from "../../shops/food/real/kit.ts";
import {
  BRASS,
  banquette,
  boardSign,
  candle,
  coupe,
  tumbler,
} from "../../real/bar.ts";
import { HEIGHT, ROOM } from "./layout.ts";
import { onWall } from "./shell.ts";

/** The banquette runs along the west wall from z0 to z1 (meters, z south). */
export const BANQUETTE = { z0: 0.6, z1: 3.8 } as const;
/** The cocktail tables in front of it: x, z in meters. */
export const TABLES: readonly (readonly [number, number])[] = [
  [-5.12, 1.5],
  [-5.12, 2.95],
];
/** Cocktail tables at the dance floor's east edge, each with two chairs: x, z in meters. */
export const FLOOR_TABLES: readonly (readonly [number, number])[] = [
  [-0.2, 0.3],
  [-0.2, 2.7],
];
/** Their chairs (x, z, yaw), turned toward the table; yaw faces (sin, cos). */
export const FLOOR_CHAIRS: readonly (readonly [number, number, number])[] =
  FLOOR_TABLES.flatMap(([x, z]) => [
    [x + 0.55, z, -Math.PI / 2] as const,
    [x, z + 0.55, Math.PI] as const,
  ]);

/** The high-top beside the bar's east end (x, z), and its two stools (x, z,
 * yaw), turned to face it. */
export const HIGH_TOP = [3.6, -4.9] as const;
export const HIGH_STOOLS: readonly (readonly [number, number, number])[] = [
  [3.15, -4.45, Math.atan2(0.45, -0.45)],
  [4.05, -4.45, Math.atan2(-0.45, -0.45)],
];
/** Where the chandelier hangs (x, z, meters). */
export const CHANDELIER = [2.2, -1.0] as const;

/** Adds the banquette, tables, high-top, board and small clutter to `kit`. */
export function buildFurniture(kit: Kit) {
  banquette(kit, "W", ROOM, BANQUETTE.z0, BANQUETTE.z1, "#33090f");

  // two cocktail tables: a dark top on a brass stem, a candle and a glass each
  for (const [x, z] of TABLES) {
    kit.cyl("gloss", "#2a190f", [x, 0.74, z], 0.56, 0.035);
    kit.cyl("metal", BRASS, [x, 0.37, z], 0.05, 0.72);
    kit.cyl("metal", BRASS, [x, 0.015, z], 0.34, 0.03);
    candle(kit, [x, 0.755, z]);
    tumbler(kit, [x + 0.12, 0.755, z + 0.08], "#9a5a1c");
    coupe(kit, [x - 0.12, 0.755, z - 0.08], "#e8d38a");
  }

  // the dance floor's edge tables: candle, a glass, a napkin
  for (const [x, z] of FLOOR_TABLES) {
    kit.cyl("gloss", "#2a190f", [x, 0.74, z], 0.56, 0.035);
    kit.cyl("metal", BRASS, [x, 0.37, z], 0.05, 0.72);
    kit.cyl("metal", BRASS, [x, 0.015, z], 0.34, 0.03);
    candle(kit, [x, 0.755, z]);
    coupe(kit, [x + 0.1, 0.755, z + 0.1], "#e8d38a");
    tumbler(kit, [x - 0.12, 0.755, z - 0.06], "#9a5a1c");
  }

  // the high-top: a round marble top on a black pedestal
  const [hx, hz] = HIGH_TOP;
  kit.cyl("gloss", "#2b2624", [hx, 1.05, hz], 0.66, 0.04);
  kit.cyl("metal", "#1d1a17", [hx, 0.52, hz], 0.07, 1.02);
  kit.cyl("metal", "#1d1a17", [hx, 0.02, hz], 0.42, 0.04);
  candle(kit, [hx, 1.07, hz]);
  tumbler(kit, [hx + 0.15, 1.07, hz + 0.1]);
  tumbler(kit, [hx - 0.15, 1.07, hz + 0.05], "#7a2a1a");

  // the specials board, hung east of the bar: walnut frame, chalk lettering
  const board = boardSign(
    "vel-board",
    "tonight",
    [
      "Velvet Hour .... 14",
      "Cherry Smoke ... 16",
      "Pink Negroni ... 15",
      "Orchard Sour ... 14",
      "Midnight Mule .. 13",
      "House red/white 11",
    ],
    { w: 320, h: 400 },
  );
  const bx = 3.7;
  const by = 1.65;
  kit.mat(board, FACE, onWall("N", bx, by, 0.03), [0.78, 0.98, 1]);
  const frame = (da: number, dy: number, w: number, h: number) =>
    kit.box("matte", "#2c1b12", onWall("N", bx + da, by + dy, 0.035), [
      w,
      h,
      0.04,
    ]);
  frame(0, 0.5, 0.88, 0.05);
  frame(0, -0.5, 0.88, 0.05);
  frame(-0.415, 0, 0.05, 1.0);
  frame(0.415, 0, 0.05, 1.0);

  // the chandelier's chain and a plaster rose in the ceiling
  kit.cyl(
    "metal",
    BRASS,
    [CHANDELIER[0], HEIGHT - 0.35, CHANDELIER[1]],
    0.02,
    0.7,
  );
  kit.cyl(
    "matte",
    "#3a241c",
    [CHANDELIER[0], HEIGHT - 0.02, CHANDELIER[1]],
    0.5,
    0.04,
  );
}
