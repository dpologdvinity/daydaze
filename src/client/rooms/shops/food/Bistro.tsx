// Bistro Rue Vert, built after a West Village brasserie: a 3.5 m room on a
// black-and-white hexagon tile floor, oxblood walls over a cream wainscot, a
// pressed-tin ceiling, a 6 m zinc bar under opal globe pendants with a framed
// mirror and glass shelves behind it, oxblood leather banquettes under
// brass-framed mirrors with globe sconces, marble-top tables with candles and
// paper runners, bentwood-style chairs and a chalkboard of the day. The wine
// bottles on the back-bar shelves exist only behind ADULT_OK (src/client/
// adult.ts); the all-ages room shows soda-colored bottles in their place.
// The plan is the standard food shell (src/game/city/buildings/walkInShells.ts)
// and the three table spots of the shared seats (src/game/seats.ts). Throws on
// render if the "bistro-rue" venue is missing from FOOD_VENUES. The shell,
// staff and lights come from ./real/RealFoodRoom.tsx. Part of the shops rooms
// (see ../README.md). Axes: +x east, +z south (the door), -z north (the back
// bar and its mirrors).

import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { FOOD_VENUES } from "../../../../game/food/venues.ts";
import { FOOD_TABLES } from "../../../../game/seats.ts";
import { ADULT_OK } from "../../../adult.ts";
import { surface } from "../../../city/worldTexture.ts";
import type { PickHandler } from "../../shared/Floor.tsx";
import { FoodSet } from "./real/FoodSet.tsx";
import {
  BOX,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  SPHERE,
  bottle,
  contactShadows,
  disposeGroup,
  napkinBox,
  seeded,
  sign,
  wallClock,
} from "./real/kit.ts";
import { RealFoodRoom, type ShellSpec } from "./real/RealFoodRoom.tsx";
import { tipJar } from "./wave2/fixtures.ts";
import { drawExit, drawGrade } from "./wave2/signs.ts";

/** The venue record (menu, staff, tables); missing means the build is broken, so the room throws. */
const VENUE = FOOD_VENUES.find((v) => v.id === "bistro-rue");
/** Floor to ceiling, in meters. */
const H = 3.5;
/** Palette: oxblood walls and leather, bar green, brass trim, dark wood. */
const OXBLOOD = "#6e2226";
const GREEN = "#27483a";
const BRASS = "#c9a24a";
const WOOD = "#2a1a12";
/** The bar top's height in meters, and its zinc color. */
const BAR = 1.05;
const ZINC = "#aab0b2";

/** Settings for the shared `RealFoodRoom` shell: hex-tile floor, oxblood walls over a cream wainscot, two warm point lights. */
const SHELL: ShellSpec = {
  room: "bistro",
  height: H,
  // black-and-white hex tile: public/textures/hex_tile_bw (compose-hex-floor.ts)
  floor: {
    id: "hex_tile_bw",
    scale: 1.1,
    color: "#e2dccf",
    roughness: 0.4,
    mirror: 0.1,
    mix: 0.7,
  },
  // oxblood plaster above a cream wainscot
  wall: { id: "painted_plaster_wall", scale: 0.5, color: "#8a3a3a" },
  wainscot: {
    id: "painted_plaster_wall",
    scale: 0.5,
    color: "#efe4c8",
    height: 1.1,
  },
  base: "#2a1a12",
  ceiling: { kind: "plaster", color: "#e6dabd" },
  // warm bounce off the oxblood, a darker floor fill
  fill: { sky: "#f4c898", ground: "#5a3a30", intensity: 0.8 },
  lights: [
    // the globes and chandeliers, 2400 K
    { position: [0, 3.0, 1.6], color: "#ffb774", intensity: 14, distance: 10 },
    // the bar's own light
    { position: [0, 2.3, -0.9], color: "#ffc58a", intensity: 5, distance: 5 },
  ],
  background: "#1a0f0c",
};

/** A mirror: polished silver the room's environment shows in (shared, never disposed). */
const MIRROR = new THREE.MeshStandardMaterial({
  color: "#d4dde0",
  metalness: 1,
  roughness: 0.08,
  envMapIntensity: 3,
  emissive: "#2c3032",
});

