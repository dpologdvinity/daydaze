// Jade Whisk Matcha, the boba and matcha cafe, built after a Flushing bubble
// tea shop: a 2.8 m ceiling with warm LED coves, pale pine floor, white walls
// with one mint accent wall, an order counter with tablet kiosks, a cup
// sealer and ready cups, a prep counter behind it with a tapioca pot, tea
// brewers and a blender, three lit photo menus, a neon sign, a tall window
// bar with metal stools, round tables on pastel chairs and pendants over the
// seats. The plan is the standard food shell
// (src/game/city/buildings/walkInShells.ts) and the three table spots of the
// shared seats (src/game/seats.ts). Throws on render if the
// "jade-whisk-matcha" venue is missing from FOOD_VENUES. The shell, staff and
// lights come from ./real/RealFoodRoom.tsx; the shift overlay is
// ./BobaPanel.tsx. Part of the shops rooms (see ../README.md). Axes: +x east,
// +z south (the door), -z north (the counters and menus); the window bar is on
// the west wall.

import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { FOOD_VENUES } from "../../../../game/food/venues.ts";
import { FOOD_TABLES } from "../../../../game/seats.ts";
import { surface } from "../../../city/worldTexture.ts";
import type { PickHandler } from "../../shared/Floor.tsx";
import { drawCup, drawDrinkBoard, type Drink } from "./real/draw.ts";
import { FoodSet } from "./real/FoodSet.tsx";
import {
  BOX,
  DOWN,
  FACE,
  HAND,
  Kit,
  PRINT,
  contactShadows,
  disposeGroup,
  napkinBox,
  seeded,
  sign,
  wallClock,
} from "./real/kit.ts";
import { RealFoodRoom, type ShellSpec } from "./real/RealFoodRoom.tsx";

/** The venue record (menu, staff, tables); missing means the build is broken, so the room throws. */
const VENUE = FOOD_VENUES.find((v) => v.id === "jade-whisk-matcha");
/** Floor to ceiling, in meters. */
const H = 2.8;
/** The mint accent used for the back wall splash and counter front. */
const MINT = "#9fd5b6";

/** Settings for the shared `RealFoodRoom` shell: pine floor, white walls, a warm LED point light, a matcha-green spill light and a neon sign. */
const SHELL: ShellSpec = {
  room: "boba-matcha",
  height: H,
  // pale pine planks, matte
  floor: {
    id: "wood_light_floor",
    scale: 0.55,
    color: "#e6d6b8",
    roughness: 0.62,
    mirror: 0.06,
    mix: 0.25,
  },
  wall: { id: "white_stucco", scale: 0.5, color: "#fffaf0" },
  base: "#d9d2c4",
  ceiling: { kind: "plaster", color: "#ece8df" },
  fill: { sky: "#fff4e0", ground: "#d8cdb6", intensity: 1.25 },
  lights: [
    // 3500 K LED
    { position: [0, 2.5, 2.2], color: "#ffe8c4", intensity: 12, distance: 12 },
    // the matcha green spill off the neon and the back wall
    {
      position: [-1.5, 2.1, -0.4],
      color: "#b8ffd8",
      intensity: 3,
      distance: 5,
    },
  ],
  background: "#1b2028",
  neon: { color: "#7dff9b", position: [-3.15, 2.46, -2.03], width: 1.55 },
};

/** Drink colors shared by the menu boards, the cups and the photo prints. */
const MATCHA = "#7fae5a";
const FOAM = "#f1ecd6";
const TARO = "#b9a2d8";
const TEA = "#c69a6b";
const MILK = "#efe2cd";
const STRAW = "#e8708a";
const MANGO = "#f4b23a";
const LYCHEE = "#f3e4d0";

