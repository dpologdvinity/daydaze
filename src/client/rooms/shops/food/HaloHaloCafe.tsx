// Halo-Halo Haus, Little Manila's dessert cafe, built after a Queens dessert
// shop near Roosevelt Avenue: a 2.8 m ceiling over polished light terrazzo,
// peach walls on a rattan wainscot, a painted tropical mural along the back
// wall with a pink neon name, the ice-shaving and topping station behind the
// counter, the day's Meshy desserts and hand-built parfait glasses on it,
// capiz-shell pendants, lit menu boards and rattan-style chairs at round
// terrazzo tables. The plan is the standard food shell
// (src/game/city/buildings/walkInShells.ts) and the three table spots of the
// shared seats (src/game/seats.ts). Throws on render if the "halo-halo-haus"
// venue is missing from FOOD_VENUES. The shell, staff and lights come from
// ./real/RealFoodRoom.tsx; the counter game overlay is ./HaloHaloPanel.tsx.
// Part of the shops rooms (see ../README.md). Axes: +x east, +z south (the
// door), -z north (the counters, mural and menus).

import { Suspense, useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { FOOD_VENUES } from "../../../../game/food/venues.ts";
import { FOOD_TABLES } from "../../../../game/seats.ts";
import { surface } from "../../../city/worldTexture.ts";
import { AssetBoundary } from "../../shared/AssetBoundary.tsx";
import { Dishes, type DishAt } from "../../shared/Dishes.tsx";
import type { PickHandler } from "../../shared/Floor.tsx";
import { ImagePiece } from "../../shared/ImagePiece.tsx";
import { GOLD } from "../../shared/materials.ts";
import { SCRIPT } from "../../shared/Neon.tsx";
import { FoodSet } from "./real/FoodSet.tsx";
import {
  BOX,
  CYL,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  SPHERE,
  contactShadows,
  disposeGroup,
  napkinBox,
  seeded,
  sign,
  wallClock,
} from "./real/kit.ts";
import { RealFoodRoom, type ShellSpec } from "./real/RealFoodRoom.tsx";

/** The venue record (menu, staff, tables); missing means the build is broken, so the room throws. */
const VENUE = FOOD_VENUES.find((v) => v.id === "halo-halo-haus");
/** Floor to ceiling, in meters. */
const H = 2.8;
/** The pink of the neon sign and its wash light. */
const PINK = "#ff5fa8";

/** Settings for the shared `RealFoodRoom` shell: terrazzo floor, peach walls over a rattan wainscot, two lights and the pink neon name. */
const SHELL: ShellSpec = {
  room: "halo-halo-cafe",
  height: H,
  // polished light terrazzo with brown chips
  floor: {
    id: "terrazzo_light",
    scale: 1.0,
    color: "#f2e4dc",
    roughness: 0.38,
    mirror: 0.18,
    mix: 0.35,
  },
  wall: { id: "white_stucco", scale: 0.5, color: "#f8d4c4" },
  // a rattan weave band up the lower wall
  wainscot: {
    id: "wicker_weave",
    scale: 1.2,
    color: "#ecd0a0",
    height: 0.95,
  },
  base: "#7a5a3a",
  ceiling: { kind: "plaster", color: "#f2ebe2" },
  fill: { sky: "#fff0e4", ground: "#e2c2b2", intensity: 1.2 },
  lights: [
    // 3200 K pendants
    { position: [0, 2.5, 2.1], color: "#ffe0b4", intensity: 12, distance: 12 },
    // the pink neon's wash on the counter
    { position: [0, 2.4, -0.7], color: "#ff9cc8", intensity: 2, distance: 5 },
  ],
  background: "#241a26",
  neon: { color: PINK, position: [0, 2.28, -2.03], width: 2.7 },
};

/** The eight Meshy desserts along the counter top (y 0.975, 0.7 m apart), the server behind them. */
const COUNTER: readonly DishAt[] = (
  [
    "leche-flan",
    "mango-float",
    "buko-pandan",
    "halo-halo",
    "mais-con-yelo",
    "turon",
    "mango-shake",
    "ube-halaya",
  ] as const
).map((dish, i) => ({ dish, x: -2.45 + i * 0.7, y: 0.975, z: -0.85 }));

/** What sits on each table: the Meshy halo-halo, green mango, buko pandan (one dish per `FOOD_TABLES` entry). */
const MEALS: readonly DishAt[] = (
  ["halo-halo", "green-mango", "buko-pandan"] as const
).map((dish, i) => {
  const [x, z] = FOOD_TABLES[i] ?? [0, 0];
  return { dish, x: x - 0.08, y: 0.77, z: z + 0.12 };
});

/** The layers of a halo-halo glass, bottom to top (shared by the drawn glass and the 3D parfait). */
const LAYERS = ["#7a2a22", "#4fc26a", "#f6f6f2", "#8a4fc4", "#f2c94a"];

/**
 * A drawn halo-halo glass of layers, a dome of shaved ice, an ube scoop and a
 * flan slice, standing with its base at (x, y) and scaled by `s`.
 */
function drawHaloGlass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
) {
  // a tall glass of layers, a dome of shaved ice, an ube scoop and a flan slice
  const w = s * 0.34;
  LAYERS.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(
      x - w / 2 - i * 0.5,
      y - s * (0.14 + i * 0.1) - s * 0.1,
      w + i,
      s * 0.11,
    );
  });
  ctx.fillStyle = "#f4f8fc";
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.66, w * 0.64, s * 0.2, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#7c3fb4";
  ctx.beginPath();
  ctx.arc(x - w * 0.2, y - s * 0.74, s * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2c94a";
  ctx.fillRect(x + w * 0.12, y - s * 0.78, s * 0.16, s * 0.08);
  ctx.fillStyle = "#e0304a";
  ctx.beginPath();
  ctx.arc(x + w * 0.05, y - s * 0.86, s * 0.035, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 3;
  ctx.strokeRect(x - w * 0.55, y - s * 0.66, w * 1.1, s * 0.66);
  ctx.strokeStyle = "#e8a0c0";
  ctx.lineWidth = s * 0.03;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.3, y - s * 0.7);
  ctx.lineTo(x + w * 0.5, y - s * 1.0);
  ctx.stroke();
}

