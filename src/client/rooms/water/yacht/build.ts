// The Starlight yacht's dressing as a chartered Hudson motor yacht, built into
// one Kit that rides the bobbing deck group: warm LED strips under the rails,
// lifebuoys on the stern rail, a gilt name on the transom, ice buckets, a
// bolster pillow on each sofa, bar glasses (mocktails only), deck speakers and
// courtesy lights. The hull, rails, bar, hot tub and string lights stay in
// ../Yacht.tsx, which also owns the deck-local coordinate frame used here
// (bow north at -z, stern south at +z, starboard +x, meters).

import { FACE, Kit, sign } from "../../shops/food/real/kit.ts";
import { tumbler } from "../../real/bar.ts";
import { hdr } from "../../shared/materials.ts";

// Emissive warm amber for the LED tape and courtesy lights.
const LED = hdr("#ffb860", 1.5);

/**
 * Adds the yacht's extras to `kit` (the caller builds the kit into a group and
 * hangs it on the bobbing deck). Positions must match the furniture placed in
 * `../Yacht.tsx` (the sofas, coffee table and bar counter): the ice bucket and
 * glasses sit at the bar counter's top (y 1.18) and the bolsters at the sofas.
 */
export function buildYachtExtras(kit: Kit) {
  // warm LED tape along the foot of both rails, and a courtesy light at the stern steps
  for (const x of [-7.46, 7.46])
    kit.box("glow", LED, [x, 0.38, -0.5], [0.03, 0.03, 15]);
  for (const x of [-1.6, 1.6])
    kit.box("glow", LED, [x, 0.02, 7.95], [0.4, 0.03, 0.03]);

  // the boat's name, gilt on a navy transom board
  kit.mat(
    sign(
      "yt-name",
      256,
      48,
      (ctx, w, h) => {
        ctx.fillStyle = "#14204a";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#e8c070";
        ctx.textAlign = "center";
        ctx.font = `italic 700 ${h * 0.62}px Georgia, serif`;
        ctx.fillText("Starlight", w / 2, h * 0.7);
      },
      0.5,
    ),
    FACE,
    [0, 0.5, 8.0],
    [2.2, 0.4, 1],
    [0, 0, 0],
  );

  // ice buckets on the coffee table and the bar, glasses on the bar
  for (const [x, y, z] of [
    [-5.2, 0.5, -4.4],
    [-4.0, 1.18, 2.5],
  ] as const) {
    kit.cyl("metal", "#c8ccd2", [x, y + 0.1, z], 0.24, 0.2);
    kit.cyl("gloss", "#2a5a4a", [x, y + 0.3, z], 0.08, 0.32);
  }
  for (const [x, c] of [
    [-6.6, "#e8803a"],
    [-6.1, "#6ac86a"],
    [-5.6, "#e86a8a"],
    [-5.1, undefined],
    [-4.7, "#e8803a"],
  ] as const)
    tumbler(kit, [x, 1.18, 2.5], c);

  // a bolster on each sofa: a cream cylinder lying across the seat with a
  // small blue-gray cushion beside it; the offset flips by which side of the
  // deck the sofa is on so it leans against the sofa's back
  for (const [x, z] of [
    [-6.5, -5.8],
    [-6.5, -3.0],
    [6.5, -4.5],
  ] as const) {
    kit.cyl(
      "matte",
      "#efe6d4",
      [x + (x < 0 ? 0.45 : -0.45), 0.62, z],
      0.2,
      0.7,
      [Math.PI / 2, 0, 0],
    );
    kit.box(
      "matte",
      "#8aa8b8",
      [x + (x < 0 ? 0.4 : -0.4), 0.55, z + 0.5],
      [0.4, 0.4, 0.12],
    );
  }
  // a pair of deck speakers either side of the dance floor: a black cabinet
  // with a woofer (low disc) and a tweeter (high disc) facing +z
  for (const x of [-4.6, 4.6]) {
    kit.box("matte", "#1a1c20", [x, 0.6, -4.3], [0.4, 1.2, 0.35]);
    kit.cyl("matte", "#2a2c32", [x, 0.4, -4.12], 0.28, 0.02, [
      Math.PI / 2,
      0,
      0,
    ]);
    kit.cyl("matte", "#2a2c32", [x, 0.85, -4.12], 0.16, 0.02, [
      Math.PI / 2,
      0,
      0,
    ]);
  }
}
