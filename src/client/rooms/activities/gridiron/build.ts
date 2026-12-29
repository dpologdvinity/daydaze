// The Gridiron's fit-out beyond the field and posts: trim for the three
// banks of stands (a padded barrier with section numbers, a back wall with a
// frieze and hanging banners), a press box on posts behind the west bank,
// four 25 m floodlight towers (a warm white), a running track on the sidelines,
// the goalpost's yellow pad, a canopy over the team bench, and the
// scoreboard's two posts. Built once in `useMemo`; the field, posts, fans and
// scoreboard are Gridiron.tsx's.

import * as THREE from "three";
import { BENCH_X, GOAL } from "../../../../game/minigames/gridiron.ts";
import {
  CYL,
  DOWN,
  FACE,
  Kit,
  PRINT,
  UP,
  sign,
} from "../../shops/food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";
import type { Bank } from "../../shared/Stands.tsx";
import { place, standsTrim, tower } from "../../real/stands.ts";

/**
 * The three banks, each a stand with `at` (x, z) its front-edge center, `yaw`
 * (so the rows climb away from the field) and its `length` and `rows`: west and
 * east sidelines (x = -/+13), and behind the north end zone (the goal at z = -9;
 * -z is north). Shared with Gridiron.tsx, which seats the fans.
 */
export const BANKS: readonly Bank[] = [
  { at: [-13, -14], yaw: Math.PI / 2, length: 34, rows: 8 },
  { at: [13, -14], yaw: -Math.PI / 2, length: 34, rows: 8 },
  { at: [0, GOAL[1] - 8], yaw: 0, length: 26, rows: 9 },
];

/** Scoreboard face z: clear of the north bank's front barrier (GOAL[1] - 8). */
export const SCOREBOARD_Z = GOAL[1] - 7;
/** Scoreboard support post x offsets and z (0.2 m behind the board face). */
export const SCOREBOARD_POST_XS = [-2.6, 2.6] as const;
export const SCOREBOARD_POST_Z = SCOREBOARD_Z - 0.2;
export const SCOREBOARD_POST_RADIUS = 0.15;

/** The floodlight lenses' HDR color (a warm white pushed past 1 so bloom picks it up). */
const FLOOD = hdr("#fff1de", 2.6);
/** The bench canopy's underside, one shared material for the module. */
const CANOPY = new THREE.MeshStandardMaterial({
  color: "#7a1040",
  roughness: 0.7,
});
/** The running track's red-brown. */
const TRACK = "#a23a2a";

/** The press box's sign: white "PRESS BOX" on near-black. */
function pressSign() {
  return sign("gridiron-press", 256, 64, (ctx, w, h) => {
    ctx.fillStyle = "#1a1a22";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f6f3ea";
    ctx.textAlign = "center";
    ctx.font = `bold 34px ${PRINT}`;
    ctx.fillText("PRESS BOX", w / 2, 44);
  });
}

/** Everything the ground adds, as one merged group in room coordinates (meters; +x east, +z south). */
export function buildGridiron(): THREE.Group {
  const kit = new Kit();

  BANKS.forEach((bank, i) =>
    standsTrim(
      kit,
      bank,
      {
        panel: "#7a1040",
        trim: "#ffd84f",
        first: i * 8,
        canopyRows: i === 2 ? 3 : 0,
      },
      `gridiron-sections-${i}`,
    ),
  );

  // (`place` converts a bank-local "along, back" to room x and z; 7.2 m back is
  // the bank's back wall, so the box sits 2.6 m beyond it)
  // the press box behind the west bank: a glass band on four posts
  const west = BANKS[0];
  if (west) {
    const [px, pz] = place(west, 0, 7.2 + 2.6);
    const yaw = west.yaw;
    const rot: readonly [number, number, number] = [0, yaw, 0];
    for (const [du, dv] of [
      [-7, -1.9],
      [7, -1.9],
      [-7, 1.9],
      [7, 1.9],
    ] as const) {
      const [qx, qz] = place(west, du, 7.2 + 2.6 + dv);
      kit.piece("metal", CYL, "#8a9098", [qx, 3.5, qz], [0.3, 7, 0.3]);
    }
    kit.box("matte", "#e8e8ee", [px, 7.55, pz], [15, 0.3, 4.4], rot);
    kit.box("matte", "#2a2d33", [px, 6.5, pz], [14.6, 2.0, 4.0], rot);
    const [gx, gz] = place(west, 0, 7.2 + 0.58);
    kit.box("glow", hdr("#7fd8ff", 0.9), [gx, 6.6, gz], [14, 1.2, 0.04], rot);
    for (let k = -6; k <= 6; k += 2) {
      const [mx, mz] = place(west, k, 7.2 + 0.56);
      kit.box("matte", "#2a2d33", [mx, 6.6, mz], [0.08, 1.3, 0.06], rot);
    }
    kit.mat(pressSign(), FACE, [gx, 7.2, gz], [2.4, 0.6, 1], rot);
  }

  // four floodlight towers aimed at the middle of the field
  for (const [tx, tz] of [
    [-22, -26],
    [22, -26],
    [-22, 8],
    [22, 8],
  ] as const)
    tower(kit, tx, tz, 25, 0, GOAL[1] + 4, FLOOD);

  // the running track on the sidelines, outside the walkable field
  for (const sx of [-1, 1])
    kit.piece("matte", UP, TRACK, [sx * 11.6, 0.01, -3], [2.4, 1, 26]);
  kit.piece("matte", UP, TRACK, [0, 0.01, 10.4], [24, 1, 2.2]);

  // the goalpost's yellow pad at its base
  kit.cyl("matte", "#ffd84f", [GOAL[0], 0.9, GOAL[1] - 2], 0.3, 1.8);

  // a canopy over the team bench, on four posts
  for (const [dx, dz] of [
    [-0.4, -2],
    [0.4, -2],
    [-0.4, 3],
    [0.4, 3],
  ] as const)
    kit.box(
      "matte",
      "#c9ccd0",
      [BENCH_X + 0.4 + dx, 1.25, 0.5 + dz],
      [0.06, 2.5, 0.06],
    );
  kit.mat(CANOPY, DOWN, [BENCH_X + 0.4, 2.5, 0.5], [1.1, 1, 5.2]);

  addScoreboardPosts(kit);
  return kit.build();
}

/** The scoreboard's two posts, in front of the north stands. */
export function addScoreboardPosts(kit: Kit): void {
  for (const sx of SCOREBOARD_POST_XS)
    kit.piece(
      "metal",
      CYL,
      "#6a6f78",
      [sx, 6, SCOREBOARD_POST_Z],
      [SCOREBOARD_POST_RADIUS * 2, 12, SCOREBOARD_POST_RADIUS * 2],
    );
}
