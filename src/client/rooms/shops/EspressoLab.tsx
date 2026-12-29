// Espresso Lab on Gallery Row, built after a Williamsburg specialty roaster: a
// 3.4 m loft on a pale terrazzo floor, white plaster and painted brick under
// exposed white ducts, a nine-meter bar of white subway tile and birch
// plywood with a three-group machine (no brand), grinders, a pour-over
// station with gooseneck kettles, a glass pastry case and the register under
// opal globe pendants, a slate menu in grams, plywood shelves of retail bags,
// a drum roaster in the back corner on a pallet of green coffee, a window bar
// facing a bright street, cafe tables with bentwood chairs and laptops.
// Rafi pulls the shots and the player can take a shift (barista.ts). The plan
// is src/game/venues/dining/espressoLab.ts; the barista panel is
// espresso/BaristaPanel.tsx. The shell, lights and floor come from the shared
// big-lot `Hall` (food/wave3/Hall.tsx); this file adds the merged fit-out
// (`buildKit`), instanced models and the Meshy counter roaster. Part of the
// shops rooms (see ./README.md). Axes: +x east (the window wall), +z south
// (the door), -z north (the bar and back counter).

import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { ESPRESSO } from "../../../game/venues/dining/barista.ts";
import {
  BACK_COUNTER,
  BACK_SHELF_Y,
  BARISTA,
  BOUNDS,
  COUNTER,
  COUNTER_ROASTER,
  MACHINE_X,
  ROASTER,
  TABLES,
  WINDOW_BAR,
} from "../../../game/venues/dining/espressoLab.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { windowSky } from "../../../game/city/weather/daylight.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { useDaylight } from "../../city/weather/daylight.ts";
import { surface } from "../../city/worldTexture.ts";
import { FoodSet } from "./food/real/FoodSet.tsx";
import {
  BOX,
  CONE,
  CYL,
  DOWN,
  FACE,
  GLASS,
  Kit,
  PRINT,
  SPHERE,
  bottle,
  contactShadows,
  disposeGroup,
  napkinBox,
  seeded,
  sign,
} from "./food/real/kit.ts";
import { drawExit, drawGrade } from "./food/wave2/signs.ts";
import { tipJar } from "./food/wave2/fixtures.ts";
import { CHALKBOARD, drawBoard, drawNotice } from "./food/wave3/boards.ts";
import { Hall, type HallSpec } from "./food/wave3/Hall.tsx";
import { ModelSet } from "./food/wave3/ModelSet.tsx";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import type { PickHandler } from "../shared/Floor.tsx";
import { canvasTex } from "../shared/materials.ts";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { Prop } from "../shared/Prop.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";

const { x0, x1, z0, z1 } = BOUNDS;
/** Floor to ceiling, in meters (the loft is 3.4 m high). */
const H = 3.4;
/** The bar top's height in meters. */
const BAR = 1.04;
/** The z of the counter's middle line (items on the bar are offset from it). */
const CZ = (COUNTER.z0 + COUNTER.z1) / 2;
/** The x of the espresso machine's center (from the room plan). */
const MX = MACHINE_X;

/** Settings for the shared `Hall` shell: finishes, two point lights, colors. */
const SHELL: HallSpec = {
  room: "espresso-lab",
  bounds: BOUNDS,
  height: H,
  // pale terrazzo, honed, scuffed in front of the bar
  floor: {
    id: "terrazzo_light",
    scale: 1.0,
    color: "#d9d3c6",
    roughness: 0.45,
  },
  // white plaster, a little warm so it is not paper-white
  wall: { id: "white_stucco", scale: 0.5, color: "#e8e3d8" },
  base: "#2a2724",
  ceiling: { kind: "plaster", color: "#dedad0" },
  // cool daylight from the east windows over warm bar light
  fill: { sky: "#eef0f2", ground: "#8a8274", intensity: 1.0 },
  lights: [
    {
      position: [-0.5, 3.0, -2.4],
      color: "#ffd9a0",
      intensity: 9,
      distance: 13,
    },
    { position: [5.5, 2.6, 1], color: "#dce8ff", intensity: 6, distance: 11 },
  ],
  background: "#241f1a",
  portal: "#ffd166",
};

// the tile, the plywood and the brick the fit-out is made of
const TILE = surface("subway_tiles", {
  scale: 2.4,
  color: "#ece9e0",
  roughness: 0.25,
});
// pale birch plywood: the light wood-grain set, since the true plywood set is
// a dark orange that no tint lightens
const PLY = surface("wood_light_floor", {
  scale: 0.8,
  color: "#f0e0c0",
  roughness: 0.55,
});
const BRICK = surface("white_bricks", {
  scale: 0.9,
  color: "#d8d2c6",
  roughness: 0.9,
});
const TOP = surface("terrazzo_light", {
  scale: 1.2,
  color: "#cfc8ba",
  roughness: 0.35,
});