/** The lit halo-halo menu board: two drawn glasses and three sizes with prices. */
function drawHaloBoard(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#fff7ec";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#e2488c";
  ctx.fillRect(0, 0, w, h * 0.17);
  ctx.fillStyle = "#fff7ec";
  ctx.font = `800 ${h * 0.11}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("HALO-HALO", w / 2, h * 0.09);
  drawHaloGlass(ctx, w * 0.27, h * 0.84, h * 0.62);
  drawHaloGlass(ctx, w * 0.5, h * 0.84, h * 0.5);
  ctx.fillStyle = "#2a1a30";
  ctx.textAlign = "left";
  ctx.font = `800 ${h * 0.075}px ${PRINT}`;
  ["Especial  $9", "Regular  $6", "Mini  $4"].forEach((t, i) =>
    ctx.fillText(t, w * 0.67, h * (0.34 + i * 0.14)),
  );
  ctx.fillStyle = "#6a4a74";
  ctx.font = `600 ${h * 0.05}px ${PRINT}`;
  ctx.fillText("ube · leche flan · langka", w * 0.1, h * 0.95);
}

/** The lit merienda (snack) board: six priced desserts on ruled lines. */
function drawMerienda(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#fff7ec";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#3a8a5a";
  ctx.fillRect(0, 0, w, h * 0.17);
  ctx.fillStyle = "#fff7ec";
  ctx.font = `800 ${h * 0.11}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("MERIENDA", w / 2, h * 0.09);
  ctx.fillStyle = "#2a1a30";
  ctx.textAlign = "left";
  ctx.font = `700 ${h * 0.078}px ${HAND}`;
  const rows: readonly (readonly [string, string])[] = [
    ["Ube halaya", "$4"],
    ["Leche flan", "$4"],
    ["Buko pandan", "$4"],
    ["Mais con yelo", "$5"],
    ["Turon, 2 pc", "$4"],
    ["Banana cue", "$3.50"],
  ];
  rows.forEach(([a, b], i) => {
    const y = h * (0.28 + i * 0.115);
    ctx.fillText(a, w * 0.08, y);
    ctx.textAlign = "right";
    ctx.fillText(b, w * 0.92, y);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(40,20,50,0.25)";
    ctx.fillRect(w * 0.08, y + h * 0.04, w * 0.84, 2);
    ctx.fillStyle = "#2a1a30";
  });
}