/** Pressed tin: a grid of embossed cream squares, drawn once for the ceiling. */
function drawTin(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#e4d8ba";
  ctx.fillRect(0, 0, w, h);
  const cell = 64;
  for (let y = 0; y < h; y += cell)
    for (let x = 0; x < w; x += cell) {
      ctx.fillStyle = "rgba(255,248,230,0.55)";
      ctx.fillRect(x + 3, y + 3, cell - 6, 3);
      ctx.fillRect(x + 3, y + 3, 3, cell - 6);
      ctx.fillStyle = "rgba(90,70,40,0.35)";
      ctx.fillRect(x + 3, y + cell - 6, cell - 6, 3);
      ctx.fillRect(x + cell - 6, y + 3, 3, cell - 6);
      // an embossed rosette in each square
      ctx.strokeStyle = "rgba(110,86,50,0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + cell / 2, y + cell / 2, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + cell / 2, y + cell / 2, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
}

/** The chalkboard of the day. */
function drawChalk(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#222a26";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  for (let i = 0; i < 40; i++) ctx.fillRect((i * 97) % w, (i * 61) % h, 120, 2);
  ctx.fillStyle = "#f3efe2";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.11}px ${HAND}`;
  ctx.fillText("aujourd'hui", w / 2, h * 0.1);
  ctx.strokeStyle = "#f3efe2";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.2, h * 0.17);
  ctx.lineTo(w * 0.8, h * 0.17);
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.font = `700 ${h * 0.075}px ${HAND}`;
  const lines: readonly (readonly [string, string])[] = [
    ["Soupe à l'oignon", "12"],
    ["Moules frites", "24"],
    ["Coq au vin, plat du jour", "26"],
    ["Steak frites", "32"],
    ["Croque monsieur", "16"],
    ["Tarte tatin", "11"],
  ];
  lines.forEach(([name, price], i) => {
    const y = h * (0.28 + i * 0.105);
    ctx.fillStyle = i === 2 ? "#f4d98a" : "#f3efe2";
    ctx.fillText(name, w * 0.07, y, w * 0.74);
    ctx.textAlign = "right";
    ctx.fillText(price, w * 0.93, y);
    ctx.textAlign = "left";
  });
  ctx.fillStyle = "#f2a8a0";
  ctx.font = `700 ${h * 0.065}px ${HAND}`;
  ctx.fillText("citron pressé 6  ·  café crème 5", w * 0.07, h * 0.95);
}

/** The dessert card, framed by the bar. */
function drawDesserts(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f3ead2";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = OXBLOOD;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = OXBLOOD;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.09}px ${PRINT}`;
  ctx.fillText("DESSERTS", w / 2, h * 0.12);
  ctx.fillStyle = "#2a1a12";
  ctx.font = `600 ${h * 0.065}px ${HAND}`;
  [
    "Crème brûlée ......... 9",
    "Profiteroles .......... 10",
    "Mousse au chocolat . 8",
    "Île flottante ........... 9",
  ].forEach((t, i) => ctx.fillText(t, w / 2, h * (0.3 + i * 0.15), w * 0.86));
}