/**
 * Lettering on the shop window, drawn to read correctly from the street. The
 * quad faces west (into the shop), so from inside the text is mirrored, which
 * is how real window decals look. Lazily built and cached for the module.
 */
const LETTERS = (() => {
  let m: THREE.MeshBasicMaterial | undefined;
  return () =>
    (m ??= new THREE.MeshBasicMaterial({
      map: canvasTex(512, 160, (ctx) => {
        ctx.clearRect(0, 0, 512, 160);
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `800 64px ${PRINT}`;
        ctx.fillText("ESPRESSO LAB", 256, 54);
        ctx.font = `500 30px ${PRINT}`;
        ctx.fillText("coffee . roasted here . pastries", 256, 118);
      }),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }));
})();

/** Rafi, the barista. */
const BARISTA_LOOK: Look = {
  skin: "#c48d68",
  hairStyle: "top-knot",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-y2k-thin",
  outfit: "jeans",
  outfitColor: "#6b7a2a",
  shadow: "#ffb02e",
};
/** The regular chatting at the first table, a recolor of the barista's look. */
const REGULAR: Look = {
  ...BARISTA_LOOK,
  skin: "#f3d4c4",
  hairStyle: "waves",
  hairColor: "#b77a3e",
  outfit: "hoodie-bikers",
  outfitColor: "#f2e6c8",
  shadow: "#7b4dff",
};

/**
 * The slate's displayed prices in dollars, by index into the ESPRESSO menu.
 * Display only: what the barista panel charges is set by the game rules, so
 * these must be kept in step with that menu by hand.
 */
const PRICES = ["4", "5", "6", "6.5", "6", "7", "7", "7.5", "7.5"] as const;

/** A QR code, as printed on the table card: three finder squares and a
 * seeded scatter of cells. It is decoration, not a scannable code. */