/** The tropical mural: big leaves, hibiscus, mangoes and pineapples on peach. */
function drawMural(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f6dccf";
  ctx.fillRect(0, 0, w, h);
  const rnd = seeded(23);
  const leaf = (x: number, y: number, len: number, rot: number, c: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -len * 0.32, len, 0);
    ctx.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0);
    ctx.fill();
    ctx.strokeStyle = "rgba(20,70,40,0.5)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.restore();
  };
  const greens = ["#3f8a52", "#58a266", "#2f7448", "#7cb872"];
  for (let i = 0; i < 46; i++)
    leaf(
      rnd() * w,
      h * (0.35 + rnd() * 0.65),
      h * (0.4 + rnd() * 0.5),
      -Math.PI / 2 + (rnd() - 0.5) * 2.2,
      greens[i % greens.length] ?? "#3f8a52",
    );
  // hibiscus
  for (let i = 0; i < 14; i++) {
    const x = rnd() * w;
    const y = h * (0.15 + rnd() * 0.6);
    ctx.fillStyle = i % 2 ? "#ff6a9a" : "#ff8a5a";
    for (let p = 0; p < 5; p++) {
      ctx.beginPath();
      ctx.ellipse(
        x + Math.cos((p / 5) * 6.283) * 16,
        y + Math.sin((p / 5) * 6.283) * 16,
        15,
        10,
        (p / 5) * 6.283,
        0,
        6.283,
      );
      ctx.fill();
    }
    ctx.fillStyle = "#ffe14a";
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, 6.283);
    ctx.fill();
  }
  // mangoes and pineapples
  for (let i = 0; i < 9; i++) {
    const x = w * (0.06 + i * 0.115) + rnd() * 30;
    const y = h * (0.62 + rnd() * 0.25);
    if (i % 3 === 0) {
      ctx.fillStyle = "#f2b030";
      ctx.beginPath();
      ctx.ellipse(x, y, 20, 28, 0.3, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = "#3f8a52";
      for (let k = -1; k <= 1; k++)
        leaf(x, y - 26, 28, -Math.PI / 2 + k * 0.5, "#3f8a52");
    } else {
      ctx.fillStyle = "#f0884a";
      ctx.beginPath();
      ctx.ellipse(x, y, 24, 20, 0, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = "#f6d070";
      ctx.beginPath();
      ctx.arc(x - 8, y - 6, 8, 0, 6.283);
      ctx.fill();
    }
  }
}

/** Capiz: pale shell panes in a grid, translucent and lit from inside. */
function drawCapiz(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#c9a06a";
  ctx.fillRect(0, 0, w, h);
  const cols = 10;
  const rows = 6;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? "#fff3e2" : "#fde6cc";
      ctx.fillRect(
        (c * w) / cols + 2,
        (r * h) / rows + 2,
        w / cols - 4,
        h / rows - 4,
      );
    }
}

