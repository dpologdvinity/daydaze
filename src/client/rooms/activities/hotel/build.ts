// The Marquise Rooftop's extras as a Midtown hotel pool deck, built into one
// Kit on top of the deck, pool and loungers in ../HotelRooftop.tsx: towel
// stacks on the loungers, "no diving" and pool-rules signs, a gas fire table
// (cocktails at 18+, cola and water at 13+), an hotel-name script on the
// pool bar's fascia, planter boxes with brick
// coping and the pool's depth markers. The sky, sun and skyline are RoofSky.

import {
  BAR,
  LOUNGER_Z,
  LOUNGERS,
  POOL,
} from "../../../../game/minigames/hotelRooftop.ts";
import { BOX, FACE, Kit, PRINT, sign } from "../../shops/food/real/kit.ts";
import { boardSign, candle, coupe, tumbler } from "../../real/bar.ts";
import { hdr } from "../../shared/materials.ts";

/** Where the fire table stands, by the cabanas' side of the pool. */
export const FIRE_TABLE = [4.4, 3.4] as const;

/** Liquid colors of the drinks on the fire table: champagne and a spritz at 18+. */
export const FIRE_TABLE_ADULT_DRINKS = ["#e8d890", "#e07a6a"] as const;

/** Adds the pool-deck extras to `kit`; `adult` is ADULT_OK (18+ drinks). */
export function buildPoolDeck(kit: Kit, adult: boolean) {
  // a folded white towel on every lounger's foot end
  for (const x of LOUNGERS) {
    kit.box("matte", "#f4f0e8", [x, 0.42, LOUNGER_Z + 0.78], [0.5, 0.06, 0.3]);
    kit.box(
      "matte",
      "#9ad0e0",
      [x, 0.47, LOUNGER_Z + 0.78],
      [0.46, 0.04, 0.26],
    );
  }
  // a stack of rolled towels on a teak shelf by the bar
  for (let i = 0; i < 6; i++)
    kit.cyl(
      "matte",
      i % 2 ? "#f4f0e8" : "#d8e8ee",
      [BAR.x1 + 0.5, 0.62 + (i >> 1) * 0.12, 3.9 + (i % 2) * 0.22],
      0.12,
      0.5,
      [Math.PI / 2, 0, 0],
    );
  kit.box("matte", "#a8703a", [BAR.x1 + 0.5, 0.5, 4.0], [0.6, 0.04, 0.6]);

  // the pool's rules and a no-diving sign on the coping, depth numbers on the tile
  kit.mat(
    sign("hr-nodiving", 96, 64, (ctx, w, h) => {
      ctx.fillStyle = "#f4f0e8";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#c82a2a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(w * 0.28, h / 2, h * 0.36, 0, Math.PI * 2);
      ctx.moveTo(w * 0.28 - h * 0.25, h / 2 - h * 0.25);
      ctx.lineTo(w * 0.28 + h * 0.25, h / 2 + h * 0.25);
      ctx.stroke();
      ctx.fillStyle = "#1a1a22";
      ctx.font = `800 ${h * 0.24}px ${PRINT}`;
      ctx.textAlign = "left";
      ctx.fillText("NO", w * 0.55, h * 0.4);
      ctx.fillText("DIVING", w * 0.5, h * 0.68);
    }),
    FACE,
    [POOL.x1 - 1.0, 0.6, POOL.z1 + 0.5],
    [0.6, 0.4, 1],
  );
  kit.box(
    "metal",
    "#8c9096",
    [POOL.x1 - 1.0, 0.3, POOL.z1 + 0.52],
    [0.04, 0.6, 0.04],
  );
  kit.mat(
    boardSign(
      "hr-rules",
      "pool rules",
      [
        "open 7am - 10pm",
        "swimwear required",
        "no glass in the pool",
        "children with adults",
      ],
      { bg: "#f4f0e8", ink: "#1a2a3a", w: 320, h: 260 },
    ),
    FACE,
    [-8.0, 0.9, -6.2],
    [0.6, 0.49, 1],
  );
  kit.box("metal", "#8c9096", [-8.0, 0.45, -6.22], [0.05, 0.9, 0.05]);

  // the fire table: a stone slab with a glowing trough, four low stools
  const [fx, fz] = FIRE_TABLE;
  kit.box("matte", "#a8a09a", [fx, 0.3, fz], [1.2, 0.6, 0.7]);
  kit.box("glow", hdr("#ff8a3a", 1.4), [fx, 0.61, fz], [0.9, 0.02, 0.18]);
  for (const [dx, dz] of [
    [-0.45, -0.7],
    [0.45, -0.7],
    [-0.45, 0.7],
    [0.45, 0.7],
  ] as const)
    kit.cyl("matte", "#e8e0d4", [fx + dx, 0.2, fz + dz], 0.4, 0.4);
  if (adult) {
    const [champagne, spritz] = FIRE_TABLE_ADULT_DRINKS;
    coupe(kit, [fx - 0.35, 0.61, fz + 0.2], champagne);
    tumbler(kit, [fx + 0.35, 0.61, fz - 0.15], spritz);
  } else {
    // 13+: a cola and a glass of water instead of the cocktails
    tumbler(kit, [fx - 0.35, 0.61, fz + 0.2], "#3a2418");
    tumbler(kit, [fx + 0.35, 0.61, fz - 0.15], "#cfe8f0");
  }
  candle(kit, [fx, 0.62, fz - 0.3], "#d8c8a8");

  // the bar's script name, a white fascia plate (lit at night by the neon)
  kit.box("matte", "#f0ece4", [BAR.x1 + 0.02, 0.9, 1.0], [0.04, 0.3, 3.2]);
  kit.piece(
    "matte",
    BOX,
    "#a8703a",
    [BAR.x1 + 0.45, 0.04, 1.0],
    [0.5, 0.08, 4.6],
  );
}
