// Steam Ladle Ramen, built after an East Village ramen counter: a 2.7 m dark
// wood room on worn concrete, a 7 m lacquered-oak counter with nine stools
// facing an open kitchen (a range of stock pots under a steel hood, a noodle
// station, ticket rail, bowl shelves and noren valances), a ticket vending
// machine by the door, red paper lanterns, hand-lettered menu boards, three
// small tables and the clutter of a working shop (condiment caddies,
// chopstick holders, tip jar, delivery bags, a maneki-neko). The plan is the
// standard food shell (src/game/city/buildings/walkInShells.ts) and the three
// table spots of the shared seats (src/game/seats.ts). Throws on render if the
// "steam-ladle-ramen" venue is missing from FOOD_VENUES. The shell, staff and
// lights come from ./real/RealFoodRoom.tsx; the Ramen Rush minigame overlay is
// ./RamenPanel.tsx. Part of the shops rooms (see ../README.md). Axes: +x east,
// +z south (the door), -z north (the kitchen).

import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { FOOD_VENUES } from "../../../../game/food/venues.ts";
import { FOOD_TABLES } from "../../../../game/seats.ts";
import { surface } from "../../../city/worldTexture.ts";
import type { PickHandler } from "../../shared/Floor.tsx";
import { FoodSet } from "./real/FoodSet.tsx";
import {
  BOX,
  CONE,
  FACE,
  HAND,
  Kit,
  PRINT,
  SPHERE,
  bottle,
  contactShadows,
  disposeGroup,
  napkinBox,
  paragraph,
  seeded,
  sign,
  wallClock,
} from "./real/kit.ts";
import { RealFoodRoom, type ShellSpec } from "./real/RealFoodRoom.tsx";
import {
  bowlStack,
  chopsticks,
  lantern,
  pendant,
  steam,
  ticketRail,
  tipJar,
  tube,
} from "./wave2/fixtures.ts";
import { drawExit, drawGrade } from "./wave2/signs.ts";
import { PropsSet } from "./wave2/Sets.tsx";

/** The venue record (menu, staff, tables); missing means the build is broken, so the room throws. */
const VENUE = FOOD_VENUES.find((v) => v.id === "steam-ladle-ramen");
/** Floor to ceiling, in meters. */
const H = 2.7;
/** Brand red (lacquer, prices) and indigo (the noren cloth). */
const RED = "#b3261e";
const INDIGO = "#1f2a4a";

/** Settings for the shared `RealFoodRoom` shell: concrete floor, charred cedar walls, a dark plaster ceiling, two warm/green lights. */
const SHELL: ShellSpec = {
  room: "ramen-shop",
  height: H,
  // worn, sealed concrete: dark enough that the wood reads warm on it
  floor: {
    id: "brushed_concrete",
    scale: 0.5,
    color: "#8f877d",
    roughness: 0.7,
    mirror: 0.06,
    mix: 0.7,
  },
  // charred cedar boards, the dark wood of a Hakata shop
  wall: { id: "dark_wooden_planks", scale: 0.55, color: "#9a7a62" },
  base: "#1d1612",
  ceiling: { kind: "plaster", color: "#3a2f28" },
  // amber bounce off the wood, a dim warm floor fill
  fill: { sky: "#f2c890", ground: "#5a4332", intensity: 0.8 },
  lights: [
    // the counter's pendants, 2700 K
    { position: [0, 2.2, 0.4], color: "#ffb676", intensity: 11, distance: 9 },
    // the kitchen's fluorescent tubes, a touch green
    {
      position: [1.6, 2.3, -1.4],
      color: "#eaffe6",
      intensity: 3.5,
      distance: 4.5,
    },
  ],
  background: "#1a120d",
};

/** The x of each of the nine counter stools, spaced 0.8 m along the 7 m counter. */
const STOOLS = Array.from({ length: 9 }, (_, i) => -3.2 + i * 0.8);
/** The counter's middle line in z, and its top height, in meters. */
const COUNTER_Z = -0.82;
const TOP = 0.8;

/** The lit shop sign over the pass. */
function drawShopSign(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#24160f";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#c79a4a";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = "#f1e2c0";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${h * 0.42}px ${PRINT}`;
  ctx.fillText("STEAM LADLE RAMEN", w / 2, h * 0.4, w * 0.9);
  ctx.fillStyle = "#e0a05a";
  ctx.font = `700 ${h * 0.17}px ${HAND}`;
  ctx.fillText(
    "tonkotsu  ·  shoyu  ·  spicy miso  ·  open late",
    w / 2,
    h * 0.77,
    w * 0.88,
  );
}

