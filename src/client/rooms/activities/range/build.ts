// Skyline Range's fit-out beyond the tee bays and target greens, part of the
// `activities/range` folder (composed by `../DrivingRange.tsx`, which owns the
// range grass, tee mats, benches and targets). Built once in `useMemo` into one
// merged `THREE.Group` through the shared `Kit`: a flat ceiling over the deck
// on steel beams, a rubber border round every tee mat, a ball dispenser by each
// bay with a ten-ball pyramid beside the bucket, 30 m nets on poles down both
// sides of the range, painted boards (in meters) at 50, 100, 150 and 200, flags
// at 50, 100 and 150, the rate board on the back (south) wall, sand bunkers by
// the far greens, and four 25 m floodlight towers with a warm-white HDR lamp.
//
// Room space: the tee is `TEE` and the range runs downrange toward -z (north);
// `rangeToRoom` maps golfRange.ts range space (x across, z downrange) to it.

import * as THREE from "three";
import {
  BAY_XS,
  DISPENSERS,
  FLOOR_BOUNDS,
  rangeToRoom,
  TEE,
} from "../../../../game/minigames/drivingRange.ts";
import {
  CYL,
  DOWN,
  FACE,
  HAND,
  Kit,
  PRINT,
  UP,
  sign,
} from "../../shops/food/real/kit.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import { wireGeometry, wireMaterial } from "../../real/outdoor.ts";
import { tower } from "../../real/stands.ts";

// The walkable deck: x0..x1 across, z0 (north edge by the tee) to z1 (south
// back wall), in room meters.
const { x0, x1, z0, z1 } = FLOOR_BOUNDS;
// One shared low-poly unit-diameter ball; each pyramid ball is scaled to ~7 cm.
const BALL = new THREE.IcosahedronGeometry(0.5, 1);
// Warm-white floodlight lens color; 2.6 pushes it past 1.0 so it blooms.
const FLOOD = hdr("#fff1de", 2.6);

/**
 * The mown fairway: light and dark stripes across the range, 6 m each. The
 * texture is 8x64 px (two 32 px stripes); repeating it 260 / 12 times down
 * the range makes one light plus one dark pair (12 m) per repeat, so the
 * plane it is mapped on is expected to be 260 m long.
 */
export function fairwayTexture(): THREE.CanvasTexture {
  return canvasTex(
    8,
    64,
    (ctx) => {
      ctx.fillStyle = "#6aa85e";
      ctx.fillRect(0, 0, 8, 32);
      ctx.fillStyle = "#5a9650";
      ctx.fillRect(0, 32, 8, 32);
    },
    [1, 260 / 12],
  );
}

/** A painted distance board: white on green, labeled in meters (`m`). */
function board(m: number) {
  return sign(`range-yards-${m}`, 192, 96, (ctx, w, h) => {
    ctx.fillStyle = "#1f5a34";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#f6f3ea";
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = "#f6f3ea";
    ctx.textAlign = "center";
    ctx.font = `bold 52px ${PRINT}`;
    ctx.fillText(String(m), w / 2, 58);
    ctx.font = `20px ${PRINT}`;
    ctx.fillText("METERS", w / 2, 84);
  });
}

/**
 * The rate board: a price-list sign (bucket sizes, lessons, clubs). The body
 * text is flavor and does not mirror the ten-ball bucket in
 * golfRange.ts (`BALLS`).
 */
function rates() {
  return sign("range-rates", 256, 320, (ctx, w, h) => {
    ctx.fillStyle = "#f6f3ea";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1f5a34";
    ctx.fillRect(0, 0, w, 60);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = `bold 32px ${PRINT}`;
    ctx.fillText("RANGE RATES", w / 2, 44);
    ctx.fillStyle = "#26262c";
    ctx.font = `26px ${HAND}`;
    [
      "Small bucket 25 balls",
      "Large bucket 60 balls",
      "Lessons at the desk",
      "Clubs free to borrow",
    ].forEach((l, i) => ctx.fillText(l, w / 2, 110 + i * 48));
  });
}

