// Photon Zone's arena fit-out beyond the glowing cover, part of the
// `activities/lasertag` folder (composed by `../LaserTag.tsx`): a black ceiling
// with rows of violet blacklight tubes and a cable tray (all flat strips, so
// the camera under it sees no beams), UV tape on the black rubber floor (a
// border, a center ring and dashed lanes), LED strips round the walls, glowing
// wall targets, vest racks with lit vests on both side walls, a briefing
// bench and a score screen in the south-west corner, and the safety rules
// sign near the south exit. Built once in `useMemo` into one merged group; the
// walls, cover, rivals and beams are LaserTag.tsx's, and the target range on
// the north wall is `./Range.tsx`.
//
// Room space: the arena is `ARENA` (x -10..10, z -8..8, meters; +z south, the
// entrance and exit at the south end, the range on the north wall).

import * as THREE from "three";
import { ARENA } from "../../../../game/minigames/laserTag.ts";
import {
  DOWN,
  FACE,
  HAND,
  Kit,
  PRINT,
  UP,
  seeded,
  sign,
} from "../../shops/food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";

const { x0, x1, z0, z1 } = ARENA;
/** The arena's width (x) and depth (z), meters. */
const W = x1 - x0;
const D = z1 - z0;
/**
 * The wall and ceiling height, meters. LaserTag.tsx keeps its own `H = 4.4`
 * for the walls rather than importing this one, so change both together.
 */
export const H = 4.4;
const CYAN = "#4fe3ff";
const PINK = "#ff4fb3";
const LIME = "#7dff6b";
const YELLOW = "#ffd84f";
/** 365 nm tubes read as a deep violet glow (an HDR color so it blooms). */
const UV = hdr("#9a3cff", 2.6);
/** The four rival colors, in `LASER_FIELD.rivals` order, for vests and targets. */
const TEAMS = [PINK, CYAN, LIME, YELLOW] as const;
/** The thin floor ring (radius 1.9-2 m), laid flat in the floor plane. */
const RING = new THREE.RingGeometry(1.9, 2, 48).rotateX(-Math.PI / 2);

/**
 * A glowing wall target (concentric rings on black), a lit-sign material
 * cached by `key` (one per team color, so six wall targets draw four canvases).
 */
function target(key: string, color: string) {
  return sign(
    key,
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#06020e";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? "#06020e" : color;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 56 - i * 14, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1.4,
  );
}

/** The arena screen: neutral decor matching the solo free-for-all mode. */
function scores() {
  return sign(
    "tag-scores",
    256,
    144,
    (ctx, w, h) => {
      ctx.fillStyle = "#08041a";
      ctx.fillRect(0, 0, w, h);
      const band = w / TEAMS.length;
      TEAMS.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(i * band, 0, band, 6);
        ctx.fillRect(i * band, h - 6, band, 6);
      });
      ctx.textAlign = "center";
      ctx.font = `bold 28px ${PRINT}`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText("PHOTON ZONE", w / 2, 56);
      ctx.font = `bold 20px ${PRINT}`;
      ctx.fillStyle = CYAN;
      ctx.fillText("FREE-FOR-ALL", w / 2, 92);
      ctx.font = `16px ${PRINT}`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText("SCORE ON HUD", w / 2, 120);
    },
    1.1,
  );
}

/** The safety rules sign (yellow on black) hung by the south exit. */
function rules() {
  return sign(
    "tag-rules",
    256,
    300,
    (ctx, w, h) => {
      ctx.fillStyle = "#08041a";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = YELLOW;
      ctx.lineWidth = 5;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = YELLOW;
      ctx.textAlign = "center";
      ctx.font = `bold 32px ${PRINT}`;
      ctx.fillText("SAFETY RULES", w / 2, 56);
      ctx.fillStyle = "#ffffff";
      ctx.font = `24px ${HAND}`;
      [
        "Walk, never run",
        "Stay off the cover",
        "Aim only at vests",
        "Leave when the lights come up",
      ].forEach((l, i) => ctx.fillText(l, w / 2, 106 + i * 40));
    },
    0.7,
  );
}

/**
 * A rack of vests on a side wall at (x, z): a dark board, a hook rail, and
 * six vests each lit in a random team color (drawn from `seed`). `yaw` turns
 * the rack to face into the room (yaw 0 faces south; PI/2 faces east, used on
 * the west wall).
 */
function vestRack(kit: Kit, x: number, z: number, yaw: number, seed: number) {
  const rnd = seeded(seed);
  const rot: readonly [number, number, number] = [0, yaw, 0];
  // a point `lz` along the rack's width and `d` out from the wall at height y
  const along = (
    lz: number,
    y: number,
    d: number,
  ): [number, number, number] => [
    x + Math.sin(yaw) * d + Math.cos(yaw) * lz,
    y,
    z + Math.cos(yaw) * d - Math.sin(yaw) * lz,
  ];
  kit.box("matte", "#1a1428", along(0, 1.5, 0), [2.6, 1.3, 0.06], rot);
  kit.box("metal", "#8a8e94", along(0, 1.1, 0.06), [2.6, 0.03, 0.03], rot);
  for (let i = 0; i < 6; i++) {
    const lz = -1.05 + i * 0.42;
    const c = TEAMS[Math.floor(rnd() * TEAMS.length)] ?? PINK;
    kit.box("matte", "#14142a", along(lz, 1.45, 0.14), [0.34, 0.5, 0.12], rot);
    kit.box("glow", hdr(c, 1.8), along(lz, 1.58, 0.21), [0.3, 0.06, 0.02], rot);
    kit.box("glow", hdr(c, 1.8), along(lz, 1.4, 0.21), [0.06, 0.26, 0.02], rot);
  }
}