/** The painted sign over the left menu: halo-halo in a brush script. */
function drawPainted(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f9f0e2";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#e2488c";
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.font = SCRIPT.replace("200px", `${h * 0.55}px`);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#7a2a5a";
  ctx.fillStyle = "#e2488c";
  ctx.strokeText("halo-halo", w / 2, h * 0.46, w * 0.86);
  ctx.fillText("halo-halo", w / 2, h * 0.46, w * 0.86);
  ctx.fillStyle = "#4a2a50";
  ctx.font = `700 ${h * 0.17}px ${HAND}`;
  ctx.fillText("mix-mix, ha! · sulit na sulit", w / 2, h * 0.86, w * 0.88);
}

/** A tapered unit cup for the to-go stack, scaled per use. */
const CUP = new THREE.CylinderGeometry(0.5, 0.4, 1, 14);

/** A parfait glass: five layers, a dome of ice, an ube scoop and a spoon. */
function parfait(kit: Kit, x: number, y: number, z: number, s = 1) {
  LAYERS.forEach((c, i) =>
    kit.cyl(
      "gloss",
      c,
      [x, y + (0.03 + i * 0.045) * s, z],
      (0.075 + i * 0.004) * s,
      0.046 * s,
    ),
  );
  kit.sphere(
    "gloss",
    "#f4f8fc",
    [x, y + 0.25 * s, z],
    [0.11 * s, 0.09 * s, 0.11 * s],
  );
  kit.sphere(
    "gloss",
    "#7c3fb4",
    [x - 0.02 * s, y + 0.3 * s, z],
    [0.05 * s, 0.05 * s, 0.05 * s],
  );
  kit.sphere(
    "gloss",
    "#e0304a",
    [x + 0.02 * s, y + 0.33 * s, z],
    [0.025 * s, 0.025 * s, 0.025 * s],
  );
  kit.cyl(
    "metal",
    "#d4d7da",
    [x + 0.04 * s, y + 0.33 * s, z],
    0.01 * s,
    0.3 * s,
    [0, 0, 0.25],
  );
  kit.mat(GLASS, CYL, [x, y + 0.13 * s, z], [0.09 * s, 0.26 * s, 0.09 * s]);
}

