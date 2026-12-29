// Lagoon Links' course fit-out beyond the greens: a par sign on a stake at
// every tee, a ball-return bin at the far end of every hole, a decorative
// windmill between the first two greens (its blades turn in MiniGolf.tsx),
// a scorecard post by the hut, lamp poles with warm bulbs, the hut's
// "play free" board and a little boardwalk of planks along the front. The
// gnome and rubber ducks are models placed by ../MiniGolf.tsx, which also
// builds this once in `useMemo` and disposes it. Positions come from
// `src/game/venues/water/lagoonLinks.ts` (hole space has the tee at the origin
// and the cup toward -z, north) and the hole data in
// `src/game/minigames/minigolf.ts`.

import * as THREE from "three";
import {
  FLOOR_BOUNDS,
  HUT,
  SCORE_POST,
  WINDMILL,
  holeToRoom,
} from "../../../../game/venues/water/lagoonLinks.ts";
import { HOLES } from "../../../../game/minigames/minigolf.ts";
import {
  CONE,
  CYL,
  FACE,
  HAND,
  Kit,
  PRINT,
  UP,
  sign,
} from "../../shops/food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";

// Emissive warm yellow for the lamp bulbs.
const WARM = hdr("#ffd27a", 2.4);

/** The windmill's hub, where the blades are hung: x, y, z. */
export const HUB: readonly [number, number, number] = [
  (WINDMILL.x0 + WINDMILL.x1) / 2,
  2.6,
  (WINDMILL.z0 + WINDMILL.z1) / 2 + 0.62,
];

/** A hand-painted par sign for hole `i`. */
function parSign(i: number) {
  const hole = HOLES[i];
  return sign(`links-par-${i}`, 160, 128, (ctx, w, h) => {
    ctx.fillStyle = "#f6f0e0";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#1f8a8a";
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = "#1f8a8a";
    ctx.textAlign = "center";
    ctx.font = `bold 26px ${PRINT}`;
    ctx.fillText(`HOLE ${i + 1}`, w / 2, 40);
    ctx.fillStyle = "#c8302e";
    ctx.font = `bold 34px ${PRINT}`;
    ctx.fillText(`PAR ${hole?.par ?? 3}`, w / 2, 80);
    ctx.fillStyle = "#26262c";
    ctx.font = `20px ${HAND}`;
    ctx.fillText(hole?.name ?? "", w / 2, 110);
  });
}

/** The hut's board: hand-lettered, as on every shore course. It promises a
 * free game for a hole in one on the lighthouse hole; the rules (`settle`
 * in ./session.ts) do not grant one, so it is flavor text only. */
function freeBoard() {
  return sign("links-free", 256, 176, (ctx, w, h) => {
    ctx.fillStyle = "#f6f0e0";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#c8302e";
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = "#c8302e";
    ctx.textAlign = "center";
    ctx.font = `bold 34px ${HAND}`;
    ctx.fillText("Sink the lighthouse", w / 2, 62);
    ctx.fillText("hole in one", w / 2, 104);
    ctx.fillStyle = "#1f8a8a";
    ctx.font = `bold 36px ${HAND}`;
    ctx.fillText("BRAGGING RIGHTS!", w / 2, 150);
  });
}

/** The scorecard box's label. */
function cardLabel() {
  return sign("links-cards", 128, 64, (ctx, w, h) => {
    ctx.fillStyle = "#1f8a8a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = `bold 20px ${PRINT}`;
    ctx.fillText("SCORECARDS", w / 2, 28);
    ctx.font = `18px ${HAND}`;
    ctx.fillText("pencils inside", w / 2, 50);
  });
}

/** Everything the course adds, as one merged group the caller disposes. */
export function buildLinks(): THREE.Group {
  const kit = new Kit();

  // a par sign on a stake by every tee, and a ball-return bin past every cup
  HOLES.forEach((hole, i) => {
    const [sx, sz] = holeToRoom(i, [1.15, 0.9]);
    kit.box("matte", "#6a4a2a", [sx, 0.35, sz], [0.05, 0.7, 0.05]);
    kit.mat(parSign(i), FACE, [sx, 0.85, sz + 0.03], [0.5, 0.4, 1]);
    const far = Math.min(...hole.walls.map(([, z]) => z));
    const [bx, bz] = holeToRoom(i, [hole.cup[0], far - 0.3]);
    kit.box("matte", "#3a3a44", [bx, 0.18, bz], [0.4, 0.36, 0.3]);
    kit.box("matte", "#0a0a10", [bx, 0.14, bz + 0.151], [0.2, 0.18, 0.01]);
    kit.piece(
      "metal",
      CYL,
      "#9aa0a8",
      [bx, 0.14, bz + 0.45],
      [0.1, 0.5, 0.1],
      [Math.PI / 2, 0, 0],
    );
  });

  // the windmill: a white tower, a red cap, a door and a hub for the blades
  const wx = (WINDMILL.x0 + WINDMILL.x1) / 2;
  const wz = (WINDMILL.z0 + WINDMILL.z1) / 2;
  kit.piece("matte", CYL, "#f4efe4", [wx, 1.3, wz], [1.2, 2.6, 1.2]);
  kit.piece("matte", CONE, "#c8302e", [wx, 3.0, wz], [1.5, 0.9, 1.5]);
  kit.box("matte", "#6a4a2a", [wx, 0.45, wz + 0.58], [0.4, 0.9, 0.04]);
  kit.box("matte", "#1f6a8a", [wx, 1.6, wz + 0.56], [0.3, 0.4, 0.04]);
  kit.cyl("metal", "#2a2d33", [HUB[0], HUB[1], HUB[2] - 0.05], 0.14, 0.12, [
    Math.PI / 2,
    0,
    0,
  ]);

  // the scorecard post by the hut
  const px = (SCORE_POST.x0 + SCORE_POST.x1) / 2;
  const pz = (SCORE_POST.z0 + SCORE_POST.z1) / 2;
  kit.box("matte", "#6a4a2a", [px, 0.55, pz], [0.14, 1.1, 0.14]);
  kit.box("matte", "#f6f0e0", [px, 1.2, pz - 0.04], [0.5, 0.35, 0.2]);
  kit.mat(cardLabel(), FACE, [px, 1.2, pz + 0.07], [0.46, 0.23, 1]);

  // the hut's play-free board, on the course side (rotated to face north,
  // toward the greens)
  kit.mat(
    freeBoard(),
    FACE,
    [(HUT.x0 + HUT.x1) / 2, 1.4, HUT.z0 - 0.02],
    [1.2, 0.82, 1],
    [0, Math.PI, 0],
  );

  // lamp poles with warm bulbs round the course
  for (const [lx, lz] of [
    [-9.2, -6.4],
    [8.4, -6.4],
    [-9.4, 8.2],
    [3.6, 8.4],
  ] as const) {
    kit.piece("metal", CYL, "#4a4f58", [lx, 1.6, lz], [0.07, 3.2, 0.07]);
    kit.piece("glow", CYL, WARM, [lx, 3.28, lz], [0.26, 0.26, 0.26]);
    kit.cyl("matte", "#2a2d33", [lx, 3.46, lz], 0.34, 0.06);
  }

  // a few planks of boardwalk along the front concourse
  const { x0, x1, z1 } = FLOOR_BOUNDS;
  for (let x = x0 + 0.5; x < x1; x += 0.5)
    kit.piece(
      "matte",
      UP,
      x % 1 ? "#a8794a" : "#b9895a",
      [x + 0.23, 0.004, z1 - 0.35],
      [0.46, 1, 0.6],
    );
  return kit.build();
}