/** Menu rows for the three boards: name, price (display text) and the cup's layered bands, top to bottom. */
const MATCHA_DRINKS: readonly Drink[] = [
  { name: "Iced Matcha Latte", price: "$5.75", bands: [MILK, MATCHA, FOAM] },
  { name: "Strawberry Matcha", price: "$6.75", bands: [STRAW, MILK, MATCHA] },
  { name: "Hojicha Float", price: "$6.25", bands: [TEA, "#7a4a2c", FOAM] },
  { name: "Ceremonial Hot", price: "$6.50", bands: [MATCHA, "#5f8e44", FOAM] },
];
const BOBA_DRINKS: readonly Drink[] = [
  {
    name: "Brown Sugar Pearl",
    price: "$6.25",
    bands: ["#4a2a1a", MILK, TEA],
    pearls: true,
  },
  { name: "Jasmine Milk Tea", price: "$5.50", bands: [TEA, "#d9b88e", MILK] },
  {
    name: "Taro Cloud",
    price: "$6.50",
    bands: [TARO, "#d9c9ee", FOAM],
    pearls: true,
  },
  { name: "Oolong Foam", price: "$6.75", bands: ["#b07a3a", TEA, FOAM] },
];
const FRUIT_DRINKS: readonly Drink[] = [
  {
    name: "Mango Pomelo",
    price: "$6.50",
    bands: [MANGO, "#f8d47a", "#f4ead0"],
  },
  {
    name: "Lychee Green",
    price: "$5.75",
    bands: [LYCHEE, "#cfe6b8", "#e8f2d8"],
  },
  {
    name: "Passionfruit",
    price: "$5.95",
    bands: ["#f0a42a", "#f6c85a", "#fbeab8"],
  },
  {
    name: "Peach Oolong",
    price: "$5.95",
    bands: ["#f2a27a", "#f8c9a2", "#f4e6d0"],
  },
];

/** The three lit photo-menu painters, one per drink family. */
const drawMatchaBoard = (c: CanvasRenderingContext2D, w: number, h: number) =>
  drawDrinkBoard(
    c,
    w,
    h,
    "MATCHA BAR",
    "#4f8a3a",
    MATCHA_DRINKS,
    "Whisked to order · ceremonial grade",
  );
const drawBobaBoard = (c: CanvasRenderingContext2D, w: number, h: number) =>
  drawDrinkBoard(
    c,
    w,
    h,
    "BOBA + MILK TEA",
    "#9a6a3c",
    BOBA_DRINKS,
    "Sweetness 0 · 25 · 50 · 75 · 100%",
  );
const drawFruitBoard = (c: CanvasRenderingContext2D, w: number, h: number) =>
  drawDrinkBoard(
    c,
    w,
    h,
    "FRUIT TEA",
    "#e0782a",
    FRUIT_DRINKS,
    "Add pearls · jelly · pudding  +$0.75",
  );

/** A rewards poster with a stamp card and a house rule. */
function drawStamp(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f6f1e4";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#4f8a3a";
  ctx.fillRect(0, 0, w, h * 0.18);
  ctx.fillStyle = "#fbf8f0";
  ctx.font = `800 ${h * 0.1}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("JADE CARD", w / 2, h * 0.09);
  ctx.fillStyle = "#2a2a2a";
  ctx.font = `600 ${h * 0.055}px ${PRINT}`;
  ctx.fillText("Buy 9 drinks, the 10th is on us", w / 2, h * 0.26, w * 0.9);
  for (let i = 0; i < 10; i++) {
    const cx = w * (0.2 + (i % 5) * 0.15);
    const cy = h * (0.42 + Math.floor(i / 5) * 0.16);
    ctx.strokeStyle = "#4f8a3a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.055, 0, Math.PI * 2);
    ctx.stroke();
    if (i < 6) {
      ctx.fillStyle = "#7fae5a";
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.035, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = "#2a2a2a";
  ctx.font = `700 ${h * 0.06}px ${HAND}`;
  ctx.fillText("Bring your own cup: 25 cents off", w / 2, h * 0.8, w * 0.9);
  ctx.fillText("Please, no outside drinks", w / 2, h * 0.9, w * 0.9);
}

/** A framed photo of a cup, for the window bar's wall. */
function drawPhoto(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#d9efe0");
  g.addColorStop(1, "#b4d6c2");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  drawCup(ctx, w * 0.5, h * 0.86, h * 0.6, [MILK, MATCHA, FOAM]);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `700 ${h * 0.07}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.fillText("jade whisk", w / 2, h * 0.95);
}

/** The hours card by the door. */
function drawHours(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#2a2e2c";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#f4f0e0";
  ctx.textAlign = "center";
  ctx.font = `800 ${h * 0.22}px ${PRINT}`;
  ctx.fillText("HOURS", w / 2, h * 0.28);
  ctx.font = `600 ${h * 0.15}px ${PRINT}`;
  ctx.fillText("Mon - Thu  11 - 9", w / 2, h * 0.52);
  ctx.fillText("Fri - Sun  11 - 11", w / 2, h * 0.74);
}