/** Everything the range adds, merged into one group in room space. */
export function buildRange(): THREE.Group {
  const kit = new Kit();
  const cz = (z0 + z1) / 2;

  // the deck's ceiling on steel beams, flat and facing down
  kit.piece(
    "matte",
    DOWN,
    "#2c2f36",
    [0, 3.19, cz],
    [x1 - x0 + 1, 1, z1 - z0 + 1],
  );
  for (let x = x0; x <= x1 + 0.01; x += 3)
    kit.box("matte", "#4a4f58", [x, 3.1, cz], [0.14, 0.24, z1 - z0 + 1]);

  // a black rubber border round every tee mat, a dispenser and a ball pyramid
  BAY_XS.forEach((x, i) => {
    kit.piece("matte", UP, "#1b1c20", [x, 0.012, TEE[1]], [2.0, 1, 2.0]);
    const [dx, dz] = DISPENSERS[i] ?? [x - 1.15, 0.3];
    kit.box("matte", "#2a5fa8", [dx, 0.55, dz], [0.4, 1.1, 0.34]);
    kit.box("matte", "#f6f3ea", [dx, 1.0, dz + 0.175], [0.3, 0.2, 0.01]);
    kit.box(
      "metal",
      "#8a8f98",
      [dx + 0.1, 0.25, dz + 0.22],
      [0.12, 0.06, 0.16],
    );
    // ten balls: four, three, two, one
    const px = x + 1.0;
    const pz = TEE[1] + 1.2;
    for (let layer = 0; layer < 4; layer++)
      for (let k = 0; k < 4 - layer; k++)
        kit.piece(
          "gloss",
          BALL,
          "#f8f8f4",
          [
            px + (k - (3 - layer) / 2) * 0.07,
            0.04 + layer * 0.055,
            pz + layer * 0.01,
          ],
          [0.068, 0.068, 0.068],
        );
  });

  // nets 30 m high on poles down both sides of the range (40 m either side
  // of the tee, 120 m long, from 10 m to 130 m downrange; a pole every 20 m)
  const net = wireMaterial("#202428", 0.1);
  for (const side of [-1, 1]) {
    const nx = TEE[0] + side * 40;
    kit.mat(
      net,
      wireGeometry(120, 30, 0.6),
      [nx, 15, TEE[1] - 70],
      [1, 1, 1],
      [0, Math.PI / 2, 0],
    );
    for (let z = TEE[1] - 10; z >= TEE[1] - 130; z -= 20)
      kit.piece("metal", CYL, "#6a6f78", [nx, 15, z], [0.5, 30, 0.5]);
  }

  // distance boards 34 m either side of the centerline at every fifty up to
  // 200 m (facing the tee), and flags down the middle at 50, 100 and 150
  for (const m of [50, 100, 150, 200]) {
    for (const side of [-1, 1]) {
      const [bx, bz] = rangeToRoom([side * 34, m]);
      kit.box("matte", "#6a4a2a", [bx - 0.9, 1.2, bz], [0.12, 2.4, 0.12]);
      kit.box("matte", "#6a4a2a", [bx + 0.9, 1.2, bz], [0.12, 2.4, 0.12]);
      kit.mat(board(m), FACE, [bx, 1.8, bz + 0.08], [2.2, 1.1, 1]);
    }
    if (m < 200) {
      const [fx, fz] = rangeToRoom([0, m]);
      kit.piece("metal", CYL, "#e8e8f0", [fx, 2.2, fz], [0.06, 4.4, 0.06]);
      kit.box(
        "matte",
        m === 50 ? "#ffd84f" : m === 100 ? "#f6f3ea" : "#e63946",
        [fx + 0.45, 4.0, fz],
        [0.9, 0.55, 0.02],
      );
    }
  }

  // sand bunkers by the far greens: [x across, z downrange, x radius, z radius]
  // in range space, flat sand discs
  for (const [bx, bz, rx, rz] of [
    [-16, 112, 9, 5],
    [8, 160, 8, 5],
    [-22, 158, 7, 4],
    [20, 205, 9, 5],
  ] as const) {
    const [wx, wz] = rangeToRoom([bx, bz]);
    kit.piece("matte", CYL, "#d8c89a", [wx, 0.03, wz], [rx * 2, 0.04, rz * 2]);
  }

  // the rate board and the rules on the back wall
  kit.mat(
    rates(),
    FACE,
    [-2.2, 1.7, z1 - 0.06],
    [0.95, 1.2, 1],
    [0, Math.PI, 0],
  );

  // four 25 m floodlight towers at the sides of the deck, each aimed at the
  // centerline 20 m further downrange than itself
  for (const [tx, tz] of [
    [-44, -25],
    [44, -25],
    [-44, -90],
    [44, -90],
  ] as const)
    tower(kit, tx, tz, 25, 0, tz - 20, FLOOD);
  return kit.build();
}
