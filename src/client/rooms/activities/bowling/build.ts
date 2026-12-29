// Glow Bowl's dressing as a Brooklyn blacklight bowling alley, built into one
// Kit on top of the lanes, walls and counter in ../Bowling.tsx: a black
// ceiling with blacklight tubes, lane-number plates over the pin decks, a
// shoe-rental sign and a till on the counter, a league board, an exit and
// floor wear. The patterned concourse carpet is `bowlCarpet`. The south side
// has no wall, so the camera can see in. Added to the caller's Kit (room
// meters; +x east, +z south; the pins are north, at -z).

import * as THREE from "three";
import {
  COUNTER,
  FOUL_Z,
  LANE_XS,
  PIT_END_Z,
} from "../../../../game/venues/outdoors/bowlingAlley.ts";
import {
  DOWN,
  FACE,
  Kit,
  PRINT,
  UP,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import { boardSign, exitSign, WALL_YAW } from "../../real/bar.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";

/** Half the room's width: the side walls stand at x = +/-6. */
export const X = 6;
/** The room's south edge (z), where the open front is; Bowling.tsx builds the walls and floor to it. */
export const FRONT = 10.4;
/** Ceiling height in meters. */
export const CEILING_Y = 4.2;
/** The north end of the ceiling: 1.2 m behind the pit end. */
const BACK = PIT_END_Z - 1.2;
/** The ceiling's middle z. */
const ZC = (FRONT + BACK) / 2;
/** Blacklight tube color: violet pushed past 1 so it blooms. */
const UV = hdr("#a88aff", 1.9);

/**
 * The concourse carpet for `Floor`'s `map`: a 256 px dark tile of 40 confetti
 * shapes (circles, triangles, bars) from a fixed-seed generator, tiled once
 * per 2.4 m over `width` by `depth` meters. The caller owns the texture.
 */
export function bowlCarpet(width: number, depth: number) {
  const t = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = "#14102a";
    ctx.fillRect(0, 0, 256, 256);
    let seed = 3;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const cols = ["#5a3ab0", "#1f8aa8", "#a02a78", "#3a5ad0", "#7a9a30"];
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = cols[i % cols.length] ?? "#5a3ab0";
      ctx.strokeStyle = cols[(i + 2) % cols.length] ?? "#1f8aa8";
      ctx.lineWidth = 3;
      const x = rand() * 256;
      const y = rand() * 256;
      ctx.beginPath();
      if (i % 3 === 0) ctx.arc(x, y, 5 + rand() * 4, 0, Math.PI * 2);
      else if (i % 3 === 1) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + 14, y + 6);
        ctx.lineTo(x + 4, y + 16);
        ctx.closePath();
      } else {
        ctx.moveTo(x, y);
        ctx.lineTo(x + 18, y);
        ctx.lineTo(x + 18, y + 4);
        ctx.lineTo(x, y + 4);
        ctx.closePath();
      }
      if (i % 2) ctx.fill();
      else ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(width / 2.4, depth / 2.4);
  return t;
}

/** Adds the dressing to `kit` (the caller builds it). */
export function buildBowl(kit: Kit) {
  kit.piece(
    "matte",
    DOWN,
    "#08060c",
    [0, CEILING_Y, ZC],
    [2 * X, 1, FRONT - BACK],
  );
  // (the tubes run the room's length, along z)
  // blacklight tubes down the room, flat to the ceiling, and a duct
  for (const x of [-4.4, -2.2, 0, 2.2, 4.4])
    kit.piece(
      "glow",
      DOWN,
      UV,
      [x, CEILING_Y - 0.01, ZC],
      [0.12, 1, FRONT - BACK - 1],
    );
  kit.piece(
    "metal",
    DOWN,
    "#2a2a34",
    [-5.4, CEILING_Y - 0.01, ZC],
    [0.5, 1, FRONT - BACK],
  );
  kit.mat(wearMaterial(), UP, [0, 0.006, 5.2], [10, 1, 5]);
  kit.mat(wearMaterial(), UP, [0, 0.006, FOUL_Z + 0.6], [11, 1, 1.4]);

  // lane numbers over each pin deck
  LANE_XS.forEach((x, i) =>
    kit.mat(
      sign(
        `bw-lane-${i + 1}`,
        64,
        64,
        (ctx, w, h) => {
          ctx.fillStyle = "#0c0818";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "#4fe3ff";
          ctx.lineWidth = 3;
          ctx.strokeRect(3, 3, w - 6, h - 6);
          ctx.fillStyle = "#e8f8ff";
          ctx.textAlign = "center";
          ctx.font = `800 ${h * 0.66}px ${PRINT}`;
          ctx.fillText(String(i + 1), w / 2, h * 0.74);
        },
        0.9,
      ),
      FACE,
      [x, 3.2, PIT_END_Z + 1.6],
      [0.6, 0.6, 1],
    ),
  );

  // the shoe counter: a till, a sign over it, the rental board
  const cx = (COUNTER.x0 + COUNTER.x1) / 2;
  const cz = (COUNTER.z0 + COUNTER.z1) / 2;
  kit.box("matte", "#0e0c12", [cx + 0.5, 1.24, cz], [0.34, 0.24, 0.3]);
  kit.box(
    "glow",
    hdr("#7dffb0", 0.7),
    [cx + 0.5, 1.27, cz - 0.16],
    [0.26, 0.14, 0.004],
  );
  kit.mat(
    sign(
      "bw-shoes",
      256,
      64,
      (ctx, w, h) => {
        ctx.fillStyle = "#0c0818";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#ffd060";
        ctx.textAlign = "center";
        ctx.font = `800 ${h * 0.46}px ${PRINT}`;
        ctx.fillText("SHOE RENTAL $5", w / 2, h * 0.64);
      },
      0.8,
    ),
    FACE,
    [cx, 2.9, COUNTER.z1 + 0.04],
    [1.7, 0.42, 1],
    [0, Math.PI, 0],
  );
  // league board and the house rules, west wall
  kit.mat(
    boardSign(
      "bw-league",
      "tuesday league",
      [
        "lane 1  Gutter Gals 612",
        "lane 2  Split Ends  588",
        "lane 3  Open Frame  570",
        "lane 4  Pin Pals    551",
      ],
      { bg: "#0c1226", ink: "#9fe0ff", w: 320, h: 260, glow: 0.5 },
    ),
    FACE,
    [-X + 0.04, 2.0, 7.4],
    [0.8, 0.65, 1],
    [0, WALL_YAW.W, 0],
  );
  kit.mat(
    boardSign(
      "bw-rules",
      "house rules",
      ["shoes required", "no food on lanes", "no bare feet", "have fun!"],
      { bg: "#e8e0d0", ink: "#2a2030", w: 320, h: 260 },
    ),
    FACE,
    [-X + 0.04, 2.0, 8.6],
    [0.7, 0.57, 1],
    [0, WALL_YAW.W, 0],
  );
  exitSign(kit, [-X + 0.05, 2.7, 9.8], WALL_YAW.W);
}