/** A tablet's screen: the self-order kiosk's drink grid. */
function drawKiosk(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f4f8f2";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#4f8a3a";
  ctx.fillRect(0, 0, w, h * 0.16);
  const cols = [
    "#7fae5a",
    "#c69a6b",
    "#b9a2d8",
    "#f4b23a",
    "#e8708a",
    "#9fd5b6",
  ];
  cols.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(
      w * (0.06 + (i % 3) * 0.31),
      h * (0.24 + Math.floor(i / 3) * 0.36),
      w * 0.27,
      h * 0.3,
    );
  });
}

/** The window bar's tall stools, tucked under its edge. */
// (x, y, z, yaw) rows, three stools along the window bar's length
const STOOLS = [0.5, 1.25, 2.0].map((z) => [-3.2, 0, z, 0] as const);

/** A tapered unit cup (wider at the rim), scaled per use. */
const CUP = new THREE.CylinderGeometry(0.5, 0.36, 1, 16);

/**
 * The cafe's static fit-out, merged per material: the mint accent wall,
 * order counter and kiosks, sealer, ready cups, prep counter with brewers,
 * shelves, lit menus, LED coves, window bar, rewards and hours cards and the
 * tables. Nothing in it takes clicks. The caller disposes it.
 */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(142);
  const mint = surface("subway_tiles", {
    scale: 0.9,
    color: MINT,
    roughness: 0.4,
  });
  const accent = surface("white_stucco", {
    scale: 0.5,
    color: "#a8dcc0",
    roughness: 0.92,
  });
  const wood = surface("wood_light_floor", { scale: 0.9, color: "#e0c79a" });
  const white = "#ece8df";
  const warm = new THREE.Color("#ffd9a0").multiplyScalar(1.6);

  // ---- the back wall's mint accent, with a tiled splash behind the brewers
  kit.mat(accent, BOX, [0, H / 2, -2.07], [8.2, H, 0.03]);
  kit.mat(mint, BOX, [0, 0.62, -2.05], [5.2, 0.74, 0.03]);

  // ---- order counter: mint tile front, white quartz top, kick plate
  kit.mat(mint, BOX, [0, 0.46, -0.88], [6.2, 0.92, 0.66]);
  kit.box("gloss", white, [0, 0.94, -0.88], [6.28, 0.04, 0.74]);
  kit.box("matte", "#3a4a42", [0, 0.05, -0.56], [6.2, 0.1, 0.03]);
  // tablet kiosks on stands
  for (const x of [-2.8, -2.25]) {
    kit.box("matte", "#1c1f1e", [x, 1.0, -0.85], [0.18, 0.04, 0.2]);
    kit.box("matte", "#1c1f1e", [x, 1.07, -0.9], [0.04, 0.16, 0.04]);
    kit.box(
      "matte",
      "#1c1f1e",
      [x, 1.22, -0.86],
      [0.3, 0.2, 0.025],
      [-0.25, 0, 0],
    );
    kit.mat(
      sign("boba-kiosk", 240, 160, drawKiosk, 0.8),
      FACE,
      [x, 1.22, -0.845],
      [0.27, 0.17, 1],
      [-0.25, 0, 0],
    );
  }
  // the cup sealer: a body, a tray and an arm
  kit.box("gloss", "#dcdcd6", [-1.5, 1.1, -0.88], [0.3, 0.28, 0.3]);
  kit.box("matte", "#2f3331", [-1.5, 1.27, -0.82], [0.3, 0.06, 0.2]);
  kit.cyl("matte", "#2f3331", [-1.5, 1.36, -0.8], 0.04, 0.16);
  kit.sphere(
    "glow",
    new THREE.Color("#7dff7d").multiplyScalar(2),
    [-1.4, 1.05, -0.72],
    [0.02, 0.02, 0.02],
  );
  // cup dispensers: two clear stacks
  for (const x of [-0.95, -0.7]) {
    kit.cyl("gloss", "#e6f0ee", [x, 1.14, -0.95], 0.1, 0.34);
    kit.cyl("matte", "#cfe3df", [x, 1.33, -0.95], 0.11, 0.03);
  }
  // tip jar and a napkin box at the register end
  kit.cyl("gloss", "#dcebe8", [0.25, 1.03, -0.65], 0.11, 0.17);
  kit.box(
    "matte",
    "#7fae72",
    [0.25, 1.0, -0.65],
    [0.05, 0.09, 0.03],
    [0, 0.4, 0.2],
  );
  kit.cyl("matte", "#2a2e2c", [0.25, 1.125, -0.65], 0.115, 0.02);
  napkinBox(kit, [0.6, 0.96, -0.7]);
  // ready cups at the pickup end, five flavors, lidded with straws
  const flavors = [MATCHA, TARO, TEA, STRAW, MANGO];
  for (let i = 0; i < 9; i++) {
    const x = 1.15 + (i % 5) * 0.34;
    const z = i < 5 ? -0.68 : -0.95;
    const c = flavors[(i * 3) % flavors.length] ?? MATCHA;
    kit.piece("gloss", CUP, c, [x, 1.1, z], [0.085, 0.22, 0.085]);
    kit.piece("gloss", CUP, "#e8f2f0", [x, 1.225, z], [0.092, 0.03, 0.092]);
    kit.cyl("matte", STRAW, [x + 0.01, 1.3, z], 0.012, 0.16, [0, 0, 0.12]);
  }
  // a tray of pearls in a clear lidded tub, and a bell
  kit.cyl("gloss", "#2a1a14", [3.0, 1.04, -0.7], 0.2, 0.12);
  kit.cyl("gloss", "#e6f0ee", [3.0, 1.12, -0.7], 0.21, 0.03);
  kit.cyl("metal", "#d9b24a", [2.75, 0.98, -0.62], 0.08, 0.05);

  // ---- back prep counter: cabinet, tapioca pot, brewers, blender, whisk bowl
  kit.box("gloss", white, [0, 0.45, -1.9], [4.8, 0.9, 0.3]);
  kit.box("gloss", "#cfcac0", [0, 0.92, -1.9], [4.84, 0.04, 0.34]);
  kit.cyl("metal", "#c6cacd", [-1.9, 1.12, -1.9], 0.34, 0.34);
  kit.cyl("metal", "#aeb3b8", [-1.9, 1.3, -1.9], 0.36, 0.03);
  kit.box("metal", "#aeb3b8", [-1.9, 1.38, -1.9], [0.02, 0.16, 0.02]);
  for (const x of [-1.15, -0.6]) {
    kit.cyl("metal", "#c6cacd", [x, 1.22, -1.9], 0.24, 0.6);
    kit.cyl("matte", "#2a2e2c", [x, 1.54, -1.9], 0.25, 0.05);
    kit.cyl("metal", "#aeb3b8", [x, 1.02, -1.76], 0.03, 0.08, [
      Math.PI / 2,
      0,
      0,
    ]);
  }
  kit.box("matte", "#2a2e2c", [0.3, 1.0, -1.9], [0.26, 0.14, 0.26]);
  kit.cyl("gloss", "#e6f0ee", [0.3, 1.25, -1.9], 0.2, 0.36);
  kit.cyl("matte", "#2a2e2c", [0.3, 1.45, -1.9], 0.21, 0.04);
  // the matcha station: a bowl with a whisk, tins and a sifter
  kit.cyl("gloss", "#3b5a3a", [1.2, 1.0, -1.9], 0.2, 0.1);
  kit.cyl("matte", "#c9a86a", [1.2, 1.1, -1.9], 0.04, 0.16, [0, 0, 0.2]);
  for (let i = 0; i < 3; i++) {
    kit.cyl(
      "gloss",
      ["#4f8a3a", "#6aa04a", "#9fc77a"][i] ?? MATCHA,
      [1.7 + i * 0.17, 1.03, -1.9],
      0.13,
      0.18,
    );
    kit.cyl("metal", "#d9b24a", [1.7 + i * 0.17, 1.13, -1.9], 0.135, 0.02);
  }
  // wall shelves left: jars of tapioca and tea, a row of boxed tins
  for (const y of [1.5, 1.95])
    kit.mat(wood, BOX, [-3.35, y, -2.0], [1.3, 0.04, 0.22]);
  for (let i = 0; i < 5; i++) {
    const c =
      ["#2b1408", "#4a2a12", "#7a3b1a", "#1a3d25", "#d9a6c4"][i] ?? "#2b1408";
    kit.cyl("gloss", c, [-3.85 + i * 0.25, 1.65, -2.0], 0.14, 0.26);
    kit.cyl("matte", "#d9d2c0", [-3.85 + i * 0.25, 1.8, -2.0], 0.145, 0.03);
  }
  for (let i = 0; i < 6; i++)
    kit.box(
      "matte",
      ["#4f8a3a", "#e8e0c8", "#9fd5b6"][i % 3] ?? "#e8e0c8",
      [-3.9 + i * 0.2, 2.07, -2.0],
      [0.16, 0.2, 0.14],
    );
  // a wall shelf right of the menus with stacked cups and tea tins
  for (const y of [1.55, 2.0])
    kit.mat(wood, BOX, [3.3, y, -2.0], [1.4, 0.04, 0.22]);
  for (let i = 0; i < 5; i++) {
    kit.piece(
      "matte",
      CUP,
      i % 2 ? "#e8f2f0" : "#f6f6f0",
      [2.8 + i * 0.22, 1.7, -2.0],
      [0.1, 0.25, 0.1],
    );
    kit.box(
      "matte",
      ["#9fd5b6", "#e8708a", "#f4b23a"][i % 3] ?? MINT,
      [2.78 + i * 0.22, 2.1, -2.0],
      [0.16, 0.2, 0.12],
    );
  }

  // ---- three lit photo menus across the back wall, the hours card, a clock
  const boards = [
    ["boba-matcha-b", drawMatchaBoard],
    ["boba-boba-b", drawBobaBoard],
    ["boba-fruit-b", drawFruitBoard],
  ] as const;
  boards.forEach(([key, draw], i) => {
    const x = -1.55 + i * 1.55;
    kit.box("matte", "#2a2e2c", [x, 1.95, -2.02], [1.42, 1.22, 0.05]);
    kit.mat(
      sign(key, 640, 540, draw, 0.6),
      FACE,
      [x, 1.95, -1.99],
      [1.34, 1.14, 1],
    );
  });
  wallClock(kit, [4.0, 2.4, -2.1], 0.3);

  // ---- LED coves: warm strips at the top of the walls, facing down
  kit.piece("glow", DOWN, warm, [0, H - 0.012, -1.98], [8.1, 1, 0.1]);
  kit.piece("glow", DOWN, warm, [-3.98, H - 0.012, 1.65], [0.1, 1, 7.4]);
  kit.piece("glow", DOWN, warm, [3.98, H - 0.012, 1.65], [0.1, 1, 7.4]);

  // ---- window bar on the left wall: a tall counter on brackets, prints above
  kit.mat(wood, BOX, [-3.78, 1.05, 1.25], [0.42, 0.045, 2.5]);
  for (const z of [0.2, 1.25, 2.3])
    kit.box("metal", "#2a2e2c", [-3.93, 0.9, z], [0.04, 0.3, 0.3], [0, 0, 0.5]);
  for (let i = 0; i < 3; i++) {
    const z = 0.55 + i * 0.7;
    kit.box("matte", "#f4f0e6", [-4.055, 1.8, z], [0.02, 0.5, 0.42]);
    kit.mat(
      sign("boba-photo", 300, 360, drawPhoto),
      FACE,
      [-4.04, 1.8, z],
      [0.38, 0.46, 1],
      [0, Math.PI / 2, 0],
    );
  }
  // two cups and a phone on the bar
  kit.piece("gloss", CUP, TARO, [-3.7, 1.18, 0.55], [0.085, 0.2, 0.085]);
  kit.piece("gloss", CUP, MATCHA, [-3.75, 1.18, 1.55], [0.085, 0.2, 0.085]);
  kit.box(
    "gloss",
    "#1c1f1e",
    [-3.72, 1.08, 1.15],
    [0.07, 0.01, 0.14],
    [0, 0.4, 0],
  );

  // ---- right wall: the rewards card and a lit open sign
  kit.box("matte", "#2a2e2c", [4.065, 1.75, 1.2], [0.02, 0.96, 0.7]);
  kit.mat(
    sign("boba-stamp", 400, 600, drawStamp),
    FACE,
    [4.05, 1.75, 1.2],
    [0.64, 0.9, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("boba-hours", 256, 160, drawHours),
    FACE,
    [4.05, 1.5, 4.9],
    [0.34, 0.21, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.box(
    "glow",
    new THREE.Color("#ff6a9a").multiplyScalar(2),
    [4.06, 2.15, 2.6],
    [0.02, 0.1, 0.5],
  );
  // recycling and trash by the door
  kit.box("matte", "#2f6a8a", [3.75, 0.4, 5.05], [0.38, 0.8, 0.38]);
  kit.box("matte", "#3a3f3c", [3.3, 0.4, 5.05], [0.38, 0.8, 0.38]);

  // ---- round tables on a pedestal with cups, a straw sleeve and a coaster
  for (const [x, z] of FOOD_TABLES) {
    kit.cyl("gloss", "#f1ece0", [x, 0.745, z], 0.8, 0.03);
    kit.cyl("metal", "#2f3331", [x, 0.37, z], 0.06, 0.72);
    kit.cyl("metal", "#2f3331", [x, 0.015, z], 0.42, 0.03);
    kit.piece(
      "gloss",
      CUP,
      flavors[Math.floor(rnd() * 5)] ?? MATCHA,
      [x - 0.12, 0.86, z - 0.08],
      [0.085, 0.2, 0.085],
    );
    kit.piece(
      "gloss",
      CUP,
      flavors[Math.floor(rnd() * 5)] ?? TARO,
      [x + 0.14, 0.86, z + 0.1],
      [0.085, 0.2, 0.085],
    );
    kit.box(
      "matte",
      "#f4f0e6",
      [x + 0.02, 0.765, z - 0.2],
      [0.14, 0.004, 0.1],
      [0, rnd(), 0],
    );
  }
  contactShadows(kit, [
    ...FOOD_TABLES.map(([x, z]) => [x, z, 2.2, 1.8] as const),
    [-3.7, 1.25, 1.4, 3.0],
    [-1.9, -1.9, 4.8, 0.6],
  ]);

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/**
 * Everything the cafe adds to the shared shell: the merged kit, instanced
 * chairs (table 1 has no third chair), window-bar stools, ceiling lamps and
 * potted plants.
 */
function Fitout(): JSX.Element {
  const group = useMemo(buildKit, []);
  useEffect(() => () => disposeGroup(group), [group]);
  const chairs = useMemo(
    () =>
      FOOD_TABLES.flatMap(([x, z], i) => [
        [x - 0.72, 0, z, Math.PI / 2] as const,
        [x + 0.72, 0, z, -Math.PI / 2] as const,
        ...(i === 1 ? [] : [[x, 0, z - 0.62, 0] as const]),
      ]),
    [],
  );
  return (
    <>
      <primitive object={group} />
      <FoodSet
        model="plastic_monobloc_chair_01"
        width={0.5}
        depth={0.48}
        height={0.84}
        paint="#bfe3cf"
        at={chairs}
      />
      <FoodSet
        model="metal_stool_01"
        width={0.36}
        depth={0.36}
        height={0.72}
        at={STOOLS}
      />
      <FoodSet
        model="modern_ceiling_lamp_01"
        width={0.43}
        depth={0.43}
        height={0.8}
        at={[
          [-2.5, H - 0.8, 3.4, 0],
          [2.5, H - 0.8, 3.4, 0],
          [-3.4, H - 0.8, 1.3, 0],
        ]}
      />
      <FoodSet
        model="potted_plant_04"
        width={0.2}
        depth={0.2}
        height={0.3}
        at={[
          [-3.75, 1.075, 2.2, 0],
          [3.7, 0, 5.1, 0],
        ]}
      />
    </>
  );
}

/**
 * The boba and matcha cafe: a mint-and-white bar with lit photo menus, a
 * sealer and ready cups on the counter, a window bar and a barista.
 */
export function BobaMatchaCafe({
  onPick,
}: {
  onPick: PickHandler;
}): JSX.Element {
  if (!VENUE) throw new Error("Jade Whisk Matcha is missing from the venues");
  return (
    <RealFoodRoom
      venue={VENUE}
      shell={SHELL}
      staff={{
        name: "Mei",
        role: "server",
        seed: 42,
        look: {
          skin: "#f3d4c4",
          hairStyle: "waves",
          hairColor: "#4a2a1c",
          lips: "lips-nude-pink-gloss",
          brows: "brows-feathered-honey",
          outfit: "jeans",
          outfitColor: "#3fe0d0",
          shadow: "#3fe0d0",
        },
      }}
      onPick={onPick}
    >
      <Fitout />
    </RealFoodRoom>
  );
}
