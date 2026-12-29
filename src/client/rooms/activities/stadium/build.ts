// Seaside Stadium's fit-out beyond the pitch, goal and fans, part of the
// `activities/stadium` folder (composed by `../Stadium.tsx`): a blue bowl in
// the Bronx mold (a padded barrier with section numbers, a back wall topped
// with a frieze of arches, hanging tier banners and a canopy over the upper
// rows, all from `../../real/stands.ts`), four warm-white floodlight towers,
// flags on the stand tops, the scoreboard's posts and the players' tunnel
// mouth at the south end. Built once in `useMemo` into one merged group; the
// pitch, goal, dugout, ad boards, fans and scoreboard are Stadium.tsx's.
//
// Room space: +z is south, +x east. The goal sits at the north end
// (`GOAL`, z = -8) and the tunnel at the south end beyond `PITCH.z1`.

import * as THREE from "three";
import { GOAL, PITCH } from "../../../../game/venues/outdoors/stadium.ts";
import { CYL, FACE, Kit, PRINT, sign } from "../../shops/food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";
import type { Bank } from "../../shared/Stands.tsx";
import { place, standsTrim, tower } from "../../real/stands.ts";

const GOAL_BANK: Bank = { at: [0, GOAL[1] - 4.2], yaw: 0, length: 26, rows: 9 };

/**
 * The three banks: west and east touchlines, and behind the (north) goal. A
 * bank's `yaw` turns its facing, which is toward the pitch (yaw 0 faces
 * south, so the goal bank's steps rise northward). Exported so Stadium.tsx
 * seats its fans on the same banks the trim is measured against.
 */
export const BANKS: readonly Bank[] = [
  { at: [PITCH.x0 - 0.8, 0.8], yaw: Math.PI / 2, length: 17, rows: 8 },
  { at: [PITCH.x1 + 0.8, 0.8], yaw: -Math.PI / 2, length: 17, rows: 8 },
  GOAL_BANK,
];

/** Board and posts share a setback beyond the back wall and canopy. */
export const SCOREBOARD_Z = place(GOAL_BANK, 0, GOAL_BANK.rows * 0.9 + 1)[1];
export const SCOREBOARD_Y = 11;

/** Warm-white floodlight lens color (about 4500 K); 2.6 pushes it past 1 to bloom. */
const FLOOD = hdr("#fff6ea", 2.6);

/** The tunnel's sign: cream lettering on navy, hung over the arch. */
function tunnelSign() {
  return sign("stadium-tunnel", 256, 64, (ctx, w, h) => {
    ctx.fillStyle = "#14234a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#efe6d0";
    ctx.textAlign = "center";
    ctx.font = `bold 34px ${PRINT}`;
    ctx.fillText("PLAYERS' TUNNEL", w / 2, 44);
  });
}

/** Everything the ground adds, merged into one group in room space. */
export function buildStadium(): THREE.Group {
  const kit = new Kit();

  BANKS.forEach((bank, i) => {
    standsTrim(
      kit,
      bank,
      { panel: "#1c3a8a", trim: "#efe6d0", first: i * 8, canopyRows: 3 },
      `stadium-sections-${i}`,
    );
    // a flagpole at each end of the stand's top (set into the back wall,
    // which stands 1.8 m over the top row), a blue pennant on each
    for (const along of [-bank.length / 2 + 0.6, bank.length / 2 - 0.6]) {
      const [fx, fz] = place(bank, along, bank.rows * 0.9 + 0.2);
      kit.piece(
        "metal",
        CYL,
        "#e8e8f0",
        [fx, bank.rows * 0.5 + 4.2, fz],
        [0.08, 5, 0.08],
      );
      kit.box(
        "matte",
        "#2e7dff",
        [fx + 0.45, bank.rows * 0.5 + 6.4, fz],
        [0.9, 0.55, 0.02],
      );
    }
  });

  // four 20 m floodlight towers at the corners, aimed at the pitch's center
  // (the origin): two behind the goal stand's sides, two past the south end line
  for (const [tx, tz] of [
    [PITCH.x0 - 6, GOAL[1] - 7],
    [PITCH.x1 + 6, GOAL[1] - 7],
    [PITCH.x0 - 6, PITCH.z1 + 4],
    [PITCH.x1 + 6, PITCH.z1 + 4],
  ] as const)
    tower(kit, tx, tz, 20, 0, 0, FLOOD);

  // the scoreboard's two 9.5 m posts at x = +-2.6, 10.2 m behind the goal
  // line (the board itself is Stadium.tsx's)
  for (const sx of [-2.6, 2.6])
    kit.piece(
      "metal",
      CYL,
      "#6a6f78",
      [sx, SCOREBOARD_Y / 2, SCOREBOARD_Z],
      [0.3, SCOREBOARD_Y, 0.3],
    );

  // the players' tunnel mouth: a dark arch in a white frame, a sign over it,
  // 1.1 m south of the pitch's south edge; the sign faces +z (south)
  const tz = PITCH.z1 + 1.1;
  kit.box("matte", "#e8e4d8", [0, 1.5, tz], [3.6, 3, 0.5]);
  kit.box("matte", "#0a0a12", [0, 1.2, tz + 0.1], [2.6, 2.4, 0.5]);
  kit.mat(tunnelSign(), FACE, [0, 3.35, tz + 0.27], [2.6, 0.65, 1]);
  return kit.build();
}