/**
 * The cafe's static fit-out, merged per material: the mural, customer and
 * back counters, ice shaver and topping tubs, shelves, menu boards, wall
 * prints, capiz pendants and the round tables. Nothing in it takes clicks.
 * The caller disposes it.
 */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(309);
  const steel = "#c6cacd";
  const rattan = surface("wicker_weave", { scale: 1.2, color: "#ecd0a0" });
  const terrazzo = surface("terrazzo_light", {
    scale: 1.2,
    color: "#f8dde4",
    roughness: 0.4,
  });
  const warm = new THREE.Color("#ffd2a0").multiplyScalar(2);

  // ---- the mural along the back wall, over the paint
  kit.mat(
    sign("halo-mural", 2048, 384, drawMural),
    FACE,
    [0, 1.98, -2.075],
    [8.1, 1.42, 1],
  );

  // ---- customer counter: rattan front, terrazzo top
  kit.mat(rattan, BOX, [0, 0.46, -0.88], [6.4, 0.92, 0.66]);
  kit.mat(terrazzo, BOX, [0, 0.94, -0.88], [6.5, 0.04, 0.76]);
  kit.box("matte", "#4a3220", [0, 0.05, -0.56], [6.4, 0.1, 0.03]);
  // parfait glasses by the register end, a tip jar, napkins, a to-go cup stack
  for (let i = 0; i < 3; i++) parfait(kit, 2.4 + i * 0.28, 0.96, -0.62);
  kit.cyl("gloss", "#dcebe8", [-3.0, 1.03, -0.62], 0.11, 0.17);
  kit.box(
    "matte",
    "#7fae72",
    [-3.0, 1.0, -0.62],
    [0.05, 0.09, 0.03],
    [0, 0.4, 0.2],
  );
  kit.cyl("matte", "#e2488c", [-3.0, 1.125, -0.62], 0.115, 0.02);
  napkinBox(kit, [-2.7, 0.96, -0.66]);
  for (let i = 0; i < 4; i++)
    kit.piece(
      "matte",
      CUP,
      "#f4f0e6",
      [3.0, 1.06 + i * 0.03, -0.9],
      [0.1, 0.22, 0.1],
    );

  // ---- back counter: ice shaver, topping tubs, blender, syrups, spoons
  kit.box("gloss", "#f1ebe0", [0, 0.45, -1.92], [7.0, 0.9, 0.3]);
  kit.mat(terrazzo, BOX, [0, 0.92, -1.92], [7.04, 0.04, 0.34]);
  // the ice shaver: steel base, a barrel, a crank, a block of ice in the hopper
  kit.box("metal", steel, [-0.9, 1.08, -1.92], [0.34, 0.3, 0.34]);
  kit.cyl("metal", "#d9304a", [-0.9, 1.34, -1.92], 0.24, 0.24);
  kit.mat(GLASS, BOX, [-0.9, 1.56, -1.92], [0.2, 0.2, 0.2]);
  kit.box("gloss", "#dff1fb", [-0.9, 1.56, -1.92], [0.17, 0.17, 0.17]);
  kit.cyl("metal", "#2a2e32", [-0.7, 1.12, -1.92], 0.03, 0.22, [
    0,
    0,
    Math.PI / 2,
  ]);
  kit.sphere("matte", "#2a2e32", [-0.58, 1.12, -1.92], [0.06, 0.06, 0.06]);
  // nine topping tubs in a steel rail, each a different dessert
  const tubs = [
    "#8a4fc4",
    "#f2c94a",
    "#7a2a22",
    "#d9b56a",
    "#4fc26a",
    "#d63a4a",
    "#2a1a14",
    "#f0b83a",
    "#f4f4f0",
  ];
  kit.box("metal", steel, [1.55, 0.96, -1.92], [2.05, 0.04, 0.26]);
  tubs.forEach((c, i) => {
    const x = 0.62 + i * 0.225;
    kit.cyl("gloss", "#e8eaec", [x, 1.0, -1.92], 0.19, 0.1);
    kit.cyl("gloss", c, [x, 1.052, -1.92], 0.165, 0.02);
    kit.box(
      "metal",
      "#d4d7da",
      [x + 0.05, 1.1, -1.92],
      [0.01, 0.16, 0.01],
      [0, 0, 0.3],
    );
  });
  // a stack of parfait glasses and evaporated-milk cans on the left
  for (let i = 0; i < 6; i++)
    kit.mat(
      GLASS,
      CYL,
      [-2.0 + (i % 3) * 0.14, 1.07 + Math.floor(i / 3) * 0.2, -1.92],
      [0.1, 0.2, 0.1],
    );
  for (let i = 0; i < 4; i++)
    kit.cyl("gloss", "#e8e2d0", [-3.0 + i * 0.12, 1.02, -1.92], 0.08, 0.14);
  kit.cyl("matte", "#d4304a", [-3.0, 1.0, -1.92], 0.082, 0.04);
  // blenders
  for (const x of [-1.8, -1.45]) {
    kit.box("matte", "#2a2e32", [x, 1.0, -1.85], [0.2, 0.14, 0.2]);
    kit.mat(GLASS, CYL, [x, 1.2, -1.85], [0.17, 0.3, 0.17]);
  }
  // syrup and jar shelves on the back wall, and small baskets of pasalubong
  for (const y of [1.55])
    kit.mat(rattan, BOX, [-3.2, y, -2.0], [1.4, 0.04, 0.24]);
  for (let i = 0; i < 6; i++) {
    const c =
      ["#8a4fc4", "#e2488c", "#f0b83a", "#4fc26a", "#d9304a", "#f4f0e6"][i] ??
      "#8a4fc4";
    kit.cyl("gloss", c, [-3.8 + i * 0.22, 1.7, -2.0], 0.12, 0.26);
    kit.cyl("matte", "#e8e2d0", [-3.8 + i * 0.22, 1.85, -2.0], 0.125, 0.03);
  }
  for (const y of [1.55])
    kit.mat(rattan, BOX, [3.2, y, -2.0], [1.4, 0.04, 0.24]);
  for (let i = 0; i < 5; i++)
    kit.box(
      "matte",
      ["#f6d8e4", "#f4ecd0", "#d9ecd6"][i % 3] ?? "#f6d8e4",
      [2.7 + i * 0.22, 1.67, -2.0],
      [0.18, 0.2, 0.12],
    );

  // ---- lit menu boards, the painted sign and the clock
  kit.box("matte", "#4a3220", [-2.95, 2.05, -2.03], [1.48, 1.06, 0.05]);
  kit.mat(
    sign("halo-board", 720, 540, drawHaloBoard, 0.7),
    FACE,
    [-2.95, 2.05, -2.0],
    [1.4, 1.0, 1],
  );
  kit.box("matte", "#4a3220", [2.95, 2.05, -2.03], [1.48, 1.06, 0.05]);
  kit.mat(
    sign("halo-merienda", 720, 540, drawMerienda, 0.7),
    FACE,
    [2.95, 2.05, -2.0],
    [1.4, 1.0, 1],
  );
  kit.mat(
    sign("halo-painted", 900, 300, drawPainted),
    FACE,
    [0, 1.62, -2.05],
    [1.5, 0.5, 1],
  );
  wallClock(kit, [4.0, 2.4, -2.1], 0.3);

  // ---- left wall: leaf prints, a plant shelf; right wall keeps the poster
  for (let i = 0; i < 3; i++) {
    kit.box(
      "matte",
      "#7a5a3a",
      [-4.065, 1.85, 0.8 + i * 0.95],
      [0.02, 0.72, 0.62],
    );
    kit.mat(
      sign(`halo-leaf-${i}`, 300, 360, (c, w, h) => {
        c.fillStyle = "#f9f0e2";
        c.fillRect(0, 0, w, h);
        c.fillStyle = ["#3f8a52", "#58a266", "#2f7448"][i] ?? "#3f8a52";
        c.beginPath();
        c.moveTo(w * 0.5, h * 0.92);
        c.quadraticCurveTo(w * 0.05, h * 0.5, w * 0.5, h * 0.08);
        c.quadraticCurveTo(w * 0.95, h * 0.5, w * 0.5, h * 0.92);
        c.fill();
        c.strokeStyle = "#f9f0e2";
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(w * 0.5, h * 0.92);
        c.lineTo(w * 0.5, h * 0.1);
        c.stroke();
      }),
      FACE,
      [-4.05, 1.85, 0.8 + i * 0.95],
      [0.58, 0.68, 1],
      [0, Math.PI / 2, 0],
    );
  }
  kit.mat(rattan, BOX, [-3.95, 1.1, 4.2], [0.22, 0.04, 1.1]);

  // ---- capiz pendants over the counter
  const capiz = sign("halo-capiz", 256, 128, drawCapiz, 1.0);
  for (const [x, z] of [
    [-1.85, -0.9],
    [1.85, -0.9],
  ] as const) {
    kit.cyl("matte", "#4a3220", [x, 2.5, z], 0.012, 0.6);
    kit.mat(capiz, SPHERE, [x, 2.15, z], [0.36, 0.3, 0.36]);
  }
  // a warm glow strip along the top of the back wall, standing in for the
  // pendants' light on the ceiling
  kit.piece("glow", DOWN, warm, [0, H - 0.012, -1.98], [8.1, 1, 0.08]);

  // ---- round terrazzo tables: pedestal, plant, napkins, a spoon cup
  for (const [x, z] of FOOD_TABLES) {
    kit.mat(terrazzo, CYL, [x, 0.745, z], [0.8, 0.03, 0.8]);
    kit.cyl("metal", "#4a3220", [x, 0.37, z], 0.06, 0.72);
    kit.cyl("metal", "#4a3220", [x, 0.015, z], 0.42, 0.03);
    napkinBox(kit, [x + 0.24, 0.76, z - 0.2]);
    kit.cyl("gloss", "#f4f0e6", [x + 0.14, 0.8, z + 0.2], 0.06, 0.1);
    for (let k = 0; k < 3; k++)
      kit.cyl(
        "metal",
        "#d4d7da",
        [x + 0.13 + k * 0.012, 0.88, z + 0.2],
        0.008,
        0.12,
        [rnd() * 0.3, 0, rnd() * 0.3],
      );
  }
  contactShadows(kit, [
    ...FOOD_TABLES.map(([x, z]) => [x, z, 2.2, 1.8] as const),
    [0, -1.9, 8, 0.7],
  ]);

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/**
 * Everything the cafe adds to the shared shell: the merged kit, the Meshy
 * desserts on the counter and tables (`Dishes`), instanced chairs (table 1 has
 * no third chair), plants, baskets, a register and the optional house poster
 * (its load failure leaves the wall bare).
 */