/** Narrow hand-painted paper strips, one dish each, over the pass. */
function drawStrips(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#1a120d";
  ctx.fillRect(0, 0, w, h);
  const items = [
    ["SHIO", "14"],
    ["SHOYU", "14"],
    ["MISO", "15"],
    ["TONKOTSU", "15"],
    ["GYOZA", "7"],
    ["GREEN TEA", "3"],
  ] as const;
  const sw = w / items.length;
  items.forEach(([name, price], i) => {
    const x = sw * i + sw * 0.1;
    ctx.fillStyle = i % 2 ? "#efe4c6" : "#f4ecd6";
    ctx.fillRect(x, 6, sw * 0.8, h - 12);
    ctx.fillStyle = "#1c1410";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${h * 0.22}px ${HAND}`;
    ctx.fillText(name, x + sw * 0.4, h * 0.38, sw * 0.74);
    ctx.fillStyle = RED;
    ctx.font = `800 ${h * 0.3}px ${HAND}`;
    ctx.fillText(price, x + sw * 0.4, h * 0.76);
  });
}

/** The big menu board on the left wall. */
function drawMenu(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f1e6c8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, w, h * 0.17);
  ctx.fillStyle = "#f6ecd2";
  ctx.font = `800 ${h * 0.11}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("BOWLS", w / 2, h * 0.09);
  ctx.fillStyle = "#1c1410";
  ctx.textAlign = "left";
  ctx.font = `700 ${h * 0.075}px ${HAND}`;
  const lines = [
    "Tonkotsu, 12 hr pork broth ... 15",
    "Shoyu, chicken + soy ........... 14",
    "Spicy miso, ground pork ..... 15",
    "Shio yuzu, light + bright ..... 14",
    "Veggie shoyu, kombu ........... 13",
  ];
  lines.forEach((t, i) =>
    ctx.fillText(t, w * 0.06, h * (0.27 + i * 0.1), w * 0.9),
  );
  ctx.fillStyle = "#4a3a2a";
  ctx.font = `700 ${h * 0.06}px ${HAND}`;
  ctx.fillText("extra: ajitama 2  chashu 4  corn 1", w * 0.06, h * 0.8);
  ctx.fillText("kaedama (more noodles) 3", w * 0.06, h * 0.88);
  ctx.fillStyle = RED;
  ctx.fillText("no substitutions, sorry!", w * 0.06, h * 0.96);
}

/** The chalkboard of the day on the right wall. */
function drawSpecials(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#26302b";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 14;
  ctx.strokeRect(0, 0, w, h);
  ctx.fillStyle = "#f2efe4";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.13}px ${HAND}`;
  ctx.fillText("~ today ~", w / 2, h * 0.12);
  ctx.textAlign = "left";
  ctx.font = `700 ${h * 0.085}px ${HAND}`;
  ctx.fillStyle = "#f4e7a8";
  ctx.fillText("black garlic tonkotsu 17", w * 0.08, h * 0.34, w * 0.86);
  ctx.fillStyle = "#f2efe4";
  ctx.fillText("gyoza, five for 7", w * 0.08, h * 0.5, w * 0.86);
  ctx.fillText("cold soba, summer only", w * 0.08, h * 0.64, w * 0.86);
  ctx.fillStyle = "#f2a8a0";
  ctx.font = `700 ${h * 0.075}px ${HAND}`;
  ctx.fillText("gone by 9pm!", w * 0.08, h * 0.86);
}

/** The ticket machine's face: a lit screen over a grid of buttons. */
function drawMachine(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#e9dfc6";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, w, h * 0.1);
  ctx.fillStyle = "#f6ecd2";
  ctx.font = `800 ${h * 0.055}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("TICKETS HERE", w / 2, h * 0.05);
  ctx.fillStyle = "#183a2a";
  ctx.fillRect(w * 0.1, h * 0.14, w * 0.8, h * 0.14);
  ctx.fillStyle = "#9df0b4";
  ctx.font = `700 ${h * 0.05}px ${PRINT}`;
  ctx.fillText("insert cash, pick a bowl", w / 2, h * 0.21, w * 0.76);
  const names = ["TONKOTSU", "SHOYU", "MISO", "SHIO", "EGG +2", "CHASHU +4"];
  names.forEach((n, i) => {
    const bx = w * (0.1 + (i % 2) * 0.42);
    const by = h * (0.34 + Math.floor(i / 2) * 0.13);
    ctx.fillStyle = i < 4 ? "#f4f0e2" : "#f0d27a";
    ctx.fillRect(bx, by, w * 0.38, h * 0.1);
    ctx.strokeStyle = "#7a6a52";
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, w * 0.38, h * 0.1);
    ctx.fillStyle = "#1c1410";
    ctx.font = `800 ${h * 0.034}px ${PRINT}`;
    ctx.fillText(n, bx + w * 0.19, by + h * 0.05, w * 0.34);
  });
  ctx.fillStyle = "#2a2622";
  ctx.fillRect(w * 0.1, h * 0.78, w * 0.3, h * 0.05);
  ctx.fillRect(w * 0.55, h * 0.78, w * 0.3, h * 0.12);
  ctx.fillStyle = "#c9c4b4";
  ctx.font = `700 ${h * 0.028}px ${PRINT}`;
  ctx.fillText("bills", w * 0.25, h * 0.86);
  ctx.fillText("ticket", w * 0.7, h * 0.94);
}

