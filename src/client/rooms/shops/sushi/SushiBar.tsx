// Belt Sushi Yard on Nightlife Row, built after a Midtown kaiten-zushi: a room
// 3 m high of gray tile, white plaster and pale wood. A 7 m counter with eight
// stools runs along a raised steel belt (its ends slide under wooden hoods, so
// plates appear and vanish like a real loop), behind a glass guard that
// separates it from the chefs' counter. Behind that: a cedar slat wall with a
// lit sign and photo menus, a refrigerated fish case, a rice station and Aiko.
// Per seat pair: a hot-water tea tap, soy, ginger, chopsticks and an order
// tablet. A color-to-price legend hangs on the wall (plates.ts). The plan is
// the standard food shell (src/game/city/buildings/walkInShells.ts). Throws on
// render if the "belt-sushi-yard" venue is missing from FOOD_VENUES. The shell
// comes from ../food/real/RealFoodRoom.tsx; the plates are ./SushiBelt.tsx and
// the minigame is ./SushiPanel.tsx. Part of the shops rooms (see ../README.md).
// Axes: +x east, +z south (the door), -z north (the chefs and back wall).

import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { FOOD_VENUES } from "../../../../game/food/venues.ts";
import { FOOD_TABLES } from "../../../../game/seats.ts";
import { surface } from "../../../city/worldTexture.ts";
import { FoodSet } from "../food/real/FoodSet.tsx";
import {
  BOX,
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
  troffer,
  wallClock,
} from "../food/real/kit.ts";
import { RealFoodRoom, type ShellSpec } from "../food/real/RealFoodRoom.tsx";
import {
  bowlStack,
  chopsticks,
  pendant,
  tipJar,
} from "../food/wave2/fixtures.ts";
import { PropsSet } from "../food/wave2/Sets.tsx";
import { drawExit, drawGrade } from "../food/wave2/signs.ts";
import type { PickHandler } from "../../shared/Floor.tsx";
import { SushiBelt } from "./SushiBelt.tsx";
import { BELT_W, BELT_Y, BELT_Z, TIERS } from "./plates.ts";

/** The venue record (menu, staff, tables); missing means the build is broken, so the room throws. */
const VENUE = FOOD_VENUES.find((v) => v.id === "belt-sushi-yard");
/** Floor to ceiling, in meters. */
const H = 3.0;
/** Brand red and navy used across the signs. */
const RED = "#b3261e";
const NAVY = "#1d3a66";
/** The counter ledge's top height in meters, and the x of each of the eight stools along it (0.9 m apart). */
const LEDGE = 0.76;
const STOOLS = Array.from({ length: 8 }, (_, i) => -3.15 + i * 0.9);

/** Settings for the shared `RealFoodRoom` shell: tile floor, plaster over oak wainscot, LED panel and warm pendant lights. */
const SHELL: ShellSpec = {
  room: "sushi-bar",
  height: H,
  // gray porcelain tile, the shop's wipe-down floor
  floor: {
    id: "floor_tiles_06",
    scale: 0.45,
    color: "#a5a9ab",
    roughness: 0.45,
    mirror: 0.14,
    mix: 0.5,
  },
  wall: { id: "white_stucco", scale: 0.5, color: "#f6f1e6" },
  // pale oak paneling up to counter height
  wainscot: {
    id: "oak_wood_planks",
    scale: 0.6,
    color: "#c8a678",
    height: 0.95,
  },
  base: "#6a5238",
  ceiling: { kind: "plaster", color: "#e9e6de" },
  fill: { sky: "#f2f5f6", ground: "#8c9193", intensity: 0.8 },
  lights: [
    // flush LED panels, 4000 K
    { position: [0, 2.7, 2.0], color: "#fff4e6", intensity: 8, distance: 11 },
    // the warm pendants over the belt
    { position: [0, 2.1, -0.7], color: "#ffcf94", intensity: 4, distance: 5 },
  ],
  background: "#141a22",
};

/** The lit "BELT SUSHI YARD" sign over the chefs' counter. */
function drawSign(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f4f0e6";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(h * 0.55, h / 2, h * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = NAVY;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${h * 0.3}px ${PRINT}`;
  ctx.fillText("BELT SUSHI YARD", h * 1.05, h * 0.4, w - h * 1.2);
  ctx.fillStyle = "#4a4a52";
  ctx.font = `700 ${h * 0.14}px ${HAND}`;
  ctx.fillText(
    "conveyor belt sushi  ·  grab a plate, any plate",
    h * 1.05,
    h * 0.74,
    w - h * 1.2,
  );
}