function drawQr(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f6f3ea";
  ctx.fillRect(0, 0, w, h);
  const n = 21;
  const cell = (Math.min(w, h * 0.78) - 8) / n;
  const ox = (w - cell * n) / 2;
  const oy = 6;
  const rnd = seeded(97);
  ctx.fillStyle = "#1a1816";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const corner =
        (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
      if (!corner && rnd() > 0.5)
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  for (const [fx, fy] of [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ] as const) {
    ctx.fillStyle = "#1a1816";
    ctx.fillRect(ox + fx * cell, oy + fy * cell, cell * 7, cell * 7);
    ctx.fillStyle = "#f6f3ea";
    ctx.fillRect(
      ox + (fx + 1) * cell,
      oy + (fy + 1) * cell,
      cell * 5,
      cell * 5,
    );
    ctx.fillStyle = "#1a1816";
    ctx.fillRect(
      ox + (fx + 2) * cell,
      oy + (fy + 2) * cell,
      cell * 3,
      cell * 3,
    );
  }
  ctx.fillStyle = "#1a1816";
  ctx.textAlign = "center";
  ctx.font = `700 ${h * 0.09}px ${PRINT}`;
  ctx.fillText("menu + wifi", w / 2, h * 0.93);
}

/**
 * The static fit-out (ducts, bar, machine, shelves, tables, window bar, street
 * windows, west wall, roaster corner), merged per material. Nothing in it
 * takes clicks. The caller disposes it (`disposeGroup`).
 */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(23);
  const cw = COUNTER.x1 - COUNTER.x0;
  const ccx = (COUNTER.x0 + COUNTER.x1) / 2;
  const cd = COUNTER.z1 - COUNTER.z0;

  // exposed ducts, painted white, run along the side walls with seam bands
  // and strap hangers; a track rail crosses the room under the ceiling
  for (const dx of [x0 + 0.38, x1 - 0.38]) {
    kit.cyl("matte", "#e4e1d8", [dx, H - 0.3, 0.2], 0.44, z1 - z0 - 0.4, [
      Math.PI / 2,
      0,
      0,
    ]);
    for (let z = z0 + 0.6; z < z1 - 0.3; z += 0.9)
      kit.cyl("matte", "#cfccc2", [dx, H - 0.3, z], 0.46, 0.03, [
        Math.PI / 2,
        0,
        0,
      ]);
    for (let z = z0 + 1.5; z < z1 - 1; z += 2.8)
      kit.box("matte", "#3a3a3c", [dx, H - 0.07, z], [0.04, 0.14, 0.03]);
  }
  kit.piece("matte", DOWN, "#17171a", [0.5, H - 0.01, 0.9], [11, 1, 0.06]);
  for (let x = -4.5; x <= 5.5; x += 2) {
    kit.cyl("matte", "#17171a", [x, H - 0.2, 0.9], 0.1, 0.22, [0.25, 0, 0]);
    kit.box("matte", "#17171a", [x, H - 0.09, 0.9], [0.04, 0.1, 0.06]);
  }

  // the bar: a tiled front over a plywood carcass, a plywood top with a
  // terrazzo inlay, the plywood back counter and the tiled wall above it
  kit.mat(TILE, BOX, [ccx, 0.5, CZ], [cw, 1.0, cd]);
  kit.mat(PLY, BOX, [ccx, 0.14, COUNTER.z1 + 0.02], [cw, 0.28, 0.04]);
  kit.mat(PLY, BOX, [ccx, BAR - 0.02, CZ + 0.05], [cw + 0.1, 0.05, cd + 0.2]);
  kit.mat(TOP, BOX, [2.7, BAR + 0.006, CZ + 0.05], [1.8, 0.012, cd + 0.12]);
  kit.mat(PLY, BOX, [ccx, 0.45, -5.75], [cw, 0.9, 0.5]);
  kit.mat(TOP, BOX, [ccx, 0.92, -5.75], [cw + 0.04, 0.04, 0.54]);
  kit.mat(TILE, BOX, [ccx, 1.55, z0 + 0.02], [cw, 1.25, 0.04]);
  // back counter: stainless sink basin, tap and the milk fridge's doors
  kit.box("metal", "#aeb3b8", [-3.9, 0.945, -5.75], [0.55, 0.012, 0.38]);
  kit.cyl("metal", "#c9cdd1", [-3.9, 1.13, -5.95], 0.03, 0.34);
  kit.box("metal", "#c9cdd1", [-3.9, 1.3, -5.86], [0.03, 0.03, 0.2]);
  for (const fx of [-1.6, -0.8])
    kit.box("metal", "#b8bdc2", [fx, 0.45, -5.49], [0.74, 0.84, 0.02]);
  // plywood shelves over the back counter: bags, jars, cups and a plant
  for (const [y, from, to] of [
    [BACK_SHELF_Y, -0.2, 4.3],
    [2.8, -0.2, 4.3],
  ] as const) {
    kit.mat(PLY, BOX, [(from + to) / 2, y, z0 + 0.16], [to - from, 0.035, 0.3]);
    for (const bx of [from + 0.2, (from + to) / 2, to - 0.2])
      kit.box("matte", "#2a2724", [bx, y - 0.07, z0 + 0.07], [0.03, 0.1, 0.04]);
    for (let x = from + 0.2; x < to - 0.1; x += 0.2 + rnd() * 0.12) {
      const kind = rnd();
      if (kind < 0.5) {
        // a kraft bag with a label band
        kit.box(
          "matte",
          "#b99a6c",
          [x, y + 0.14, z0 + 0.14],
          [0.15, 0.25, 0.08],
        );
        kit.box(
          "matte",
          ["#c8452a", "#2f6a5a", "#e8c25a", "#4a6ab0"][Math.floor(rnd() * 4)] ??
            "#c8452a",
          [x, y + 0.14, z0 + 0.186],
          [0.1, 0.12, 0.004],
        );
      } else if (kind < 0.8)
        kit.cyl(
          "gloss",
          ["#f2eee4", "#3a3a3e", "#7a8f7a"][Math.floor(rnd() * 3)] ?? "#f2eee4",
          [x, y + 0.06, z0 + 0.14],
          0.09,
          0.1,
        );
      else kit.cyl("gloss", "#cfe3e0", [x, y + 0.1, z0 + 0.14], 0.11, 0.18);
    }
  }
  // slate menu on the back wall, framed in plywood
  kit.mat(PLY, BOX, [-3.9, 2.45, z0 + 0.02], [2.5, 1.62, 0.04]);
  kit.mat(
    sign(
      "lab-menu",
      512,
      400,
      drawBoard(
        "ESPRESSO LAB",
        ESPRESSO.menu.map((d, i) => ({
          name: d.name,
          price: PRICES[i] ?? "",
          note:
            i === 0
              ? "18 g in, 36 g out"
              : i === 1
                ? "36 g in, 72 g out"
                : undefined,
        })),
        "Beans by the bag, 12 oz, $19. Ask about the weekly pour-over.",
        CHALKBOARD,
      ),
    ),
    FACE,
    [-3.9, 2.45, z0 + 0.045],
    [2.4, 1.52, 1],
  );

  // pendants: opal globes on black cords over the bar
  for (const gx of [-4.2, -2.4, -0.6, 1.2, 3.0]) {
    kit.cyl("matte", "#17171a", [gx, H - 0.55, CZ + 0.05], 0.012, 1.1);
    kit.cyl("metal", "#2a2724", [gx, 2.42, CZ + 0.05], 0.06, 0.06);
    kit.sphere("glow", "#ffe0b0", [gx, 2.25, CZ + 0.05], [0.3, 0.3, 0.3]);
  }

  // the three-group machine on the bar, group heads toward the customers,
  // birch side panels, a cup rail on top with stacks of cups
  const mz = CZ + 0.08;
  kit.box("metal", "#b9bec4", [MX, BAR + 0.27, mz], [1.1, 0.46, 0.56]);
  kit.box("matte", "#26262a", [MX, BAR + 0.51, mz], [1.12, 0.03, 0.58]);
  kit.box("metal", "#d4d8dc", [MX, BAR + 0.065, mz + 0.34], [1.0, 0.03, 0.18]);
  kit.mat(PLY, BOX, [MX - 0.58, BAR + 0.27, mz], [0.03, 0.46, 0.56]);
  kit.mat(PLY, BOX, [MX + 0.58, BAR + 0.27, mz], [0.03, 0.46, 0.56]);
  kit.box("metal", "#8e949a", [MX, BAR + 0.3, mz + 0.29], [1.0, 0.08, 0.03]);
  for (const gx of [-0.35, 0, 0.35]) {
    kit.cyl("metal", "#cfd3d7", [MX + gx, BAR + 0.34, mz + 0.34], 0.07, 0.1);
    kit.box(
      "matte",
      "#17171a",
      [MX + gx, BAR + 0.28, mz + 0.43],
      [0.03, 0.03, 0.2],
    );
    kit.cyl("matte", "#17171a", [MX + gx, BAR + 0.28, mz + 0.34], 0.07, 0.04);
    kit.sphere(
      "metal",
      "#d4d8dc",
      [MX + gx, BAR + 0.42, mz + 0.31],
      [0.04, 0.04, 0.04],
    );
    kit.cyl("matte", "#e8e4d8", [MX + gx, BAR + 0.092, mz + 0.36], 0.065, 0.06);
  }
  for (const wx of [-0.46, 0.46]) {
    kit.cyl(
      "metal",
      "#cfd3d7",
      [MX + wx, BAR + 0.2, mz + 0.33],
      0.015,
      0.26,
      [0.2, 0, 0],
    );
    kit.box(
      "matte",
      "#17171a",
      [MX + wx, BAR + 0.34, mz + 0.29],
      [0.04, 0.04, 0.04],
    );
  }
  for (const gx of [-0.52, -0.3]) {
    kit.cyl("gloss", "#f4f0e8", [MX + gx, BAR + 0.55, mz], 0.08, 0.06);
    kit.cyl("gloss", "#f4f0e8", [MX + gx, BAR + 0.61, mz], 0.08, 0.06);
  }
  // two grinders: black bodies under clear hoppers full of beans
  for (const gx of [-2.55, -2.85]) {
    kit.box("matte", "#1c1b1e", [gx, BAR + 0.21, mz], [0.2, 0.42, 0.28]);
    kit.cyl("gloss", "#3a2418", [gx, BAR + 0.55, mz], 0.15, 0.26);
    kit.mat(GLASS, CYL, [gx, BAR + 0.56, mz], [0.17, 0.3, 0.17]);
    kit.box("metal", "#8e949a", [gx, BAR + 0.28, mz + 0.15], [0.07, 0.1, 0.02]);
  }
  // the pour-over station: a birch stand with drippers over glass carafes
  kit.mat(PLY, BOX, [0.95, BAR + 0.09, mz], [1.3, 0.03, 0.42]);
  kit.mat(PLY, BOX, [0.95, BAR + 0.025, mz], [1.2, 0.05, 0.36]);
  for (const dx of [0.5, 0.95, 1.4]) {
    kit.piece(
      "gloss",
      CONE,
      "#f1ede4",
      [dx, BAR + 0.26, mz],
      [0.13, 0.12, 0.13],
      [Math.PI, 0, 0],
    );
    kit.cyl("gloss", "#cfe3e0", [dx, BAR + 0.15, mz], 0.1, 0.12);
    kit.cyl("gloss", "#2a1a12", [dx, BAR + 0.115, mz], 0.085, 0.04);
  }
  // scale and a rinse jug by the station
  kit.box(
    "matte",
    "#17171a",
    [0.2, BAR + 0.015, mz + 0.18],
    [0.14, 0.03, 0.18],
  );
  kit.box(
    "glow",
    "#9fe8a0",
    [0.2, BAR + 0.032, mz + 0.18],
    [0.07, 0.004, 0.04],
  );

  // the pastry case: a steel base, glass sides, two shelves lit from above
  kit.box("metal", "#b9bec4", [2.7, BAR + 0.04, mz], [1.5, 0.06, 0.5]);
  kit.mat(GLASS, BOX, [2.7, BAR + 0.3, mz], [1.5, 0.44, 0.5]);
  kit.box("metal", "#b9bec4", [2.7, BAR + 0.53, mz], [1.52, 0.03, 0.52]);
  kit.box("glow", "#fff0d2", [2.7, BAR + 0.5, mz], [1.4, 0.01, 0.4]);
  kit.box("metal", "#cfd3d7", [2.7, BAR + 0.24, mz], [1.4, 0.015, 0.46]);

  // register end: napkins, a tip jar, cup stacks, a sugar station
  napkinBox(kit, [3.45, BAR, CZ + 0.28], 0.2);
  tipJar(kit, [3.85, BAR, CZ + 0.28]);
  for (let i = 0; i < 4; i++) {
    kit.cyl(
      "gloss",
      "#f4f0e8",
      [3.3, BAR + 0.04 + i * 0.045, mz - 0.1],
      0.085,
      0.05,
    );
    kit.cyl(
      "gloss",
      "#2a2724",
      [3.65, BAR + 0.04 + i * 0.045, mz - 0.1],
      0.085,
      0.05,
    );
  }
  for (let i = 0; i < 6; i++)
    kit.cyl(
      "gloss",
      ["#f2eee4", "#7a8f7a", "#d88a6a"][i % 3] ?? "#f2eee4",
      [-4.6 + i * 0.1, BAR + 0.05, CZ + 0.18],
      0.09,
      0.1,
    );
  // milk pitchers, a knock box and a tamper on the machine's left
  for (const [px, ph] of [
    [-3.4, 0.14],
    [-3.25, 0.11],
  ] as const)
    kit.cyl("metal", "#c4c8cc", [px, BAR + ph / 2, mz - 0.05], 0.09, ph);
  kit.box("matte", "#17171a", [-4.1, BAR + 0.06, mz - 0.05], [0.2, 0.12, 0.2]);
  bottle(kit, [-3.55, BAR, mz + 0.2], "#e8e4d6", "#c8452a", 0.14);

  // cafe tables: a terrazzo top on a black pedestal, a cup and a saucer,
  // laptops and a notebook on two of them
  for (const [i, [tx, tz]] of TABLES.entries()) {
    kit.mat(TOP, CYL, [tx, 0.735, tz], [0.78, 0.03, 0.78]);
    kit.cyl("metal", "#1a1a1d", [tx, 0.36, tz], 0.05, 0.72);
    kit.cyl("metal", "#1a1a1d", [tx, 0.012, tz], 0.44, 0.024);
    kit.cyl("gloss", "#f4f0e8", [tx + 0.12, 0.765, tz + 0.1], 0.08, 0.05);
    kit.cyl("gloss", "#f4f0e8", [tx + 0.12, 0.745, tz + 0.1], 0.14, 0.01);
    if (i % 2 === 0) {
      kit.box(
        "metal",
        "#c4c8cc",
        [tx - 0.14, 0.755, tz - 0.05],
        [0.31, 0.012, 0.21],
      );
      kit.box(
        "metal",
        "#b4b8bc",
        [tx - 0.14, 0.86, tz - 0.17],
        [0.31, 0.2, 0.008],
        [-0.25, 0, 0],
      );
    } else {
      kit.box(
        "matte",
        "#4a6ab0",
        [tx - 0.15, 0.753, tz - 0.05],
        [0.16, 0.012, 0.22],
        [0, 0.3, 0],
      );
    }
  }
  // the window bar: a plywood shelf at 1.05 m on steel brackets, a laptop
  const wz = (WINDOW_BAR.z0 + WINDOW_BAR.z1) / 2;
  kit.mat(
    PLY,
    BOX,
    [x1 - 0.22, 1.05, wz],
    [0.44, 0.04, WINDOW_BAR.z1 - WINDOW_BAR.z0],
  );
  for (let z = -2; z <= 3; z += 1.25)
    kit.box("matte", "#1a1a1d", [x1 - 0.2, 0.9, z], [0.03, 0.28, 0.3]);
  kit.box(
    "metal",
    "#c4c8cc",
    [x1 - 0.3, 1.083, 0.2],
    [0.3, 0.012, 0.22],
    [0, 1.2, 0],
  );
  kit.box(
    "metal",
    "#b4b8bc",
    [x1 - 0.18, 1.19, 0.2],
    [0.008, 0.2, 0.3],
    [0, 0, 0.25],
  );
  kit.cyl("gloss", "#f4f0e8", [x1 - 0.3, 1.095, 1.3], 0.08, 0.06);
  kit.cyl("gloss", "#f4f0e8", [x1 - 0.3, 1.095, -1.1], 0.08, 0.06);

  // the street through the east windows: bright panes, black mullions, the
  // shop's lettering, a sill and a grade card on the pier by the door
  for (const mzz of [-2.9, -0.5, 1.9, 4.3])
    kit.box("matte", "#17171a", [x1 - 0.02, 1.9, mzz], [0.06, 2.1, 0.07]);
  kit.box("matte", "#17171a", [x1 - 0.02, 2.93, 0.7], [0.06, 0.07, 8.2]);
  kit.box("matte", "#17171a", [x1 - 0.02, 0.88, 0.7], [0.06, 0.07, 8.2]);
  kit.mat(
    LETTERS(),
    FACE,
    [x1 - 0.045, 1.95, -1.7],
    [2.6, 0.8, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("lab-grade", 96, 128, drawGrade),
    FACE,
    [x1 - 0.015, 1.55, 5.45],
    [0.22, 0.3, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("lab-exit", 96, 48, drawExit, 1.2),
    FACE,
    [x1 - 0.02, 2.75, 5.3],
    [0.36, 0.18, 1],
    [0, -Math.PI / 2, 0],
  );

  // the west wall: painted white brick, a bag shelf and a flyer board
  kit.mat(BRICK, BOX, [x0 + 0.02, 1.6, 0.4], [0.04, 3.2, 10.8]);
  for (const y of [0.9, 1.4, 1.9, 2.4]) {
    kit.mat(PLY, BOX, [x0 + 0.2, y, 1.4], [0.3, 0.03, 2.4]);
    for (let z = 0.3; z < 2.55; z += 0.2 + rnd() * 0.1) {
      if (rnd() < 0.7) {
        kit.box(
          "matte",
          "#b99a6c",
          [x0 + 0.18, y + 0.14, z],
          [0.08, 0.25, 0.15],
        );
        kit.box(
          "matte",
          ["#c8452a", "#2f6a5a", "#e8c25a", "#4a6ab0"][Math.floor(rnd() * 4)] ??
            "#c8452a",
          [x0 + 0.222, y + 0.14, z],
          [0.004, 0.12, 0.1],
        );
      } else kit.cyl("gloss", "#f2eee4", [x0 + 0.2, y + 0.06, z], 0.09, 0.1);
    }
  }
  kit.mat(PLY, BOX, [x0 + 0.03, 1.7, -2.2], [0.04, 1.0, 1.6]);
  for (let i = 0; i < 9; i++)
    kit.box(
      "matte",
      ["#f2eee4", "#e8c25a", "#d88a6a", "#7a9fc0"][i % 4] ?? "#f2eee4",
      [x0 + 0.06, 1.4 + (i % 3) * 0.3, -2.8 + Math.floor(i / 3) * 0.55],
      [0.004, 0.24, 0.17],
      [0, 0, (rnd() - 0.5) * 0.12],
    );
  kit.mat(
    sign(
      "lab-hours",
      256,
      160,
      drawNotice(
        "HOURS",
        [
          "Mon to Fri  7 to 6",
          "Sat and Sun  8 to 5",
          "Please bus your own cup",
          "Cold brew sells out. Sorry!",
        ],
        "#f4f0e4",
        "#26221e",
        "#2f6a5a",
      ),
    ),
    FACE,
    [x0 + 0.015, 1.5, 4.4],
    [0.5, 0.32, 1],
    [0, Math.PI / 2, 0],
  );
  kit.mat(
    sign("lab-qr", 160, 200, drawQr),
    FACE,
    [x0 + 0.015, 1.5, 3.7],
    [0.2, 0.25, 1],
    [0, Math.PI / 2, 0],
  );

  // the roaster: a teal drum roaster on a plinth, a hopper, a cooling tray
  // and a flue to the ceiling, with burlap sacks on a pallet beside it
  const rx = (ROASTER.x0 + ROASTER.x1) / 2 + 0.35;
  const rz = (ROASTER.z0 + ROASTER.z1) / 2 - 0.1;
  // base cabinet with its control panel, then the drum lying on it
  kit.box("matte", "#1f4a52", [rx, 0.5, rz], [1.1, 1.0, 0.95]);
  kit.box("metal", "#b8bdc2", [rx, 0.72, rz + 0.485], [0.9, 0.3, 0.03]);
  for (let i = 0; i < 4; i++)
    kit.cyl(
      "metal",
      "#e8e4d8",
      [rx - 0.3 + i * 0.2, 0.72, rz + 0.51],
      0.08,
      0.02,
      [Math.PI / 2, 0, 0],
    );
  kit.cyl("gloss", "#1f4a52", [rx, 1.42, rz], 0.84, 0.9, [Math.PI / 2, 0, 0]);
  kit.cyl("metal", "#c9cdd1", [rx, 1.42, rz + 0.46], 0.66, 0.04, [
    Math.PI / 2,
    0,
    0,
  ]);
  kit.cyl("gloss", "#17171a", [rx, 1.42, rz + 0.485], 0.26, 0.02, [
    Math.PI / 2,
    0,
    0,
  ]);
  kit.cyl("glow", "#ff8a3a", [rx, 1.42, rz + 0.5], 0.2, 0.004, [
    Math.PI / 2,
    0,
    0,
  ]);
  // the hopper on top: a neck, a bin and a funnel mouth
  kit.cyl("gloss", "#1f4a52", [rx, 1.95, rz - 0.1], 0.3, 0.3);
  kit.cyl("gloss", "#1f4a52", [rx, 2.2, rz - 0.1], 0.44, 0.3);
  kit.piece(
    "metal",
    CONE,
    "#c9cdd1",
    [rx, 2.46, rz - 0.1],
    [0.6, 0.22, 0.6],
    [Math.PI, 0, 0],
  );
  // the flue climbs the corner to the ceiling
  kit.cyl("metal", "#c9cdd1", [rx + 0.4, 2.45, rz - 0.4], 0.2, 1.9);
  kit.cyl("metal", "#c9cdd1", [rx + 0.4, H - 0.08, rz - 0.4], 0.3, 0.14);
  kit.cyl(
    "metal",
    "#b8bdc2",
    [ROASTER.x0 + 0.5, 0.85, ROASTER.z1 - 0.35],
    0.9,
    0.06,
  );
  kit.cyl(
    "matte",
    "#17171a",
    [ROASTER.x0 + 0.5, 0.8, ROASTER.z1 - 0.35],
    0.1,
    0.8,
  );
  // green coffee in burlap sacks, stenciled, on a pallet
  kit.box("matte", "#a88a5a", [x1 - 0.95, 0.07, z0 + 0.7], [1.0, 0.1, 0.8]);
  for (const [sx, sz, sy] of [
    [-0.25, -0.15, 0.27],
    [0.2, -0.15, 0.27],
    [-0.2, 0.2, 0.27],
    [0.25, 0.22, 0.27],
    [0, 0, 0.55],
  ] as const) {
    kit.piece(
      "matte",
      SPHERE,
      "#b09060",
      [x1 - 0.95 + sx, 0.12 + sy, z0 + 0.7 + sz],
      [0.46, 0.36, 0.38],
    );
    kit.box(
      "matte",
      "#3a2a1a",
      [x1 - 0.95 + sx, 0.12 + sy + 0.04, z0 + 0.7 + sz + 0.185],
      [0.2, 0.1, 0.004],
    );
  }

  contactShadows(kit, [
    ...TABLES.map(([tx, tz]) => [tx, tz, 2.0, 1.3] as const),
    [ccx, CZ + 0.4, cw + 0.8, 1.7],
    [rx, rz, 1.8, 1.6],
    [x1 - 0.4, wz, 1.2, 6.0],
  ]);

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/**
 * The sky-lit panes of the east windows: one emissive plane (unlit, so it
 * stays bright) tinted by `windowSky` for the city's hour; re-renders when
 * the daylight changes.
 */
function Panes(): JSX.Element {
  const c = new THREE.Color().setRGB(...windowSky(useDaylight()));
  return (
    <mesh position={[x1 - 0.012, 1.9, 0.7]} rotation-y={-Math.PI / 2}>
      <planeGeometry args={[8.2, 2.05]} />
      <meshBasicMaterial color={c} toneMapped={false} />
    </mesh>
  );
}

/**
 * The Poly Haven models, each instanced: chairs (facing their table), window
 * stools, table lamps, kettles, pastries on the bar, a register, plants, the
 * standing chalkboard and a wet-floor sign. Rows are [x, y, z, yaw].
 */
function Models(): JSX.Element {
  const chairs = useMemo(
    () =>
      TABLES.flatMap(([x, z]) => [
        [x - 0.75, 0, z, Math.PI / 2] as const,
        [x + 0.75, 0, z, -Math.PI / 2] as const,
      ]),
    [],
  );
  const stools = useMemo(
    () => [-1.8, -0.7, 0.4, 1.5, 2.6].map((z) => [x1 - 0.55, 0, z, 0] as const),
    [],
  );
  const mz = CZ + 0.08;
  return (
    <>
      <FoodSet
        model="painted_wooden_chair_01"
        width={0.44}
        depth={0.44}
        height={0.85}
        paint="#c9a26a"
        at={chairs}
      />
      <ModelSet
        model="metal_stool_03"
        width={0.34}
        depth={0.34}
        height={0.78}
        at={stools}
      />
      <ModelSet
        model="hanging_industrial_lamp"
        width={0.36}
        depth={0.36}
        height={0.95}
        at={TABLES.map(([x, z]) => [x, H - 1.0, z, 0] as const)}
      />
      <ModelSet
        model="vintage_electric_kettle"
        width={0.26}
        depth={0.2}
        height={0.22}
        at={[
          [0.05, BAR, mz - 0.12, 0.6],
          [1.75, BAR, mz - 0.12, -0.4],
        ]}
      />
      <FoodSet
        model="croissant"
        width={0.15}
        depth={0.09}
        height={0.05}
        at={[2.2, 2.45, 2.7].flatMap((x) => [
          [x, BAR + 0.06, mz - 0.08, 0.3] as const,
          [x + 0.2, BAR + 0.06, mz + 0.1, -0.5] as const,
        ])}
      />
      <FoodSet
        model="carrot_cake"
        width={0.16}
        depth={0.16}
        height={0.1}
        at={[
          [3.15, BAR + 0.06, mz - 0.08, 0],
          [3.35, BAR + 0.06, mz + 0.1, 0.4],
          [2.0, BAR + 0.26, mz + 0.05, 0],
        ]}
      />
      <FoodSet
        model="strawberry_chocolate_cake"
        width={0.16}
        depth={0.16}
        height={0.1}
        at={[[2.6, BAR + 0.26, mz - 0.05, 0.2]]}
      />
      <FoodSet
        model="CashRegister_01"
        width={0.36}
        depth={0.32}
        height={0.3}
        at={[[3.6, BAR + 0.02, mz - 0.12, 0.2]]}
      />
      <FoodSet
        model="potted_plant_04"
        width={0.5}
        depth={0.5}
        height={1.1}
        at={[
          [x0 + 0.6, 0, z1 - 0.7, 0],
          [-6.2, 0, -4.7, 0.5],
        ]}
      />
      <FoodSet
        model="standing_chalkboard_01"
        width={0.6}
        depth={0.5}
        height={0.95}
        at={[[-1.2, 0, 5.1, 0.25]]}
      />
      <FoodSet
        model="WetFloorSign_01"
        width={0.3}
        depth={0.2}
        height={0.6}
        at={[[1.6, 0, 4.9, 0.4]]}
      />
    </>
  );
}

/** The Meshy roaster on the back counter, behind the service line (optional
 * decor, so a failed load leaves the counter bare). Metal is lowered: the
 * room's light has little for it to reflect and it would render near black. */
function CounterRoaster(): JSX.Element {
  const [x, z] = COUNTER_ROASTER.at;
  return (
    <AssetSlot>
      <Prop
        model="espresso-lab-celestial-roaster"
        dir={meshyDir("espresso-lab-celestial-roaster")}
        position={[x, BACK_COUNTER.top, z]}
        metalness={0.3}
        {...COUNTER_ROASTER.fit}
      />
    </AssetSlot>
  );
}

/**
 * Espresso Lab on Gallery Row: a bright third-wave roaster cafe, white
 * plaster and plywood under painted ducts, a three-group machine and a
 * pour-over bar, a slate menu of the drinks, bags of beans on the shelves, a
 * roaster in the corner (plus a Meshy roaster on the back counter) and a
 * window bar onto the street. Rafi pulls shots; the player can take a shift
 * from the barista panel.
 */
export function EspressoLab({ onPick }: { onPick: PickHandler }): JSX.Element {
  const group = useMemo(buildKit, []);
  useEffect(() => () => disposeGroup(group), [group]);
  return (
    <Hall spec={SHELL} onPick={onPick}>
      <primitive object={group} />
      <Panes />
      <Models />
      <CounterRoaster />
      <NeonText
        text="espresso lab"
        color="#ffd166"
        font={SCRIPT}
        width={2.2}
        k={2}
        position={[1.9, 3.1, z0 + 0.05]}
      />
      <TalkingNpc
        name="Rafi"
        role="server"
        look={BARISTA_LOOK}
        mood="idle"
        at={[BARISTA[0], 0, BARISTA[1]]}
        rot={0}
        seed={511}
        greet
        context={{ venue: "espresso-lab", neighborhood: "arts-district" }}
      />
      <group position={[1.6, 0, 3.6]} rotation-y={-2.6}>
        <CrowdFigure look={REGULAR} move="chatting" seed={512} />
      </group>
    </Hall>
  );
}