/** The noren valance: indigo cloth in slit panels with a white ladle mark. */
function drawNoren(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  const n = 5;
  const pw = w / n;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = INDIGO;
    ctx.fillRect(i * pw + 4, 0, pw - 8, h);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    for (let y = 0; y < h; y += 5) ctx.fillRect(i * pw + 4, y, pw - 8, 1);
    ctx.fillStyle = "#e8e2d0";
    ctx.beginPath();
    ctx.arc(i * pw + pw / 2, h * 0.4, pw * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INDIGO;
    ctx.beginPath();
    ctx.arc(i * pw + pw / 2 + pw * 0.05, h * 0.36, pw * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(i * pw + pw / 2 + pw * 0.1, h * 0.36, pw * 0.2, pw * 0.05);
  }
}

/** House rules: a small printed card by the register. */
function drawRules(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f6f0e0";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1c1410";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `800 ${h * 0.13}px ${PRINT}`;
  ctx.fillText("PLEASE", w / 2, h * 0.06);
  ctx.textAlign = "left";
  ctx.font = `600 ${h * 0.085}px ${PRINT}`;
  paragraph(
    ctx,
    "One bowl each, please. Slurping is a compliment. Cash or card, tips are shared. Ask for kaedama before your bowl is empty.",
    w * 0.08,
    h * 0.26,
    w * 0.84,
    h * 0.11,
  );
}

/**
 * The ramen shop's static fit-out, merged per material: counter, stock-pot
 * range and hood, noodle station, shelves, ticket rails, back-wall sign,
 * noren, lights, counter and table settings, the ticket machine and wall
 * decor. Nothing in it takes clicks. The caller disposes it.
 */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(361);
  const steel = "#b4b8bb";
  const warm = new THREE.Color("#ffc890").multiplyScalar(2);
  const fluor = new THREE.Color("#eaffe8").multiplyScalar(1.4);
  const oak = surface("oak_wood_planks", {
    scale: 0.7,
    color: "#8a5a38",
    roughness: 0.8,
  });
  const charred = surface("dark_wooden_planks", {
    scale: 0.9,
    color: "#6a5446",
    roughness: 0.7,
  });
  const subway = surface("subway_tiles", {
    scale: 1.6,
    color: "#d4d0c4",
    roughness: 0.35,
  });
  const tabletop = surface("oak_wood_planks", {
    scale: 0.9,
    color: "#5a3a26",
    roughness: 0.5,
  });
  const steamMap = steam();

  // ---- the counter: charred apron, oak top, a red lacquer reveal under it
  kit.mat(charred, BOX, [0, 0.38, COUNTER_Z - 0.04], [7.0, 0.76, 0.5]);
  kit.mat(oak, BOX, [0, TOP - 0.02, COUNTER_Z], [7.08, 0.04, 0.64]);
  kit.box(
    "gloss",
    "#8a1e18",
    [0, TOP - 0.06, COUNTER_Z + 0.31],
    [7.0, 0.04, 0.02],
  );
  kit.box("metal", "#9d9a92", [0, 0.2, COUNTER_Z + 0.4], [6.8, 0.025, 0.025]);
  for (const x of [-3.4, -1.7, 0, 1.7, 3.4])
    kit.box("metal", "#8c8a84", [x, 0.12, COUNTER_Z + 0.4], [0.02, 0.2, 0.02]);
  // the chef's gap: kitchen-side steel work tops flank it
  kit.box("matte", "#26211d", [0, 0.8, -1.12], [7.0, 0.8, 0.06]);

  // ---- left: the stock-pot range under a steel hood, white tile behind
  kit.mat(subway, BOX, [-2.15, 0.95, -2.075], [2.5, 1.9, 0.03]);
  kit.box("metal", steel, [-2.15, 0.4, -1.75], [2.3, 0.8, 0.62]);
  kit.box("matte", "#25231f", [-2.15, 0.81, -1.75], [2.3, 0.02, 0.62]);
  for (const x of [-2.75, -2.15, -1.55])
    kit.cyl("matte", "#111", [x, 0.822, -1.75], 0.3, 0.012);
  for (const x of [-2.55, -1.75])
    kit.box("metal", "#7e8286", [x, 0.2, -1.43], [0.5, 0.3, 0.02]);
  kit.box("metal", steel, [-2.15, 2.0, -1.78], [2.5, 0.5, 0.9]);
  kit.box("matte", "#2a2c2e", [-2.15, 1.74, -1.78], [2.5, 0.03, 0.9]);
  kit.box("metal", "#a4a8ab", [-2.15, 2.5, -1.95], [0.5, 0.5, 0.5]);
  tube(kit, [-2.15, 1.725, -1.75], [2.0, 0.12], fluor);
  // steam standing over the pots: crossed soft planes
  for (const x of [-2.75, -2.15, -1.55])
    for (const yaw of [0, Math.PI / 2])
      kit.mat(steamMap, FACE, [x, 1.3, -1.75], [0.55, 0.9, 1], [0, yaw, 0]);
  // a ladle rack on the hood's front lip
  kit.box("metal", steel, [-2.15, 1.62, -1.32], [1.6, 0.015, 0.015]);
  for (const x of [-2.7, -2.4, -2.1, -1.8, -1.5]) {
    kit.cyl("metal", steel, [x, 1.5, -1.32], 0.012, 0.22);
    kit.cyl("metal", steel, [x, 1.38, -1.32], 0.07, 0.04);
  }

  // ---- right: the noodle station, prep top, fridge, bowl shelves
  kit.box("metal", steel, [2.0, 0.45, -1.5], [2.6, 0.9, 0.7]);
  kit.box("metal", "#d6d9db", [2.0, 0.915, -1.5], [2.64, 0.03, 0.74]);
  for (const x of [0.9, 1.7, 2.5])
    kit.box("matte", "#26231f", [x, 0.45, -1.14], [0.7, 0.7, 0.02]);
  // the noodle boiler: a steel tank with four wire baskets
  kit.box("metal", "#9fa4a7", [1.2, 1.01, -1.5], [0.7, 0.16, 0.5]);
  for (const dx of [-0.24, -0.08, 0.08, 0.24]) {
    kit.cyl("metal", "#cfd2d4", [1.2 + dx, 1.12, -1.5], 0.13, 0.12);
    kit.box("metal", "#cfd2d4", [1.2 + dx, 1.2, -1.34], [0.015, 0.02, 0.18]);
  }
  // the cutting board: chashu slices and a heap of scallions
  kit.box("matte", "#b88a58", [2.15, 0.945, -1.52], [0.5, 0.03, 0.34]);
  for (let i = 0; i < 6; i++)
    kit.cyl(
      "gloss",
      i % 2 ? "#c98466" : "#d6957a",
      [2.0 + i * 0.045, 0.977 + (i % 2) * 0.004, -1.5 + (i % 3) * 0.02],
      0.085,
      0.014,
      [0.1, 0, 0.3],
    );
  kit.sphere("matte", "#6f9d48", [2.38, 0.99, -1.55], [0.13, 0.06, 0.1]);
  // topping tubs: menma, nori, soft-boiled egg halves, corn
  [
    ["#c6a05a", 2.65],
    ["#1d2a20", 2.82],
    ["#f0e0a8", 2.99],
    ["#e8c64a", 3.16],
  ].forEach(([c, x]) => {
    kit.box("metal", "#bfc3c6", [Number(x), 0.955, -1.4], [0.15, 0.05, 0.2]);
    kit.box("gloss", String(c), [Number(x), 0.98, -1.4], [0.13, 0.02, 0.18]);
  });
  // bowl stacks ready by the boiler
  bowlStack(kit, [0.9, 0.93, -1.4], 7, 0.2, "#f0ece0", RED);
  bowlStack(kit, [1.7, 0.93, -1.62], 6, 0.2, "#1d1d1f", "#c79a4a");
  // a ticket spike with a few receipts, by the pass
  kit.cyl("metal", steel, [0.78, 0.97, -1.18], 0.008, 0.14);
  kit.box(
    "matte",
    "#f1eee2",
    [0.78, 0.94, -1.18],
    [0.08, 0.012, 0.06],
    [0, 0.4, 0],
  );
  // the reach-in fridge in the back right corner
  kit.box("gloss", "#e6e8e8", [3.72, 0.93, -1.7], [0.64, 1.86, 0.7]);
  kit.box("matte", "#2a2c2e", [3.72, 0.04, -1.7], [0.64, 0.08, 0.7]);
  kit.box("metal", "#9fa3a6", [3.395, 1.15, -1.5], [0.02, 0.5, 0.025]);
  kit.box("metal", "#9fa3a6", [3.395, 1.15, -1.9], [0.02, 0.5, 0.025]);
  kit.box("matte", "#b0b4b6", [3.4, 0.95, -1.7], [0.005, 1.7, 0.01]);
  // wall shelves: bowls, tins and tubs
  for (const y of [1.28, 1.66]) {
    kit.box("matte", "#4a3626", [2.05, y, -1.98], [2.5, 0.035, 0.3]);
    for (const x of [0.9, 3.2])
      kit.box("metal", "#2a2420", [x, y - 0.06, -2.04], [0.03, 0.12, 0.05]);
  }
  bowlStack(kit, [1.0, 1.295, -1.98], 5, 0.18, "#f0ece0", RED);
  bowlStack(kit, [1.3, 1.295, -1.98], 5, 0.18, "#f0ece0", RED);
  bowlStack(kit, [1.0, 1.675, -1.98], 5, 0.16, "#1d1d1f", "#c79a4a");
  for (let i = 0; i < 6; i++) {
    kit.cyl(
      "gloss",
      ["#c8a24e", "#8a2a1e", "#d8d2bc"][i % 3] ?? RED,
      [1.75 + i * 0.22, 1.37, -1.98],
      0.15,
      0.18,
    );
    kit.cyl("matte", "#b8b4a8", [1.75 + i * 0.22, 1.76, -1.98], 0.13, 0.17);
  }
  bottle(kit, [3.0, 1.3, -1.98], "#6a3a1a", "#1a1a1a", 0.3, 0.09);
  bottle(kit, [3.12, 1.3, -1.98], "#6a3a1a", "#1a1a1a", 0.3, 0.09);
  // the ticket rail over the pass, a few tickets hanging in each half
  ticketRail(kit, [-3.3, -0.8], 1.6, -1.1, rnd);
  ticketRail(kit, [0.8, 3.3], 1.6, -1.1, rnd);

  // ---- the back wall: lit shop sign, paper strips, a clock
  kit.box("matte", "#3a281c", [0, 2.12, -2.07], [2.9, 0.6, 0.05]);
  kit.mat(
    sign("ramen-sign", 1500, 300, drawShopSign, 0.25),
    FACE,
    [0, 2.12, -2.04],
    [2.8, 0.52, 1],
  );
  kit.mat(
    sign("ramen-strips", 1500, 230, drawStrips),
    FACE,
    [0, 1.45, -2.065],
    [2.0, 0.3, 1],
  );
  wallClock(kit, [3.2, 2.3, -2.07], 0.3);

  // ---- noren valances hung over both halves of the pass
  for (const x of [-2.05, 2.05]) {
    kit.box("matte", "#2a1a12", [x, 2.28, -1.08], [2.5, 0.03, 0.03]);
    kit.mat(
      sign("ramen-noren", 700, 220, drawNoren),
      FACE,
      [x, 2.0, -1.075],
      [2.5, 0.52, 1],
    );
  }

  // ---- lights: pendants over the counter, lanterns at the chef's gap
  for (const x of [-3.0, -1.5, 1.5, 3.0])
    pendant(kit, [x, -0.5], H, 0.75, 0.34, "#19130f", warm);
  for (const x of [-2.1, 2.1])
    lantern(kit, [x, 1.78, -1.0], H, 0.34, 0.42, new THREE.Color("#c8200e"));
  // exposed ducts and conduit along the ceiling
  kit.cyl("matte", "#1c1b1a", [0, 2.55, 1.6], 0.28, 8.1, [0, 0, Math.PI / 2]);
  kit.box("matte", "#262322", [0, 2.64, 3.4], [8.1, 0.025, 0.04]);
  kit.box("matte", "#262322", [0, 2.64, 0.2], [8.1, 0.025, 0.04]);
  // the lit EXIT over the door side
  kit.mat(
    sign("ramen-exit", 256, 96, drawExit, 1),
    FACE,
    [4.045, 2.4, 5.0],
    [0.4, 0.15, 1],
    [0, -Math.PI / 2, 0],
  );

  // ---- counter settings: glasses, caddies, chopsticks, napkins, menus
  for (const x of STOOLS) {
    kit.cyl(
      "gloss",
      "#cfe0e4",
      [x + 0.2, TOP + 0.05, COUNTER_Z + 0.1],
      0.065,
      0.1,
    );
  }
  [-2.8, -1.2, 0.4, 2.0].forEach((x, i) => {
    chopsticks(kit, [x, TOP, COUNTER_Z + 0.05], 6, 0);
    napkinBox(kit, [x + 0.3, TOP, COUNTER_Z - 0.12]);
    // a caddy of pepper, soy and vinegar
    kit.box(
      "matte",
      "#5a3a26",
      [x + 0.55, TOP + 0.01, COUNTER_Z + 0.08],
      [0.2, 0.02, 0.1],
    );
    bottle(
      kit,
      [x + 0.48, TOP + 0.02, COUNTER_Z + 0.08],
      "#3a1a10",
      "#c33",
      0.15,
      0.04,
    );
    bottle(
      kit,
      [x + 0.55, TOP + 0.02, COUNTER_Z + 0.08],
      "#d8c070",
      "#e8e0c0",
      0.15,
      0.04,
    );
    bottle(
      kit,
      [x + 0.62, TOP + 0.02, COUNTER_Z + 0.08],
      "#d8d0c0",
      "#2a2a2a",
      0.12,
      0.04,
    );
    if (i % 2 === 0) {
      // a garlic press and a tub of sesame
      kit.cyl(
        "gloss",
        "#e6e0cc",
        [x + 0.82, TOP + 0.05, COUNTER_Z - 0.12],
        0.09,
        0.1,
      );
      kit.box(
        "metal",
        "#bdc0c3",
        [x + 0.9, TOP + 0.015, COUNTER_Z + 0.1],
        [0.12, 0.03, 0.04],
        [0, 0.4, 0],
      );
    }
  });
  // a standing menu card
  for (const x of [-2.0, 2.6])
    kit.box(
      "matte",
      "#efe4c6",
      [x, TOP + 0.09, COUNTER_Z + 0.1],
      [0.14, 0.18, 0.012],
      [-0.25, 0.3, 0],
    );
  tipJar(kit, [3.28, TOP, COUNTER_Z - 0.18]);
  // the lucky cat by the register: body, head, ears, raised paw, a coin
  {
    const [cx, cz] = [-3.1, COUNTER_Z - 0.18];
    kit.piece(
      "gloss",
      SPHERE,
      "#f1ece0",
      [cx, TOP + 0.1, cz],
      [0.16, 0.2, 0.13],
    );
    kit.piece(
      "gloss",
      SPHERE,
      "#f1ece0",
      [cx, TOP + 0.23, cz],
      [0.15, 0.12, 0.12],
    );
    kit.piece(
      "gloss",
      CONE,
      "#f1ece0",
      [cx - 0.05, TOP + 0.31, cz],
      [0.05, 0.07, 0.05],
    );
    kit.piece(
      "gloss",
      CONE,
      "#f1ece0",
      [cx + 0.05, TOP + 0.31, cz],
      [0.05, 0.07, 0.05],
    );
    kit.box(
      "gloss",
      "#f1ece0",
      [cx - 0.1, TOP + 0.2, cz + 0.02],
      [0.04, 0.12, 0.04],
      [0, 0, 0.3],
    );
    kit.box("gloss", RED, [cx, TOP + 0.17, cz + 0.06], [0.12, 0.02, 0.03]);
    kit.cyl("metal", "#d9b24a", [cx, TOP + 0.13, cz + 0.07], 0.05, 0.008, [
      Math.PI / 2,
      0,
      0,
    ]);
  }
  // the house-rules card, propped by the lucky cat
  kit.mat(
    sign("ramen-rules", 300, 380, drawRules),
    FACE,
    [-2.7, TOP + 0.12, COUNTER_Z - 0.2],
    [0.14, 0.18, 1],
    [-0.15, 0.2, 0],
  );

  // ---- tables: dark oak tops, a chopstick box, soy, glasses, a menu
  for (const [x, z] of FOOD_TABLES) {
    kit.mat(tabletop, BOX, [x, 0.74, z], [0.84, 0.04, 0.84]);
    kit.box("matte", "#241812", [x, 0.37, z], [0.08, 0.72, 0.08]);
    kit.box("matte", "#241812", [x, 0.02, z], [0.5, 0.03, 0.06]);
    kit.box("matte", "#241812", [x, 0.02, z], [0.06, 0.03, 0.5]);
    chopsticks(kit, [x - 0.04, 0.76, z - 0.28], 5, 0);
    bottle(kit, [x + 0.22, 0.76, z - 0.3], "#3a1a10", "#c33", 0.15, 0.04);
    bottle(kit, [x + 0.3, 0.76, z - 0.3], "#d8d0c0", "#2a2a2a", 0.12, 0.04);
    napkinBox(kit, [x - 0.3, 0.76, z - 0.28]);
    for (const dx of [-0.25, 0.25])
      kit.cyl("gloss", "#cfe0e4", [x + dx, 0.81, z + 0.3], 0.065, 0.1);
  }
  // ---- a kraft-paper bag stack and a red insulated bag for deliveries
  for (let i = 0; i < 5; i++)
    kit.box(
      "matte",
      "#b98f5a",
      [-3.5, 0.15 + i * 0.012, 5.0],
      [0.26, 0.012, 0.16],
      [0, 0.1 * i, 0],
    );
  kit.box("matte", "#b98f5a", [-3.5, 0.37, 5.0], [0.26, 0.38, 0.16]);
  kit.box("gloss", "#c33527", [-3.0, 0.2, 5.05], [0.42, 0.4, 0.26]);
  kit.box("matte", "#1c1a18", [-3.0, 0.41, 5.05], [0.4, 0.02, 0.24]);
  kit.box("matte", "#e8d048", [-3.0, 0.2, 4.915], [0.3, 0.06, 0.005]);
  // an umbrella stand by the door
  kit.cyl("matte", "#2a2724", [3.7, 0.3, 5.1], 0.26, 0.6);
  for (const dx of [-0.05, 0.02, 0.07])
    kit.cyl(
      "matte",
      dx > 0 ? "#1d2f5a" : "#222",
      [3.7 + dx, 0.7, 5.1],
      0.03,
      0.55,
      [0.08, 0, dx * 1.5],
    );

  // ---- the ticket vending machine on the right wall by the door
  kit.box("gloss", RED, [3.86, 0.8, 4.6], [0.46, 1.6, 0.66]);
  kit.box("matte", "#2a2622", [3.86, 0.05, 4.6], [0.46, 0.1, 0.66]);
  kit.mat(
    sign("ramen-machine", 360, 520, drawMachine, 0.5),
    FACE,
    [3.628, 1.04, 4.6],
    [0.6, 0.86, 1],
    [0, -Math.PI / 2, 0],
  );
  // the inspection card and a framed poster on the right wall
  kit.mat(
    sign("ramen-grade", 200, 270, drawGrade),
    FACE,
    [4.045, 1.55, 3.78],
    [0.28, 0.38, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("ramen-specials", 640, 480, drawSpecials),
    FACE,
    [4.045, 1.6, 2.1],
    [1.1, 0.82, 1],
    [0, -Math.PI / 2, 0],
  );
  // ---- the left wall: the big menu board and a shelf of manga
  kit.box("matte", "#2a1a12", [-4.06, 1.65, 1.5], [0.03, 1.2, 1.0]);
  kit.mat(
    sign("ramen-menu", 600, 760, drawMenu),
    FACE,
    [-4.04, 1.65, 1.5],
    [0.92, 1.1, 1],
    [0, Math.PI / 2, 0],
  );
  kit.box("matte", "#4a3626", [-3.9, 1.1, 3.2], [0.3, 0.035, 1.1]);
  for (let i = 0; i < 16; i++)
    kit.box(
      "matte",
      ["#c8c0a8", "#a8383a", "#2f4a6a", "#d8b04a", "#e8e4d4"][i % 5] ?? "#ccc",
      [-3.9, 1.2, 2.72 + i * 0.065],
      [0.14, 0.2 + (i % 3) * 0.015, 0.05],
    );
  // a hook rail by the door (a coat hook at each of three spots)
  kit.box("matte", "#3a281c", [-4.06, 1.75, 4.55], [0.03, 0.05, 0.9]);
  for (const z of [4.25, 4.55, 4.85])
    kit.cyl("metal", "#a8a49a", [-4.0, 1.7, z], 0.02, 0.06, [
      0,
      0,
      Math.PI / 2,
    ]);

  contactShadows(kit, [
    ...FOOD_TABLES.map(([x, z]) => [x, z, 2.2, 1.8] as const),
    ...STOOLS.map((x) => [x, -0.2, 0.55, 0.55] as const),
    [-2.15, -1.75, 2.8, 1.0],
    [2.0, -1.5, 3.0, 1.0],
    [3.72, -1.7, 1.0, 1.0],
    [3.86, 4.6, 0.9, 1.0],
    [-3.3, 5.0, 1.4, 0.7],
  ]);

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/**
 * Everything the shop adds to the shared shell: the merged kit, instanced
 * stools (the counter's nine plus table seats; table 1 has no third seat), pots
 * on the range, a register, a wet-floor sign and ramen bowls on the counter
 * and tables.
 */
function Fitout(): JSX.Element {
  const group = useMemo(buildKit, []);
  useEffect(() => () => disposeGroup(group), [group]);
  const stools = useMemo(() => STOOLS.map((x) => [x, 0, -0.2, 0] as const), []);
  const chairs = useMemo(
    () =>
      FOOD_TABLES.flatMap(([x, z], i) => [
        [x - 0.75, 0, z, 0] as const,
        [x + 0.75, 0, z, 0] as const,
        ...(i === 1 ? [] : [[x, 0, z - 0.62, 0] as const]),
      ]),
    [],
  );
  const bowls = useMemo(
    () => [
      ...[-2.4, -0.4, 1.2, 2.8].map(
        (x) => [x, TOP, COUNTER_Z - 0.02, 0] as const,
      ),
      ...FOOD_TABLES.map(([x, z]) => [x + 0.05, 0.76, z + 0.05, 0.6] as const),
    ],
    [],
  );
  return (
    <>
      <primitive object={group} />
      <FoodSet
        model="wooden_stool_01"
        width={0.36}
        depth={0.36}
        height={0.5}
        paint="#6b4a34"
        at={[...stools, ...chairs]}
      />
      <FoodSet
        model="pot_enamel_01"
        width={0.5}
        depth={0.5}
        height={0.42}
        at={[-2.75, -2.15, -1.55].map((x) => [x, 0.82, -1.75, 0] as const)}
      />
      <FoodSet
        model="CashRegister_01"
        width={0.36}
        depth={0.32}
        height={0.3}
        at={[[-2.55, TOP, COUNTER_Z - 0.12, 0.2]]}
      />
      <FoodSet
        model="WetFloorSign_01"
        width={0.3}
        depth={0.2}
        height={0.6}
        at={[[3.0, 0, 5.1, 0.4]]}
      />
      <PropsSet
        model="sushi-Food_Ramen"
        width={0.34}
        depth={0.34}
        height={0.2}
        at={bowls}
      />
    </>
  );
}

/**
 * Steam Ladle Ramen, Downtown: a dark wooden counter under paper lanterns,
 * steaming stock pots behind it, and Ren at the pass. Tap her for a bowl,
 * or work the counter yourself.
 */
export function RamenShop({ onPick }: { onPick: PickHandler }): JSX.Element {
  if (!VENUE) throw new Error("Steam Ladle Ramen is missing from the venues");
  return (
    <RealFoodRoom
      venue={VENUE}
      shell={SHELL}
      staff={{
        name: "Ren",
        role: "server",
        seed: 361,
        look: {
          skin: "#e6b48e",
          hairStyle: "sleek-bob",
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