/** The brass plaque by the stairs. */
function drawPlaque(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#b8923e";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#7a5a1e";
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.fillStyle = "#3a2810";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.4}px ${PRINT}`;
  ctx.fillText("TOILETTES", w / 2, h * 0.52, w * 0.9);
}

/** A newspaper masthead on the rack. */
function drawPaper(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#e6e0cc";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1c1a16";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `800 ${h * 0.13}px ${PRINT}`;
  ctx.fillText("LE PETIT JOUR", w / 2, h * 0.04, w * 0.9);
  ctx.fillRect(w * 0.06, h * 0.2, w * 0.88, 3);
  for (let i = 0; i < 11; i++)
    ctx.fillRect(w * 0.08, h * (0.27 + i * 0.065), w * (i % 3 ? 0.5 : 0.82), 3);
  ctx.fillStyle = "#9a948a";
  ctx.fillRect(w * 0.62, h * 0.27, w * 0.3, h * 0.25);
}

/** A brass wall sconce with an opal globe, its backplate on the wall at `x`. */
function sconce(
  kit: Kit,
  [x, y, z]: readonly [number, number, number],
  dir: 1 | -1,
) {
  kit.box("metal", BRASS, [x - dir * 0.02, y, z], [0.03, 0.2, 0.1]);
  kit.box("metal", BRASS, [x + dir * 0.06, y - 0.02, z], [0.14, 0.025, 0.025]);
  kit.cyl("metal", BRASS, [x + dir * 0.13, y - 0.04, z], 0.07, 0.03);
  kit.sphere(
    "glow",
    new THREE.Color("#fff0d0").multiplyScalar(1.6),
    [x + dir * 0.13, y + 0.06, z],
    [0.16, 0.16, 0.16],
  );
}

/** A globe pendant: a brass cord and cap over a glowing opal globe. */
function globe(kit: Kit, [x, z]: readonly [number, number], drop: number) {
  kit.cyl("metal", BRASS, [x, H - drop / 2, z], 0.012, drop);
  kit.cyl("metal", BRASS, [x, H - drop - 0.02, z], 0.07, 0.05);
  kit.sphere(
    "glow",
    new THREE.Color("#fff0d4").multiplyScalar(1.3),
    [x, H - drop - 0.17, z],
    [0.22, 0.22, 0.22],
  );
}

/** A banquette run along a side wall: base, leather seat, tufted back. */
function banquette(kit: Kit, side: -1 | 1, z0: number, z1: number) {
  const len = z1 - z0;
  const zc = (z0 + z1) / 2;
  const x = side * 3.8;
  kit.box("matte", WOOD, [x, 0.2, zc], [0.52, 0.4, len]);
  kit.box(
    "gloss",
    OXBLOOD,
    [x - side * 0.01, 0.46, zc],
    [0.5, 0.1, len - 0.04],
  );
  kit.box("gloss", OXBLOOD, [side * 4.0, 0.78, zc], [0.12, 0.62, len - 0.04]);
  // tufting: vertical seams and a diamond of buttons between them
  for (let z = z0 + 0.4; z < z1 - 0.2; z += 0.45) {
    kit.box("matte", "#3a1216", [side * 3.935, 0.78, z], [0.006, 0.6, 0.012]);
    for (const y of [0.6, 0.76, 0.92])
      kit.sphere(
        "metal",
        BRASS,
        [side * 3.93, y, z + 0.22],
        [0.025, 0.025, 0.025],
      );
  }
  kit.box("metal", BRASS, [side * 3.94, 1.1, zc], [0.03, 0.03, len]);
}

/**
 * The bistro's static fit-out, merged per material: tin ceiling, bar, back
 * bars with mirrors, banquettes, tables, wall signs and the umbrella stand.
 * `adult` is ADULT_OK: when false the back-bar shelves get soda-colored
 * bottles; when true they are left bare here and `Fitout` places the wine
 * bottle model instead. Nothing in it takes clicks. The caller disposes it.
 */
function buildKit(adult: boolean): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(381);
  const marble = surface("terrazzo_light", {
    scale: 1.6,
    color: "#efe8da",
    roughness: 0.25,
  });
  const mahogany = surface("dark_wood", {
    scale: 1.2,
    color: "#8a6a58",
    roughness: 0.45,
  });
  const tinMat = sign("bistro-tin", 1024, 960, drawTin);

  // ---- pressed-tin ceiling, a hair under the plaster
  kit.mat(tinMat, DOWN, [0, H - 0.01, 1.65], [8.2, 1, 7.5]);
  // a plaster cornice round the room
  kit.box("matte", "#efe4c8", [0, H - 0.07, -2.04], [8.2, 0.14, 0.1]);
  for (const s of [-1, 1])
    kit.box("matte", "#efe4c8", [s * 4.04, H - 0.07, 1.65], [0.1, 0.14, 7.5]);

  // ---- the bar: green paneled front, mahogany plinth, zinc top, brass rail
  kit.box("matte", GREEN, [0, 0.52, -0.84], [6.2, 1.04, 0.6]);
  for (let i = 0; i < 7; i++) {
    const x = -2.6 + i * 0.866;
    kit.box("matte", "#1d362b", [x, 0.55, -0.535], [0.72, 0.78, 0.02]);
    kit.box("metal", BRASS, [x, 0.95, -0.52], [0.74, 0.012, 0.012]);
    kit.box("metal", BRASS, [x, 0.15, -0.52], [0.74, 0.012, 0.012]);
  }
  kit.mat(mahogany, BOX, [0, 0.06, -0.52], [6.3, 0.12, 0.08]);
  kit.piece("metal", BOX, ZINC, [0, BAR - 0.02, -0.82], [6.4, 0.04, 0.72]);
  kit.cyl("metal", "#c4c8ca", [0, BAR - 0.02, -0.455], 0.05, 6.4, [
    0,
    0,
    Math.PI / 2,
  ]);
  kit.cyl("metal", BRASS, [0, 0.22, -0.4], 0.045, 6.0, [0, 0, Math.PI / 2]);
  for (const x of [-3.0, -1.5, 0, 1.5, 3.0])
    kit.cyl("metal", BRASS, [x, 0.12, -0.4], 0.03, 0.2);

  // ---- the back bar: two marble-topped counters and a framed mirror each
  for (const s of [-1, 1]) {
    const cx = s * 2.25;
    kit.box("matte", WOOD, [cx, 0.45, -1.9], [3.0, 0.9, 0.3]);
    kit.mat(marble, BOX, [cx, 0.92, -1.9], [3.1, 0.04, 0.34]);
    // doors on the counter's face
    for (let i = 0; i < 4; i++)
      kit.box(
        "matte",
        "#3a2418",
        [cx - 1.1 + i * 0.73, 0.45, -1.745],
        [0.62, 0.7, 0.02],
      );
    // the mirror, framed in dark wood with brass trim
    kit.box("matte", WOOD, [cx, 1.95, -2.07], [3.1, 1.9, 0.03]);
    kit.mat(MIRROR, BOX, [cx, 1.95, -2.05], [2.9, 1.7, 0.01]);
    kit.box("metal", BRASS, [cx, 2.82, -2.04], [3.0, 0.02, 0.02]);
    for (const y of [1.55, 1.98])
      kit.mat(GLASS, BOX, [cx, y, -1.99], [2.8, 0.015, 0.16]);
    // the cornice over it
    kit.box("matte", WOOD, [cx, 2.98, -2.03], [3.2, 0.12, 0.12]);
    for (let i = 0; i < 18; i++)
      kit.box(
        "matte",
        "#3a2418",
        [cx - 1.45 + i * 0.17, 2.89, -1.97],
        [0.07, 0.06, 0.05],
      );
  }
  // glasses: tumblers always; the shelf stock follows (all ages) or is the
  // wine model added by Fitout (ADULT_OK)
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      kit.cyl(
        "gloss",
        "#d2e2e0",
        [s * 2.25 - 1.25 + i * 0.16, 1.6, -1.99],
        0.065,
        0.1,
      );
      kit.cyl(
        "gloss",
        "#d2e2e0",
        [s * 2.25 - 1.25 + i * 0.16, 2.03, -1.99],
        0.065,
        0.1,
      );
    }
  if (!adult) {
    // all-ages stock: soda-colored bottles on both shelves of each back bar
    const SODA = [
      "#3f8f78",
      "#c98a3a",
      "#cfe0e0",
      "#b8483a",
      "#3f6a9a",
      "#cfe0e0",
    ];
    for (const s of [-1, 1])
      SODA.forEach((c, i) => {
        bottle(
          kit,
          [s * 2.25 - 1.25 + i * 0.22, 1.565, -1.99],
          c,
          "#d8d8d8",
          0.26,
          0.07,
        );
        bottle(
          kit,
          [s * 2.25 - 1.2 + i * 0.22, 2.0, -1.99],
          SODA[(i + 2) % 6] ?? c,
          "#b9a05a",
          0.24,
          0.07,
        );
      });
  }
  // the espresso machine, the grinder and a tart under glass
  kit.box("metal", "#c9ccce", [2.6, 1.13, -1.9], [0.75, 0.38, 0.42]);
  kit.cyl("metal", "#b87b4a", [2.6, 1.42, -1.9], 0.34, 0.2);
  kit.box("matte", "#1c1a18", [2.6, 0.97, -1.7], [0.7, 0.05, 0.05]);
  for (const dx of [-0.2, 0.2]) {
    kit.cyl("metal", "#2a2a2a", [2.6 + dx, 1.02, -1.74], 0.07, 0.06);
    kit.box("matte", "#1c1a18", [2.6 + dx, 1.0, -1.66], [0.03, 0.03, 0.12]);
  }
  kit.cyl("gloss", "#f2eee4", [2.9, 1.16, -1.8], 0.06, 0.04);
  kit.box("metal", "#b9bdc0", [1.7, 1.05, -1.9], [0.22, 0.28, 0.22]);
  kit.cyl("gloss", "#cfd6d4", [1.7, 1.24, -1.9], 0.14, 0.12);
  kit.cyl("metal", "#c9ccce", [-2.0, 0.99, -1.9], 0.3, 0.07);
  kit.cyl("gloss", "#c88a46", [-2.0, 1.05, -1.9], 0.26, 0.04);
  kit.mat(GLASS, SPHERE, [-2.0, 1.1, -1.9], [0.3, 0.26, 0.3]);

  // ---- on the bar: baguettes, carafes, cloche, menu, tip saucer, napkins
  kit.cyl("matte", "#8a5a2a", [2.5, BAR + 0.09, -0.85], 0.28, 0.18);
  for (const [dx, rz] of [
    [-0.07, -0.18],
    [0, 0.04],
    [0.07, 0.2],
  ] as const)
    kit.cyl("gloss", "#d8a050", [2.5 + dx, BAR + 0.32, -0.85], 0.07, 0.5, [
      0.1,
      0,
      rz,
    ]);
  for (const x of [-1.8, -0.3, 1.0]) {
    kit.cyl("gloss", "#d8ecee", [x, BAR + 0.1, -0.78], 0.11, 0.2);
    kit.cyl("gloss", "#d8ecee", [x, BAR + 0.23, -0.78], 0.05, 0.08);
    kit.cyl("gloss", "#cfe3e2", [x + 0.18, BAR + 0.05, -0.78], 0.07, 0.1);
  }
  kit.cyl("metal", "#c9ccce", [-0.9, BAR + 0.03, -0.9], 0.34, 0.04);
  kit.cyl("gloss", "#d8a85a", [-0.9, BAR + 0.08, -0.9], 0.28, 0.05);
  kit.mat(GLASS, SPHERE, [-0.9, BAR + 0.12, -0.9], [0.34, 0.26, 0.34]);
  napkinBox(kit, [0.4, BAR, -0.7]);
  napkinBox(kit, [-2.4, BAR, -0.7]);
  tipJar(kit, [1.75, BAR, -0.72]);
  kit.mat(
    sign("bistro-desserts", 300, 400, drawDesserts),
    FACE,
    [-1.35, BAR + 0.16, -0.62],
    [0.18, 0.24, 1],
    [-0.2, 0.15, 0],
  );
  // the pendant globes over the bar, and sconces flanking each mirror
  for (const x of [-2.25, -0.75, 0.75, 2.25]) globe(kit, [x, -0.7], 1.0);
  for (const x of [-3.7, -0.8, 0.8, 3.7]) sconce(kit, [x, 2.2, -2.04], 1);

  // ---- the banquettes and their mirrors on both side walls
  for (const s of [-1, 1] as const) {
    banquette(kit, s, 0.55, 3.0);
    kit.box("matte", WOOD, [s * 4.06, 1.82, 1.775], [0.03, 1.4, 2.5]);
    kit.mat(MIRROR, BOX, [s * 4.045, 1.82, 1.775], [0.01, 1.3, 2.4]);
    for (const z of [1.2, 2.35])
      kit.box("metal", BRASS, [s * 4.035, 1.82, z], [0.015, 1.3, 0.025]);
    for (const z of [0.85, 1.775, 2.7])
      sconce(kit, [s * 4.06, 2.4, z], s === -1 ? 1 : -1);
  }
  // marble two-tops in front of the banquettes
  const SIDE: readonly (readonly [number, number])[] = [
    [-3.0, 1.2],
    [-3.0, 2.3],
    [3.0, 1.2],
    [3.0, 2.3],
  ];

  // ---- tables: marble top, cast-iron pedestal, a paper runner, a candle
  const tables = [...FOOD_TABLES, ...SIDE];
  for (const [x, z] of tables) {
    kit.mat(marble, BOX, [x, 0.745, z], [0.7, 0.03, 0.7]);
    kit.box("matte", "#1c1a18", [x, 0.72, z], [0.72, 0.025, 0.72]);
    kit.cyl("matte", "#1c1a18", [x, 0.36, z], 0.07, 0.7);
    kit.cyl("matte", "#1c1a18", [x, 0.02, z], 0.42, 0.04);
    kit.box("matte", "#f4efe2", [x, 0.763, z], [0.56, 0.004, 0.3]);
    for (const dz of [-0.2, 0.2])
      kit.box("matte", "#f8f4ea", [x + 0.05, 0.78, z + dz], [0.14, 0.03, 0.12]);
    // a candle in a glass, a bud vase and the shakers
    kit.cyl("gloss", "#e6d4a8", [x - 0.1, 0.785, z], 0.06, 0.05);
    kit.sphere(
      "glow",
      new THREE.Color("#ffc060").multiplyScalar(2.4),
      [x - 0.1, 0.83, z],
      [0.025, 0.04, 0.025],
    );
    kit.cyl("gloss", "#cfe0dc", [x + 0.2, 0.81, z + 0.05], 0.035, 0.1);
    kit.cyl("matte", "#4a7a3a", [x + 0.2, 0.9, z + 0.05], 0.006, 0.12);
    kit.sphere(
      "matte",
      rnd() > 0.5 ? "#e8e2d0" : "#c8505a",
      [x + 0.2, 0.97, z + 0.05],
      [0.045, 0.04, 0.045],
    );
    kit.cyl("gloss", "#f2eee4", [x + 0.08, 0.775, z - 0.12], 0.025, 0.035);
    kit.cyl("gloss", "#f2eee4", [x + 0.12, 0.775, z - 0.12], 0.025, 0.035);
    // water tumblers
    for (const dz of [-0.24, 0.24])
      kit.cyl("gloss", "#d4e4e2", [x - 0.2, 0.805, z + dz], 0.06, 0.09);
  }

  // ---- the right wall: the chalkboard of the day, a brass menu holder
  kit.box("matte", WOOD, [4.06, 1.65, 4.2], [0.04, 0.96, 1.16]);
  kit.mat(
    sign("bistro-chalk", 640, 520, drawChalk),
    FACE,
    [4.035, 1.65, 4.2],
    [1.08, 0.88, 1],
    [0, -Math.PI / 2, 0],
  );
  // ---- the left wall: toilettes plaque, a coat rail, newspapers on rods
  kit.mat(
    sign("bistro-wc", 300, 70, drawPlaque),
    FACE,
    [-4.04, 2.1, 4.9],
    [0.36, 0.085, 1],
    [0, Math.PI / 2, 0],
  );
  kit.box("matte", WOOD, [-4.04, 1.75, 3.6], [0.05, 0.08, 1.0]);
  for (let i = 0; i < 5; i++) {
    kit.cyl("metal", BRASS, [-3.98, 1.72, 3.2 + i * 0.2], 0.03, 0.08, [
      0,
      0,
      Math.PI / 2,
    ]);
  }
  // two coats on the pegs
  kit.box("matte", "#2a2a30", [-3.96, 1.3, 3.4], [0.1, 0.8, 0.3]);
  kit.box("matte", "#6a5a48", [-3.96, 1.35, 3.8], [0.1, 0.7, 0.28]);
  kit.mat(
    sign("bistro-paper", 260, 340, drawPaper),
    FACE,
    [-4.03, 1.2, 4.35],
    [0.3, 0.4, 1],
    [0, Math.PI / 2, 0],
  );
  kit.box("matte", "#3a2a1e", [-4.045, 1.2, 4.35], [0.015, 0.44, 0.34]);
  // a clock over the pass, a grade card and the EXIT by the door
  wallClock(kit, [0, 3.0, -2.07], 0.5);
  kit.mat(
    sign("bistro-grade", 200, 270, drawGrade),
    FACE,
    [4.045, 1.5, 5.1],
    [0.28, 0.38, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("bistro-exit", 256, 96, drawExit, 1),
    FACE,
    [4.045, 2.6, 5.0],
    [0.4, 0.15, 1],
    [0, -Math.PI / 2, 0],
  );
  // an umbrella stand by the door
  kit.cyl("matte", "#2a2724", [-3.6, 0.3, 5.1], 0.26, 0.6);
  for (const dx of [-0.05, 0.03])
    kit.cyl(
      "matte",
      dx > 0 ? "#6e2226" : "#222",
      [-3.6 + dx, 0.7, 5.1],
      0.03,
      0.55,
      [0.06, 0, dx * 2],
    );

  contactShadows(kit, [
    ...tables.map(([x, z]) => [x, z, 2.0, 1.6] as const),
    ...[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map(
      (x) => [x, -0.1, 0.6, 0.6] as const,
    ),
    [-3.8, 1.75, 0.9, 2.6],
    [3.8, 1.75, 0.9, 2.6],
    [-3.6, 5.1, 0.7, 0.7],
  ]);

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/**
 * Everything the bistro adds to the shared shell: the merged kit, instanced
 * stools, chairs (table 1 has no third chair; the side two-tops get an aisle
 * chair), chandeliers, mirrors, a register, signs, and, only when ADULT_OK,
 * the wine bottles on the back-bar shelves.
 */
function Fitout(): JSX.Element {
  const group = useMemo(() => buildKit(ADULT_OK), []);
  useEffect(() => () => disposeGroup(group), [group]);
  const stools = useMemo(
    () =>
      [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((x) => [x, 0, -0.1, 0] as const),
    [],
  );
  const chairs = useMemo(
    () => [
      ...FOOD_TABLES.flatMap(([x, z], i) => [
        [x - 0.75, 0, z, Math.PI / 2] as const,
        [x + 0.75, 0, z, -Math.PI / 2] as const,
        ...(i === 1 ? [] : [[x, 0, z - 0.62, 0] as const]),
      ]),
      // the side two-tops: a chair on the aisle side, the banquette on the wall
      [-2.3, 0, 1.2, -Math.PI / 2] as const,
      [-2.3, 0, 2.3, -Math.PI / 2] as const,
      [2.3, 0, 1.2, Math.PI / 2] as const,
      [2.3, 0, 2.3, Math.PI / 2] as const,
    ],
    [],
  );
  return (
    <>
      <primitive object={group} />
      <FoodSet
        model="bar_chair_round_01_lo"
        width={0.42}
        depth={0.42}
        height={0.98}
        paint="#5a3a28"
        at={stools}
      />
      <FoodSet
        model="painted_wooden_chair_01"
        width={0.46}
        depth={0.46}
        height={0.88}
        paint="#3a2418"
        at={chairs}
      />
      <FoodSet
        model="Chandelier_01"
        width={0.8}
        depth={0.8}
        height={0.9}
        at={[
          [-1.6, 2.5, 2.4, 0],
          [1.6, 2.5, 2.4, 0],
        ]}
      />
      <FoodSet
        model="ornate_mirror_01"
        width={0.62}
        depth={0.08}
        height={1.1}
        at={[
          [-4.0, 1.0, 4.0, Math.PI / 2],
          [4.0, 1.0, 3.0, -Math.PI / 2],
        ]}
      />
      <FoodSet
        model="CashRegister_01"
        width={0.36}
        depth={0.32}
        height={0.3}
        at={[[-2.9, 1.05, -0.8, 0.3]]}
      />
      <FoodSet
        model="standing_chalkboard_01"
        width={0.6}
        depth={0.5}
        height={0.95}
        at={[[3.0, 0, 5.05, 0.2]]}
      />
      <FoodSet
        model="WetFloorSign_01"
        width={0.3}
        depth={0.2}
        height={0.6}
        at={[[-2.9, 0, 5.1, 0.4]]}
      />
      {ADULT_OK && (
        <FoodSet
          model="wine_bottles_01"
          width={0.62}
          depth={0.12}
          height={0.34}
          at={[
            [-2.9, 1.565, -1.99, 0],
            [-1.9, 1.565, -1.99, 0],
            [1.9, 1.565, -1.99, 0],
            [-2.4, 1.995, -1.99, 0],
            [2.4, 1.995, -1.99, 0],
          ]}
        />
      )}
    </>
  );
}

/**
 * Bistro Rue Vert on Park Avenue: a brasserie of zinc, oxblood leather and
 * brass, a chalkboard of the day and Élodie behind the bar. Tap her for
 * the plat du jour.
 */
export function Bistro({ onPick }: { onPick: PickHandler }): JSX.Element {
  if (!VENUE) throw new Error("Bistro Rue Vert is missing from the venues");
  return (
    <RealFoodRoom
      venue={VENUE}
      shell={SHELL}
      staff={{
        name: "Élodie",
        role: "server",
        seed: 381,
        look: {
          skin: "#f3d4c4",
          hairStyle: "waves",
          hairColor: "#1b1014",
          lips: "lips-burgundy-cherry",
          brows: "brows-sculpted-espresso",
          outfit: "blouse",
          outfitColor: "#f2e6c8",
          shadow: "#8a5a3c",
        },
      }}
      onPick={onPick}
    >
      <Fitout />
    </RealFoodRoom>
  );
}