function Fitout(): JSX.Element {
  const group = useMemo(buildKit, []);
  useEffect(() => () => disposeGroup(group), [group]);
  const chairs = useMemo(
    () =>
      FOOD_TABLES.flatMap(([x, z], i) => [
        [x - 0.7, 0, z, Math.PI / 2] as const,
        [x + 0.7, 0, z, -Math.PI / 2] as const,
        ...(i === 1 ? [] : [[x, 0, z - 0.6, 0] as const]),
      ]),
    [],
  );
  return (
    <>
      <primitive object={group} />
      <Dishes items={COUNTER} scale={1.35} />
      <Dishes items={MEALS} scale={1.0} />
      <FoodSet
        model="bar_chair_round_01"
        width={0.48}
        depth={0.46}
        height={0.86}
        at={chairs}
      />
      <FoodSet
        model="potted_plant_04"
        width={0.2}
        depth={0.2}
        height={0.3}
        at={FOOD_TABLES.map(([x, z]) => [x - 0.2, 0.76, z - 0.15, 0] as const)}
      />
      <FoodSet
        model="wicker_basket_02"
        width={0.24}
        depth={0.24}
        height={0.22}
        at={[
          [2.95, 1.58, -2.0, 0],
          [3.4, 1.58, -2.0, 1],
          [-3.2, 0.96, -1.9, 0],
        ]}
      />
      <FoodSet
        model="CashRegister_01"
        width={0.4}
        depth={0.36}
        height={0.34}
        at={[[-3.3, 0.96, -0.9, 0]]}
      />
      {/* the house poster on the right wall, past the counter's end */}
      <AssetBoundary>
        <Suspense fallback={null}>
          <ImagePiece
            art="dd-halo-halo-haus"
            at={[4.06, 1.85, 1.4]}
            ry={-Math.PI / 2}
            maxW={0.9}
            maxH={1.2}
            frame={GOLD}
          />
        </Suspense>
      </AssetBoundary>
    </>
  );
}

/**
 * Halo-Halo Haus, Little Manila's dessert cafe: peach walls on rattan, a
 * tropical mural, capiz-shell lamps and a counter of halo-halo, leche flan,
 * mango float and shake and more. Tap the server for a dessert.
 */
export function HaloHaloCafe({ onPick }: { onPick: PickHandler }): JSX.Element {
  if (!VENUE) throw new Error("Halo-Halo Haus is missing from the venues");
  return (
    <RealFoodRoom
      venue={VENUE}
      shell={SHELL}
      staff={{
        name: "Joy",
        role: "server",
        seed: 341,
        look: {
          skin: "#c48d68",
          hairStyle: "pigtails",
          hairColor: "#1b1014",
          lips: "lips-hot-pink-glam",
          brows: "brows-feathered-honey",
          outfit: "baby-tee-mini",
          outfitColor: "#9b5cff",
          shadow: "#d23cff",
        },
      }}
      onPick={onPick}
    >
      <Fitout />
    </RealFoodRoom>
  );
}