/** A drawn nigiri on its rice: `top` is the topping's color. */
function nigiri(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  top: string,
) {
  ctx.fillStyle = "#f6f2e6";
  ctx.beginPath();
  ctx.roundRect(x - s * 0.4, y - s * 0.12, s * 0.8, s * 0.28, s * 0.1);
  ctx.fill();
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.roundRect(x - s * 0.46, y - s * 0.26, s * 0.92, s * 0.26, s * 0.12);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.fillRect(x - s * 0.3, y - s * 0.22, s * 0.5, s * 0.04);
}

/** A lit photo menu: a titled list of dishes, each with its picture. */
function drawMenu(
  title: string,
  items: readonly (readonly [string, string, string])[],
) {
  return (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#f6f1e4";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = NAVY;
    ctx.fillRect(0, 0, w, h * 0.14);
    ctx.fillStyle = "#f6f1e4";
    ctx.font = `800 ${h * 0.09}px ${PRINT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, w / 2, h * 0.075);
    const rows = Math.ceil(items.length / 2);
    items.forEach(([name, price, color], i) => {
      const cx = w * (0.26 + (i % 2) * 0.5);
      const cy = h * (0.2 + Math.floor(i / 2) * (0.78 / rows));
      nigiri(ctx, cx, cy + h * 0.09, w * 0.2, color);
      ctx.fillStyle = "#26262c";
      ctx.font = `700 ${h * 0.055}px ${PRINT}`;
      ctx.fillText(name, cx, cy + h * 0.2, w * 0.46);
      ctx.fillStyle = RED;
      ctx.font = `800 ${h * 0.06}px ${PRINT}`;
      ctx.fillText(price, cx, cy + h * 0.265);
    });
  };
}

const drawNigiriMenu = drawMenu("NIGIRI", [
  ["Salmon", "$4", "#f08a5a"],
  ["Tuna", "$5", "#b2202c"],
  ["Shrimp", "$3", "#f4b8a0"],
  ["Tamago", "$2", "#f4d046"],
  ["Eel", "$6", "#4a2a1a"],
  ["Yellowtail", "$5", "#f4e0b0"],
]);
const drawRollMenu = drawMenu("ROLLS + SIDES", [
  ["Cucumber roll", "$2", "#5aa860"],
  ["Spicy tuna", "$5", "#d0482e"],
  ["California", "$4", "#e8b070"],
  ["Edamame", "$3", "#8fb86a"],
  ["Miso soup", "$2", "#c8a060"],
  ["Gyoza", "$4", "#d8a458"],
]);

/** What each plate color costs: five discs and their prices. */
function drawLegend(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f4efe2";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h * 0.16);
  ctx.fillStyle = "#f4efe2";
  ctx.font = `800 ${h * 0.1}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("PLATE COLORS", w / 2, h * 0.085);
  TIERS.forEach((t, i) => {
    const y = h * (0.28 + i * 0.145);
    ctx.fillStyle = "#cfc8b8";
    ctx.beginPath();
    ctx.arc(w * 0.22, y, h * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.color;
    ctx.beginPath();
    ctx.arc(w * 0.22, y, h * 0.052, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#26262c";
    ctx.textAlign = "left";
    ctx.font = `700 ${h * 0.075}px ${HAND}`;
    ctx.fillText(t.name, w * 0.34, y);
    ctx.textAlign = "right";
    ctx.fillStyle = RED;
    ctx.fillText(t.price, w * 0.88, y);
  });
}

/** A handwritten card: the day's special, taped by the register. */
function drawSpecial(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#fbf4d8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#26262c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.14}px ${HAND}`;
  ctx.fillText("TODAY", w / 2, h * 0.12);
  ctx.font = `700 ${h * 0.1}px ${HAND}`;
  ctx.fillText("seared salmon belly", w / 2, h * 0.36, w * 0.9);
  ctx.fillText("with yuzu, 2 pcs", w / 2, h * 0.5, w * 0.9);
  ctx.fillStyle = RED;
  ctx.font = `800 ${h * 0.13}px ${HAND}`;
  ctx.fillText("$6", w / 2, h * 0.7);
  ctx.fillStyle = "#4a4a52";
  ctx.font = `700 ${h * 0.075}px ${HAND}`;
  ctx.fillText("ask Aiko!", w / 2, h * 0.9);
}

/** Seigaiha: the overlapping wave arcs of a traditional frieze. */
function drawWaves(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h);
  const r = h * 0.5;
  for (let row = 0; row < 5; row++) {
    for (let x = -r; x < w + r; x += r) {
      const cx = x + (row % 2 ? r / 2 : 0);
      const cy = h * 0.2 + row * r * 0.5;
      [1, 0.72, 0.44].forEach((k, j) => {
        ctx.fillStyle = j % 2 ? NAVY : "#e9e4d6";
        ctx.beginPath();
        ctx.arc(cx, cy, r * k, Math.PI, 0);
        ctx.fill();
      });
    }
  }
}

/** The waiting-list clipboard by the door: four invented parties and ruled lines. */
function drawWait(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f6f0e0";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h * 0.16);
  ctx.fillStyle = "#f6f0e0";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.1}px ${PRINT}`;
  ctx.fillText("WAITING LIST", w / 2, h * 0.085);
  ctx.fillStyle = "#26262c";
  ctx.textAlign = "left";
  ctx.font = `700 ${h * 0.07}px ${HAND}`;
  ["Priya  2", "Mo  4", "Jun + Sam  2", "Delaney  1"].forEach((t, i) =>
    ctx.fillText(t, w * 0.1, h * (0.28 + i * 0.13)),
  );
  ctx.strokeStyle = "#9a9a9a";
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * (0.33 + i * 0.13));
    ctx.lineTo(w * 0.92, h * (0.33 + i * 0.13));
    ctx.stroke();
  }
}

/**
 * The restaurant's static fit-out, merged per material: the counter and belt
 * housing, glass guard, chefs' counter, slat wall with sign and menus, rice
 * station, fish case, ceiling lights, counter settings, tables, door-side
 * items and wall signs. Nothing in it takes clicks. The caller disposes it.
 */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(371);
  const steel = "#b8bcbf";
  const oakLight = surface("oak_wood_planks", {
    scale: 0.7,
    color: "#d2b384",
    roughness: 0.5,
  });
  const tabletop = surface("oak_wood_planks", {
    scale: 0.9,
    color: "#d8bd90",
    roughness: 0.5,
  });
  const warm = new THREE.Color("#ffd2a0").multiplyScalar(1.8);
  const led = new THREE.Color("#f4fbff").multiplyScalar(1.5);

  // ---- the counter: oak apron, a pale ledge, the steel belt housing
  kit.mat(oakLight, BOX, [0, 0.37, -0.82], [7.0, 0.74, 0.7]);
  kit.box("matte", "#4a3a28", [0, 0.04, -0.46], [7.0, 0.08, 0.04]);
  kit.mat(oakLight, BOX, [0, LEDGE - 0.015, -0.61], [7.1, 0.03, 0.3]);
  kit.box("metal", steel, [0, 0.835, BELT_Z], [6.9, 0.15, BELT_W + 0.04]);
  kit.box(
    "matte",
    "#1b1b1e",
    [0, BELT_Y - 0.01, BELT_Z],
    [6.9, 0.01, BELT_W - 0.04],
  );
  for (const dz of [-0.14, 0.14])
    kit.box(
      "metal",
      "#d0d3d5",
      [0, BELT_Y + 0.008, BELT_Z + dz],
      [6.9, 0.03, 0.012],
    );
  // the belt's ends slide under wooden hoods
  for (const sx of [-1, 1]) {
    kit.box("gloss", "#b48a56", [sx * 3.2, 1.0, BELT_Z], [0.8, 0.2, 0.34]);
    kit.box("matte", "#22252b", [sx * 2.8, 0.97, BELT_Z], [0.02, 0.12, 0.28]);
  }
  // the glass guard between the belt and the chefs, posted every 1.1 m
  kit.mat(GLASS, BOX, [0, 1.15, BELT_Z - 0.15], [6.6, 0.45, 0.01]);
  kit.box("metal", steel, [0, 1.38, BELT_Z - 0.15], [6.6, 0.02, 0.025]);
  for (let i = 0; i <= 6; i++)
    kit.box(
      "metal",
      steel,
      [-3.3 + i * 1.1, 1.15, BELT_Z - 0.15],
      [0.025, 0.47, 0.025],
    );
  // the chefs' counter behind it: steel top, white face
  kit.box("gloss", "#dcdedd", [0, 0.45, -1.33], [7.0, 0.9, 0.34]);
  kit.box("metal", "#d8dbdd", [0, 0.915, -1.33], [7.04, 0.03, 0.38]);

  // ---- the back wall: cedar slats over a dark backing, sign, photo menus
  kit.box("matte", "#2a2118", [0, 1.8, -2.08], [7.0, 1.7, 0.02]);
  for (let i = 0; i < 90; i++) {
    const x = -3.5 + 0.04 + i * 0.0775;
    kit.box(
      "matte",
      ["#c99f66", "#d4ac74", "#be9560", "#cfa56d"][Math.floor(rnd() * 4)] ??
        "#c99f66",
      [x, 1.8, -2.06],
      [0.05, 1.7, 0.03],
    );
  }
  kit.box("matte", "#2a2118", [0, 2.75, -2.06], [7.0, 0.1, 0.04]);
  kit.box("matte", "#26262c", [0, 2.3, -2.04], [2.6, 0.55, 0.05]);
  kit.mat(
    sign("sushi-sign", 1500, 300, drawSign),
    FACE,
    [0, 2.3, -2.012],
    [2.5, 0.5, 1],
  );
  for (const [x, key, draw] of [
    [-2.55, "sushi-menu-a", drawNigiriMenu],
    [2.55, "sushi-menu-b", drawRollMenu],
  ] as const) {
    kit.box("metal", "#2e2e34", [x, 1.95, -2.04], [1.1, 0.82, 0.05]);
    kit.mat(
      sign(key, 520, 400, draw, 0.1),
      FACE,
      [x, 1.95, -2.012],
      [1.04, 0.76, 1],
    );
  }
  wallClock(kit, [-1.55, 2.5, -2.03], 0.3);
  kit.box("matte", "#f2eee2", [1.55, 2.5, -2.03], [0.34, 0.16, 0.02]);

  // ---- left: the rice and prep station
  kit.box("gloss", "#dcdedd", [-2.4, 0.45, -1.8], [2.3, 0.9, 0.42]);
  kit.box("metal", "#d8dbdd", [-2.4, 0.915, -1.8], [2.34, 0.03, 0.46]);
  // rice cooker, a hangiri tub of rice, a board, a knife, hand towels
  kit.cyl("gloss", "#eeeae0", [-3.2, 1.09, -1.82], 0.32, 0.3);
  kit.cyl("metal", "#b6babd", [-3.2, 1.25, -1.82], 0.3, 0.03);
  kit.cyl("matte", "#b38a54", [-2.6, 0.99, -1.8], 0.46, 0.12);
  kit.piece("matte", SPHERE, "#f6f2e6", [-2.6, 1.04, -1.8], [0.4, 0.1, 0.4]);
  kit.box("matte", "#c79a60", [-1.95, 0.945, -1.8], [0.5, 0.03, 0.28]);
  kit.box(
    "metal",
    "#cdd2d6",
    [-1.95, 0.975, -1.8],
    [0.34, 0.012, 0.025],
    [0, 0.25, 0],
  );
  kit.box(
    "matte",
    "#2a2118",
    [-1.78, 0.975, -1.78],
    [0.12, 0.02, 0.025],
    [0, 0.25, 0],
  );
  kit.box("matte", "#f4f0e6", [-1.55, 0.95, -1.9], [0.22, 0.03, 0.16]);
  // a wall shelf of lacquer bowls and tubs above it
  kit.box("matte", "#4a3626", [-2.4, 1.5, -2.0], [2.3, 0.035, 0.3]);
  bowlStack(kit, [-3.1, 1.52, -2.0], 6, 0.17, "#1d1d1f", "#b3261e");
  bowlStack(kit, [-2.7, 1.52, -2.0], 6, 0.17, "#1d1d1f", "#b3261e");
  for (let i = 0; i < 5; i++)
    kit.cyl(
      "gloss",
      ["#e8e0c8", "#c8a24e", "#d8d2bc"][i % 3] ?? RED,
      [-2.3 + i * 0.22, 1.6, -2.0],
      0.15,
      0.18,
    );

  // ---- right: the fish case, a glass case of chilled neta on ice
  kit.box("gloss", "#eceeee", [2.35, 0.36, -1.8], [2.2, 0.72, 0.5]);
  kit.box("matte", "#26262c", [2.35, 0.04, -1.55], [2.2, 0.08, 0.02]);
  kit.box("metal", "#b9bdc0", [2.35, 0.735, -1.8], [2.24, 0.03, 0.54]);
  kit.box("gloss", "#cfe6ec", [2.35, 0.78, -1.8], [2.1, 0.05, 0.4]);
  const NETA = [
    "#f08a5a",
    "#b2202c",
    "#f4e0b8",
    "#f4b8a0",
    "#f4d046",
    "#4a2a1a",
    "#d89aa0",
    "#ee7a2a",
  ];
  for (let i = 0; i < 8; i++) {
    const x = 1.5 + i * 0.27;
    kit.box("metal", "#cfd2d4", [x, 0.815, -1.8], [0.24, 0.02, 0.34]);
    for (let k = 0; k < 4; k++)
      kit.box(
        "gloss",
        NETA[i] ?? "#f08a5a",
        [x, 0.85, -1.93 + k * 0.1],
        [0.18, 0.05, 0.07],
        [0.1, 0, 0],
      );
  }
  kit.mat(GLASS, BOX, [2.35, 0.93, -1.56], [2.2, 0.25, 0.01]);
  kit.mat(GLASS, BOX, [2.35, 1.05, -1.8], [2.2, 0.01, 0.5]);
  kit.box("matte", "#b48a56", [2.35, 1.06, -1.56], [2.24, 0.03, 0.03]);
  kit.box("matte", "#b48a56", [2.35, 0.82, -1.56], [2.24, 0.03, 0.03]);
  kit.box("matte", "#b48a56", [1.23, 0.94, -1.56], [0.03, 0.25, 0.03]);
  kit.box("matte", "#b48a56", [3.47, 0.94, -1.56], [0.03, 0.25, 0.03]);
  // a small tag row on the case's lip: each tray's name
  for (let i = 0; i < 8; i++)
    kit.box(
      "matte",
      "#f4f0e2",
      [1.5 + i * 0.27, 0.745, -1.545],
      [0.2, 0.025, 0.004],
    );
  // a steel fridge at the end
  kit.box("metal", "#c5c9cc", [3.72, 0.93, -1.75], [0.6, 1.86, 0.6]);
  kit.box("metal", "#8e9396", [3.425, 1.1, -1.55], [0.02, 0.45, 0.025]);

  // ---- ceiling: flush LED panels, the warm pendants over the belt
  for (const x of [-2.4, 0, 2.4])
    for (const z of [-1.2, 1.2, 3.6]) troffer(kit, [x, H, z], [0.9, 0.5], led);
  for (const x of [-3.0, -1.8, -0.6, 0.6, 1.8, 3.0])
    pendant(kit, [x, BELT_Z + 0.1], H, 0.9, 0.3, "#efe6d0", warm);

  // ---- counter settings: tea taps, soy, ginger, chopsticks, tablets
  for (let p = 0; p < 4; p++) {
    const x = -3.15 + p * 1.8 + 0.45;
    // a hot-water tap: stem, spout, a black handle, and a cup stack below
    kit.cyl("metal", "#d4d7da", [x, LEDGE + 0.07, -0.66], 0.03, 0.14);
    kit.box("metal", "#d4d7da", [x, LEDGE + 0.14, -0.62], [0.03, 0.03, 0.1]);
    kit.box(
      "matte",
      "#1d1d20",
      [x + 0.04, LEDGE + 0.12, -0.67],
      [0.06, 0.015, 0.015],
    );
    kit.box("metal", "#a9adb0", [x, LEDGE + 0.004, -0.6], [0.16, 0.008, 0.12]);
    for (let k = 0; k < 3; k++)
      kit.cyl(
        "gloss",
        "#9fc3b0",
        [x + 0.17, LEDGE + 0.04 + k * 0.035, -0.62],
        0.07,
        0.05,
      );
    // soy, ginger, chopsticks and napkins
    bottle(kit, [x - 0.2, LEDGE, -0.6], "#2a1810", RED, 0.17, 0.05);
    kit.box(
      "metal",
      "#bfc3c6",
      [x - 0.3, LEDGE + 0.03, -0.62],
      [0.14, 0.06, 0.1],
    );
    kit.box(
      "gloss",
      "#e8a0a8",
      [x - 0.3, LEDGE + 0.062, -0.62],
      [0.12, 0.01, 0.08],
    );
    chopsticks(kit, [x + 0.35, LEDGE, -0.6], 7, 0);
    napkinBox(kit, [x + 0.12, LEDGE, -0.52]);
  }
  // order tablets, two on the ledge
  for (const x of [-1.5, 1.8]) {
    kit.box(
      "matte",
      "#1c1c20",
      [x, LEDGE + 0.1, -0.58],
      [0.22, 0.15, 0.012],
      [-0.4, 0, 0],
    );
    kit.box(
      "glow",
      new THREE.Color("#bfe0ff").multiplyScalar(0.8),
      [x, LEDGE + 0.101, -0.572],
      [0.19, 0.12, 0.004],
      [-0.4, 0, 0],
    );
    kit.box("matte", "#1c1c20", [x, LEDGE + 0.04, -0.6], [0.06, 0.08, 0.04]);
  }
  tipJar(kit, [3.3, 0.94, -1.25]);
  kit.mat(
    sign("sushi-special", 300, 380, drawSpecial),
    FACE,
    [3.0, 0.98, -1.2],
    [0.16, 0.2, 1],
    [-0.2, -0.1, 0],
  );

  // ---- tables: pale oak, soy, chopsticks, ginger, cups
  for (const [x, z] of FOOD_TABLES) {
    kit.mat(tabletop, BOX, [x, 0.74, z], [0.84, 0.04, 0.84]);
    kit.box("metal", "#6a6e72", [x, 0.37, z], [0.08, 0.72, 0.08]);
    kit.box("metal", "#6a6e72", [x, 0.02, z], [0.5, 0.03, 0.06]);
    kit.box("metal", "#6a6e72", [x, 0.02, z], [0.06, 0.03, 0.5]);
    bottle(kit, [x - 0.28, 0.76, z - 0.3], "#2a1810", RED, 0.17, 0.05);
    chopsticks(kit, [x - 0.05, 0.76, z - 0.3], 6, 0);
    kit.box("metal", "#bfc3c6", [x + 0.25, 0.79, z - 0.3], [0.12, 0.05, 0.09]);
    kit.box("gloss", "#e8a0a8", [x + 0.25, 0.817, z - 0.3], [0.1, 0.01, 0.07]);
    for (const dx of [-0.25, 0.25])
      kit.cyl("gloss", "#9fc3b0", [x + dx, 0.8, z + 0.28], 0.065, 0.07);
    bowlStack(kit, [x - 0.3, 0.76, z + 0.15], 3, 0.1, "#f2efe6", NAVY);
  }

  // ---- by the door: waiting list, take-out bags, umbrella stand
  kit.mat(
    sign("sushi-wait", 300, 420, drawWait),
    FACE,
    [-4.045, 1.45, 4.5],
    [0.34, 0.48, 1],
    [0, Math.PI / 2, 0],
  );
  for (let i = 0; i < 4; i++)
    kit.box(
      "matte",
      "#b98f5a",
      [3.5, 0.1 + i * 0.15, 5.05],
      [0.3, 0.14, 0.18],
      [0, 0.1 * i, 0],
    );
  kit.cyl("matte", "#2a2724", [-3.65, 0.3, 5.1], 0.26, 0.6);
  for (const dx of [-0.05, 0.03])
    kit.cyl(
      "matte",
      dx > 0 ? "#b3261e" : "#222",
      [-3.65 + dx, 0.7, 5.1],
      0.03,
      0.55,
      [0.06, 0, dx * 2],
    );

  // ---- wall signs: plate-color legend, wave frieze, grade, EXIT
  kit.mat(
    sign("sushi-legend", 440, 480, drawLegend),
    FACE,
    [-4.04, 1.65, 1.6],
    [0.8, 0.88, 1],
    [0, Math.PI / 2, 0],
  );
  kit.box("matte", "#26262c", [-4.06, 1.65, 1.6], [0.02, 0.92, 0.84]);
  kit.mat(
    sign("sushi-waves", 1000, 200, drawWaves),
    FACE,
    [4.045, 2.1, 2.4],
    [2.5, 0.5, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("sushi-grade", 200, 270, drawGrade),
    FACE,
    [4.045, 1.5, 4.3],
    [0.28, 0.38, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("sushi-exit", 256, 96, drawExit, 1),
    FACE,
    [4.045, 2.5, 5.0],
    [0.4, 0.15, 1],
    [0, -Math.PI / 2, 0],
  );
  // a hand-sanitizer pump on the right wall
  kit.box("matte", "#e8e8ea", [4.02, 1.2, 4.9], [0.08, 0.2, 0.08]);
  kit.cyl("metal", "#9a9da0", [4.0, 1.32, 4.9], 0.03, 0.04);

  contactShadows(kit, [
    ...FOOD_TABLES.map(([x, z]) => [x, z, 2.2, 1.8] as const),
    ...STOOLS.map((x) => [x, 0.05, 0.55, 0.55] as const),
    [-2.4, -1.8, 2.8, 1.0],
    [2.35, -1.8, 2.8, 1.0],
    [3.5, 5.05, 0.7, 0.5],
  ]);

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/**
 * Everything the restaurant adds to the shared shell: the merged kit, the
 * instanced stools and chairs (table 1 has no third chair), a register, a
 * wet-floor sign and a salmon nigiri on each table.
 */
function Fitout(): JSX.Element {
  const group = useMemo(buildKit, []);
  useEffect(() => () => disposeGroup(group), [group]);
  const stools = useMemo(() => STOOLS.map((x) => [x, 0, 0.05, 0] as const), []);
  const chairs = useMemo(
    () =>
      FOOD_TABLES.flatMap(([x, z], i) => [
        [x - 0.75, 0, z, Math.PI / 2] as const,
        [x + 0.75, 0, z, -Math.PI / 2] as const,
        ...(i === 1 ? [] : [[x, 0, z - 0.62, 0] as const]),
      ]),
    [],
  );
  return (
    <>
      <primitive object={group} />
      <FoodSet
        model="bar_chair_round_01_lo"
        width={0.42}
        depth={0.42}
        height={0.72}
        paint="#e2c89a"
        at={stools}
      />
      <FoodSet
        model="painted_wooden_chair_01"
        width={0.46}
        depth={0.46}
        height={0.85}
        paint="#d9bd8f"
        at={chairs}
      />
      <FoodSet
        model="CashRegister_01"
        width={0.36}
        depth={0.32}
        height={0.3}
        at={[[3.05, 0.93, -1.33, -0.3]]}
      />
      <FoodSet
        model="WetFloorSign_01"
        width={0.3}
        depth={0.2}
        height={0.6}
        at={[[-3.0, 0, 5.1, 0.3]]}
      />
      <PropsSet
        model="sushi-Food_SalmonNigiri"
        width={0.14}
        depth={0.1}
        height={0.06}
        at={FOOD_TABLES.map(
          ([x, z]) => [x + 0.05, 0.76, z + 0.05, 0.3] as const,
        )}
      />
    </>
  );
}

/**
 * Belt Sushi Yard on Nightlife Row: a conveyor riding the length of a pale
 * wood counter, plates colored by price, and Aiko behind it. Tap her to
 * order, or try Sushi Catch at the belt.
 */
export function SushiBar({ onPick }: { onPick: PickHandler }): JSX.Element {
  if (!VENUE) throw new Error("Belt Sushi Yard is missing from the venues");
  return (
    <RealFoodRoom
      venue={VENUE}
      shell={SHELL}
      staff={{
        name: "Aiko",
        role: "server",
        seed: 371,
        look: {
          skin: "#f3d4c4",
          hairStyle: "sleek-bob",
          hairColor: "#1b1014",
          lips: "lips-hot-pink-glam",
          brows: "brows-sculpted-espresso",
          outfit: "blouse",
          outfitColor: "#3a5a8a",
          shadow: "#8a5a3c",
        },
      }}
      onPick={onPick}
    >
      <Fitout />
      <SushiBelt />
    </RealFoodRoom>
  );
}
