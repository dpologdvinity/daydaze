// Clay Day's static fit-out as one merged group: a Brooklyn pottery studio in
// white plaster over sealed concrete, two tall windows of daylight, wall
// shelves of bisque ware and glaze tests, a swatch board of the five glazes,
// aprons on pegs, splash buckets and bat stacks at the wheels, clay bags and a
// sink with a plaster trap, brush cups and a price board. The wheels, drying
// racks, kiln, glaze bar and the pots themselves are the room's own props
// (`../Pottery.tsx`, `./PotteryProps.tsx`). Built once in `useMemo` as one
// merged Kit group (`../../shops/food/real/kit.ts`); the vases and planters
// are downloaded models placed by the room. Frame: the studio is 12 m wide
// (x -6..6, +x east) and 10 m deep (z -5..5, +z south, the front); the back
// (north) wall is at z -5.

import * as THREE from "three";
import { GLAZES } from "../../../../game/minigames/pottery.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  FACE,
  GLASS,
  HAND,
  Kit,
  UP,
  contactShadows,
  seeded,
  troffer,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";
import { STICK, TUBE, atlas, chalkboard, fit } from "../../real/shop.ts";

/** Studio width (x) and depth (z) in meters. */
const W = 12;
const D = 10;
/** The back (north) wall plane. */
const Z0 = -5;
/** Floor to ceiling, meters. */
export const H = 3.4;
/** A unit-height, unit-diameter 8-sided cylinder, scaled into buckets, bats,
 * cups and the sink bowl. */
const CUP = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
/** Daylight through the windows, 5600 K, well past 1 for bloom. */
const DAY = hdr("#e8f2ff", 2.4);

/** The ceiling material: white paint. The room mounts it on a plane facing
 * down so it is culled when seen from above. */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#ece8e0", roughness: 0.95 });
}

/** A glaze swatch board texture: one tile per entry of GLAZES (five), each
 * with its name in marker. */
function swatches() {
  return atlas("clay-swatches", 1, 1, 400, 160, (ctx, _i, x, y, w, h) => {
    ctx.fillStyle = "#f2ece0";
    ctx.fillRect(x, y, w, h);
    GLAZES.forEach((g, i) => {
      ctx.fillStyle = g.color;
      ctx.fillRect(x + 12 + i * 76, y + 14, 64, 74);
      ctx.fillStyle = "#2b2522";
      ctx.textAlign = "center";
      fit(ctx, g.name, HAND, 20, 68);
      ctx.fillText(g.name, x + 44 + i * 76, y + 112);
    });
    ctx.font = `bold 22px ${HAND}`;
    ctx.fillText("glaze tests · two coats, then fire", x + w / 2, y + h - 12);
  });
}

/** A bucket of slip water (east of the wheel at x + 0.95), a stack of four
 * bats (west, x - 0.95) and a tool on the floor, for a wheel at (x, z). */
function wheelKit(kit: Kit, x: number, z: number) {
  kit.piece(
    "matte",
    CUP,
    "#e8e4dc",
    [x + 0.95, 0.2, z + 0.15],
    [0.34, 0.4, 0.34],
  );
  kit.piece(
    "gloss",
    CUP,
    "#a9a590",
    [x + 0.95, 0.38, z + 0.15],
    [0.3, 0.02, 0.3],
  );
  for (let i = 0; i < 4; i++)
    kit.piece(
      "matte",
      CUP,
      "#d8c8a8",
      [x - 0.95, 0.04 + i * 0.03, z + 0.2],
      [0.36, 0.03, 0.36],
    );
  kit.box("metal", "#c9ccd0", [x - 0.75, 0.04, z + 0.6], [0.2, 0.06, 0.04]);
}

/** Builds the whole static fit-out as one merged group. Call once and
 * memoize; the caller disposes it. */