/** Everything the arena adds, merged into one group in room space. */
export function buildLaserTag(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(2929);
  const cz = (z0 + z1) / 2;

  // the ceiling: black, with violet UV tubes in rows (five columns of four,
  // 4 m apart) and a cable tray across the middle; all flat strips hung a few
  // millimeters to 20 cm under the ceiling, so the camera sees no beams
  kit.piece("matte", DOWN, "#06040c", [0, H - 0.003, cz], [W, 1, D]);
  for (let x = x0 + 2; x < x1; x += 4) {
    kit.piece("matte", DOWN, "#120e1c", [x, H - 0.006, cz], [0.3, 1, D]);
    for (let z = z0 + 2; z < z1; z += 4)
      kit.piece("glow", DOWN, UV, [x + 0.3, H - 0.2, z], [0.1, 1, 2.2]);
  }
  kit.piece("matte", DOWN, "#120e1c", [0, H - 0.006, 0], [W, 1, 0.5]);

  // UV tape on the floor: a cyan border 0.5 m in from the walls, a pink
  // center ring, and dashed lime lanes at x = +-5
  const tape = (color: string, x: number, z: number, w: number, d: number) =>
    kit.box("glow", hdr(color, 1.7), [x, 0.012, z], [w, 0.014, d]);
  for (const [x, z, w, d] of [
    [0, z0 + 0.5, W - 1, 0.08],
    [0, z1 - 0.5, W - 1, 0.08],
    [x0 + 0.5, cz, 0.08, D - 1],
    [x1 - 0.5, cz, 0.08, D - 1],
  ] as const)
    tape(CYAN, x, z, w, d);
  kit.mat(
    new THREE.MeshBasicMaterial({ color: hdr(PINK, 1.7), toneMapped: false }),
    RING,
    [0, 0.013, 0],
    [1, 1, 1],
  );
  for (let z = z0 + 1; z < z1 - 1; z += 1.4)
    for (const x of [x0 / 2, x1 / 2]) tape(LIME, x, z, 0.06, 0.6);

  // LED strips round the walls, low and high
  for (const [y, color] of [
    [0.14, CYAN],
    [H - 0.5, PINK],
  ] as const) {
    kit.box("glow", hdr(color, 2), [0, y, z0 + 0.03], [W, 0.05, 0.03]);
    for (const x of [x0 + 0.03, x1 - 0.03])
      kit.box("glow", hdr(color, 2), [x, y, cz], [0.03, 0.05, D]);
  }

  // six glowing targets on the walls in the teams' colors: three along the
  // north wall, three on the east and west walls, all facing into the room
  for (let i = 0; i < 6; i++) {
    const c = TEAMS[i % TEAMS.length] ?? PINK;
    const t = target(`tag-target-${i % TEAMS.length}`, c);
    if (i < 3)
      kit.mat(t, FACE, [x0 + 3.5 + i * 6.5, 2.2, z0 + 0.04], [0.8, 0.8, 1]);
    else
      kit.mat(
        t,
        FACE,
        [i % 2 ? x1 - 0.04 : x0 + 0.04, 2.1, -3 + (i - 3) * 3],
        [0.8, 0.8, 1],
        [0, i % 2 ? -Math.PI / 2 : Math.PI / 2, 0],
      );
  }

  // vest racks on both side walls by the south (entrance) end, facing in
  vestRack(kit, x0 + 0.12, 4.9, Math.PI / 2, 11);
  vestRack(kit, x1 - 0.12, 4.9, -Math.PI / 2, 12);

  // the briefing bench and the score screen in the south-west corner (the
  // screen on the west wall, the rules sign on the east wall near the exit)
  kit.box("matte", "#1a1428", [-7.8, 0.22, z1 - 0.45], [3, 0.08, 0.5]);
  for (const dx of [-1.3, 1.3])
    kit.box("matte", "#1a1428", [-7.8 + dx, 0.1, z1 - 0.45], [0.1, 0.2, 0.4]);
  kit.box("glow", hdr(CYAN, 1.6), [-7.8, 0.2, z1 - 0.2], [3, 0.03, 0.02]);
  kit.mat(
    scores(),
    FACE,
    [x0 + 0.05, 2.1, 6.4],
    [1.6, 0.9, 1],
    [0, Math.PI / 2, 0],
  );
  kit.mat(
    rules(),
    FACE,
    [x1 - 0.05, 1.7, 6.8],
    [0.8, 0.94, 1],
    [0, -Math.PI / 2, 0],
  );

  // a little loose gear on the floor by the racks: dropped vest straps
  for (let i = 0; i < 4; i++)
    kit.piece(
      "matte",
      UP,
      "#14142a",
      [x0 + 1.2 + rnd() * 1.2, 0.01, 5.5 + rnd() * 1.6],
      [0.3, 1, 0.12],
      [0, rnd() * 3, 0],
    );
  return kit.build();
}