export function buildPotteryShop(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(8128);
  const wall = surface("white_plaster_02", {
    scale: 0.6,
    color: "#f1ede4",
    roughness: 0.9,
  });
  const wood = surface("wood_veneer", {
    scale: 1.2,
    color: "#b98a5e",
    roughness: 0.7,
  });
  const board = swatches();

  // shell: white plaster on three sides, a gray base, windows on the west wall
  kit.mat(wall, BOX, [0, H / 2, Z0 - 0.075], [W + 0.3, H, 0.15]);
  for (const x of [-6, 6]) kit.mat(wall, BOX, [x, H / 2, 0], [0.15, H, D]);
  kit.box("matte", "#8a847a", [0, 0.06, Z0 + 0.03], [W, 0.12, 0.06]);
  for (const x of [-5.97, 5.97])
    kit.box("matte", "#8a847a", [x, 0.06, 0], [0.06, 0.12, D]);
  kit.mat(wearMaterial(), UP, [0, 0.004, 0], [W - 0.2, 1, D - 0.2]);
  for (const z of [-1.6, 2.4]) {
    kit.piece(
      "glow",
      FACE,
      DAY,
      [-5.9, 1.9, z],
      [1.4, 1.3, 1],
      [0, Math.PI / 2, 0],
    );
    kit.box("matte", "#2b2825", [-5.88, 1.9, z], [0.06, 1.4, 0.05]);
    kit.box("matte", "#2b2825", [-5.88, 1.9, z], [0.06, 0.05, 1.4]);
    kit.mat(GLASS, BOX, [-5.9, 1.9, z], [0.02, 1.3, 1.4]);
    kit.box("matte", "#d8d2c4", [-5.85, 1.2, z], [0.2, 0.05, 1.6]);
  }

  // a wall shelf on the back wall above the drying racks, on three brackets
  // (the ware on it is placed by the room)
  for (const y of [2.35]) {
    kit.mat(wood, BOX, [-2.4, y, Z0 + 0.15], [7.4, 0.05, 0.3]);
    for (const x of [-5.8, -2.4, 1.0])
      kit.box("metal", "#2b2825", [x, y - 0.08, Z0 + 0.05], [0.04, 0.16, 0.04]);
  }
  // glaze swatch board on the west wall; price board and pegs with aprons on
  // the east wall
  kit.mat(board, FACE, [-5.96, 1.9, 0.4], [1.4, 0.56, 1], [0, Math.PI / 2, 0]);
  kit.mat(
    chalkboard("clay-prices", 512, 384, "clay day", [
      "throw a pot: free",
      "kiln fire: a moment",
      "glaze + fire: no wait",
      "ask Mara for help",
      "wash your hands!",
    ]),
    FACE,
    [5.9, 1.9, 3.6],
    [1.4, 1.05, 1],
    [0, -Math.PI / 2, 0],
  );
  for (let i = 0; i < 5; i++) {
    const z = -1.2 + i * 0.5;
    kit.piece(
      "matte",
      STICK,
      "#2b2825",
      [5.88, 1.75, z],
      [0.02, 0.14, 0.02],
      [Math.PI / 2, 0, 0],
    );
    kit.box(
      "matte",
      ["#f2ece0", "#3a4a6a", "#b5502a", "#6b7a2a", "#c8c0b0"][i] ?? "#f2ece0",
      [5.88, 1.25, z],
      [0.03, 0.85, 0.36],
    );
    kit.box(
      "matte",
      ["#f2ece0", "#3a4a6a", "#b5502a", "#6b7a2a", "#c8c0b0"][i] ?? "#f2ece0",
      [5.88, 1.66, z],
      [0.04, 0.08, 0.14],
    );
  }

  // wheel kits: a slip bucket and bats at each of the three wheels
  for (const x of [-4, 0, 3]) wheelKit(kit, x, -1.8);
  contactShadows(
    kit,
    [-4, 0, 3].map((x): [number, number, number, number] => [
      x,
      -1.5,
      2.2,
      1.8,
    ]),
  );

  // clay bags by the back wall, a sink with a plaster trap by the front-left
  for (const [x, y, z, r] of [
    [2.6, 0.12, -4.4, 0.1],
    [2.6, 0.12, -3.95, -0.05],
    [2.65, 0.34, -4.2, 0.15],
  ] as const) {
    kit.box("matte", "#eae4d6", [x, y, z], [0.55, 0.22, 0.4], [0, r, 0]);
    kit.box(
      "matte",
      "#3a5a8a",
      [x, y + 0.115, z],
      [0.3, 0.005, 0.2],
      [0, r, 0],
    );
  }
  kit.mat(wood, BOX, [-5.5, 0.45, 4.3], [0.9, 0.9, 1.0]);
  kit.box("metal", "#d4d8dc", [-5.5, 0.93, 4.3], [0.7, 0.05, 0.7]);
  kit.piece("metal", CUP, "#e8e4dc", [-5.5, 0.88, 4.3], [0.5, 0.1, 0.5]);
  kit.piece("metal", STICK, "#c9ccd0", [-5.85, 1.15, 4.3], [0.04, 0.4, 0.04]);
  kit.box("metal", "#c9ccd0", [-5.7, 1.35, 4.3], [0.3, 0.04, 0.04]);
  kit.piece("matte", CUP, "#8a847a", [-5.5, 0.12, 4.9], [0.36, 0.24, 0.36]);
  // brush cups and sponges on the glaze bar's far end, a drip tray of tiles
  for (let i = 0; i < 3; i++) {
    kit.piece(
      "gloss",
      CUP,
      ["#f2ece0", "#5f9486", "#d58256"][i] ?? "#f2ece0",
      [4.45, 1.0, 0.35 + i * 0.5],
      [0.09, 0.14, 0.09],
    );
    for (let k = 0; k < 4; k++)
      kit.piece(
        "matte",
        STICK,
        "#7a5a3a",
        [4.45 + (k - 1.5) * 0.015, 1.14, 0.35 + i * 0.5],
        [0.01, 0.12, 0.01],
        [(k - 1.5) * 0.08, 0, 0],
      );
  }
  // floor clutter: 18 seeded clay crumbs scattered behind the wheels (the dark
  // patches under the wheels come from `contactShadows` above)
  for (let i = 0; i < 18; i++) {
    const s = 0.03 + rnd() * 0.05;
    kit.piece(
      "matte",
      UP,
      "#c9a888",
      [-4.5 + rnd() * 9, 0.007, -2.8 + rnd() * 2.4],
      [s * 1.6, 1, s],
      [0, rnd() * 3, 0],
    );
  }

  // lights: a 3 x 3 grid of ceiling LED panels at 3500 K (glow only; the
  // room supplies the real lights)
  for (const x of [-4, 0, 4])
    for (const z of [-3, 0, 3]) troffer(kit, [x, H, z], [0.6, 1.2], TUBE);
  return kit.build();
}
