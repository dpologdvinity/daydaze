// Purple Pandesal, the ube bakery, built after a Queens panaderia: a 2.7 m
// ceiling over glossy white tile, cream walls with an ube-purple wainscot, a
// 3.6 m glass display case of trays and ube sweets along the back, wooden
// display racks of pandesal baskets behind it, a cashier's end with the
// register, cake boxes, tongs and trays, a lit cake fridge, a hand-lettered
// price strip and a birthday-cake order board. The plan is the standard food
// shell (src/game/city/buildings/walkInShells.ts) and the three table spots of
// the shared seats (src/game/seats.ts). Throws on render if the
// "purple-pandesal" venue is missing from FOOD_VENUES. The shell, staff and
// lights come from ./real/RealFoodRoom.tsx; the street-window display layout
// is src/game/venues/dining/ubeBakery.ts. Part of the shops rooms (see
// ../README.md). Axes: +x east, +z south (the door), -z north (the case and
// back wall).

import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { FOOD_VENUES } from "../../../../game/food/venues.ts";
import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import { FOOD_TABLES } from "../../../../game/seats.ts";
import {
  DISPLAY_HEIGHT,
  DISPLAY_TREADS,
  WINDOW_DISPLAY,
} from "../../../../game/venues/dining/ubeBakery.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Bakes, type Bake } from "../../shared/Bakes.tsx";
import { Dishes, type DishAt } from "../../shared/Dishes.tsx";
import type { PickHandler } from "../../shared/Floor.tsx";
import { hdr } from "../../shared/materials.ts";
import { PropSet } from "../../shared/Prop.tsx";
import { FoodSet } from "./real/FoodSet.tsx";
import {
  CONE,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  UP,
  contactShadows,
  disposeGroup,
  napkinBox,
  seeded,
  sign,
  wallClock,
} from "./real/kit.ts";
import { RealFoodRoom, type ShellSpec } from "./real/RealFoodRoom.tsx";

/** The venue record (menu, staff, tables); missing means the build is broken, so the room throws. */
const VENUE = FOOD_VENUES.find((v) => v.id === "purple-pandesal");
/** Floor to ceiling, in meters. */
const H = 2.7;
/** The signature ube purple (wainscot, case band, tags, ribbons). */
const UBE = "#7c52a8";

/** Settings for the shared `RealFoodRoom` shell: white tile, cream walls over an ube wainscot, two warm point lights. */
const SHELL: ShellSpec = {
  room: "ube-bakery",
  height: H,
  // glossy white tile, warmed a touch
  floor: {
    id: "tiles_white_clean",
    scale: 0.45,
    color: "#eee3d2",
    roughness: 0.4,
    mirror: 0.14,
    mix: 0.6,
  },
  wall: { id: "white_stucco", scale: 0.5, color: "#fff1d4" },
  wainscot: {
    id: "white_stucco",
    scale: 0.5,
    color: UBE,
    height: 1.0,
  },
  base: "#f1ece0",
  ceiling: { kind: "plaster", color: "#f1ebdf" },
  // purple walls bounce a cool-violet fill onto the white tile
  fill: { sky: "#fff0dc", ground: "#d6c6e4", intensity: 1.15 },
  lights: [
    { position: [0, 2.45, 2.2], color: "#ffe2b6", intensity: 13, distance: 12 },
    // the case's own warm light
    {
      position: [-1.4, 1.2, -1.4],
      color: "#ffcf9a",
      intensity: 3,
      distance: 4,
    },
  ],
  background: "#1f1a26",
};

/** Six tray slots across the 3.6 m case (x centers, meters); both shelves use them. */
const SLOTS = [-2.9, -2.3, -1.7, -1.1, -0.5, 0.1];

/** The upper shelf: Quaternius trays of rolls, cookies and donuts. */
const TRAYS: readonly Bake[] = (
  ["buns", "rolls", "cookies", "donuts", "croissants", "rolls"] as const
).map((model, i) => ({
  model,
  x: SLOTS[i] ?? 0,
  y: 1.285,
  z: -0.92,
  yaw: Math.PI / 2,
}));

/** The lower shelf: the day's ube sweets (Meshy dishes). */
const SWEETS: readonly DishAt[] = (
  [
    "pandesal",
    "ensaymada",
    "ube-halaya",
    "bibingka",
    "puto-bumbong",
    "puto-kutsinta",
  ] as const
).map((dish, i) => ({ dish, x: SLOTS[i] ?? 0, y: 1.065, z: -0.92 }));

/** Hand-lettered price tags for the lower shelf, six across the case. */
function drawTags(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  const tags = [
    ["PANDESAL", "10 for $4"],
    ["ENSAYMADA", "$2.75"],
    ["UBE HALAYA", "$5.00"],
    ["BIBINGKA", "$3.00"],
    ["PUTO BUMBONG", "$4.00"],
    ["KUTSINTA", "4 for $3"],
  ] as const;
  tags.forEach(([name, price], i) => {
    const x = (w * (i + 0.5)) / tags.length;
    ctx.fillStyle = "#fbf6e8";
    ctx.fillRect(x - w * 0.07, 2, w * 0.14, h - 4);
    ctx.strokeStyle = UBE;
    ctx.lineWidth = 3;
    ctx.strokeRect(x - w * 0.07, 2, w * 0.14, h - 4);
    ctx.fillStyle = "#2a1a30";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${h * 0.36}px ${HAND}`;
    ctx.fillText(name, x, h * 0.33, w * 0.13);
    ctx.fillStyle = UBE;
    ctx.font = `800 ${h * 0.4}px ${HAND}`;
    ctx.fillText(price, x, h * 0.72, w * 0.13);
  });
}

/** The shop's painted sign over the middle of the back wall. */
function drawShopSign(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = UBE;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#f4e7cf";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = "#f8eed8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.34}px ${PRINT}`;
  ctx.fillText("PURPLE PANDESAL", w / 2, h * 0.38, w * 0.88);
  ctx.font = `600 ${h * 0.15}px ${PRINT}`;
  ctx.fillStyle = "#e6d2f6";
  ctx.fillText(
    "BAKERY · ube · pandesal · ensaymada · cakes to order",
    w / 2,
    h * 0.76,
    w * 0.9,
  );
}

/** The cake order board by the register. */
function drawOrderBoard(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#fbf6e8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = UBE;
  ctx.fillRect(0, 0, w, h * 0.18);
  ctx.fillStyle = "#f8eed8";
  ctx.font = `800 ${h * 0.11}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("BIRTHDAY CAKES", w / 2, h * 0.095);
  ctx.fillStyle = "#2a1a30";
  ctx.textAlign = "left";
  ctx.font = `700 ${h * 0.078}px ${HAND}`;
  const lines = [
    "Ube macapuno ...... 8in  $38",
    "Mango chiffon ...... 8in  $36",
    "Sans rival ............. 8in  $42",
    "Leche flan cake .... 8in  $40",
    "Chocolate moist .... 8in  $34",
  ];
  lines.forEach((t, i) =>
    ctx.fillText(t, w * 0.06, h * (0.3 + i * 0.105), w * 0.9),
  );
  ctx.fillStyle = "#b3261e";
  ctx.font = `700 ${h * 0.07}px ${HAND}`;
  ctx.fillText("Order 3 days ahead, ha!", w * 0.06, h * 0.87);
  ctx.fillText("Dedication +$5", w * 0.06, h * 0.95);
}

/** The "fresh from the oven" schedule board by the register (lit chalk on dark). */
function drawBreadList(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#2a2230";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#f4efe0";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.1}px ${PRINT}`;
  ctx.fillText("FRESH FROM THE OVEN", w / 2, h * 0.09);
  ctx.font = `700 ${h * 0.075}px ${HAND}`;
  ctx.textAlign = "left";
  const lines = [
    "6:00  Pandesal, hot",
    "10:00  Ensaymada",
    "12:00  Pan de coco",
    "3:00  Spanish bread",
    "5:00  Ube cheese pan",
  ];
  lines.forEach((t, i) => ctx.fillText(t, w * 0.1, h * (0.24 + i * 0.13)));
  ctx.fillStyle = "#e6a8d8";
  ctx.font = `700 ${h * 0.06}px ${HAND}`;
  ctx.fillText("Walang tawad po, pasensya na", w * 0.1, h * 0.92, w * 0.85);
}

/** A squashed unit sphere reused for every bread roll. */
const ROLL = new THREE.SphereGeometry(0.5, 12, 8);

/**
 * The bakery's static fit-out, merged per material: the display case, the
 * cashier's counter, back wall sign and racks, order and bread boards, cake
 * fridge, pendants and tables. Nothing in it takes clicks. The caller
 * disposes it.
 */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(77);
  const white = "#f1ece0";
  const steel = "#c6cacd";
  const warm = new THREE.Color("#ffd6a0").multiplyScalar(2);

  // ---- display case: white cabinet with an ube band, glass box above it
  const CX0 = -3.2;
  const CX1 = 0.4;
  const cmid = (CX0 + CX1) / 2;
  const cw = CX1 - CX0;
  kit.box("gloss", white, [cmid, 0.45, -0.9], [cw, 0.9, 0.62]);
  kit.box("gloss", UBE, [cmid, 0.2, -0.585], [cw, 0.28, 0.03]);
  kit.box("matte", "#2a2230", [cmid, 0.04, -0.58], [cw, 0.08, 0.03]);
  kit.box("gloss", white, [cmid, 0.915, -0.9], [cw + 0.04, 0.04, 0.7]);
  // shelves, steel posts and the strip of light under the glass top
  kit.box("gloss", "#faf6ec", [cmid, 1.04, -0.9], [cw, 0.02, 0.58]);
  kit.box("gloss", "#faf6ec", [cmid, 1.265, -0.9], [cw, 0.02, 0.58]);
  for (const x of [CX0 + 0.02, cmid, CX1 - 0.02])
    for (const z of [-0.6, -1.2])
      kit.cyl("metal", steel, [x, 1.22, z], 0.025, 0.58);
  kit.box("metal", steel, [cmid, 1.5, -0.6], [cw, 0.03, 0.03]);
  kit.box("metal", steel, [cmid, 1.5, -1.2], [cw, 0.03, 0.03]);
  kit.piece("glow", DOWN, warm, [cmid, 1.485, -0.9], [cw - 0.1, 1, 0.12]);
  kit.mat(GLASS, FACE, [cmid, 1.2, -0.6], [cw, 0.56, 1]);
  kit.mat(GLASS, UP, [cmid, 1.5, -0.9], [cw, 1, 0.62]);
  // a metal tray under every dish, and the price strip along the front
  for (const x of SLOTS) {
    kit.box("metal", steel, [x, 1.056, -0.92], [0.5, 0.012, 0.4]);
  }
  kit.mat(
    sign("ube-tags", 1536, 96, drawTags, 0.15),
    FACE,
    [cmid, 1.0, -0.575],
    [cw - 0.2, 0.09, 1],
  );

  // ---- cashier's end: white counter with an ube base, tongs, trays, boxes
  kit.box("gloss", white, [1.9, 0.46, -0.9], [3.0, 0.92, 0.62]);
  kit.box("gloss", UBE, [1.9, 0.2, -0.585], [3.0, 0.28, 0.03]);
  kit.box("matte", "#2a2230", [1.9, 0.04, -0.58], [3.0, 0.08, 0.03]);
  kit.box("gloss", "#ded6c8", [1.9, 0.94, -0.9], [3.04, 0.04, 0.7]);
  // a stack of steel trays with tongs in a tub
  for (let i = 0; i < 4; i++)
    kit.box(
      "metal",
      steel,
      [1.55, 0.97 + i * 0.012, -0.68],
      [0.34, 0.012, 0.28],
    );
  kit.cyl("gloss", "#f4f0e6", [1.2, 1.01, -0.65], 0.12, 0.1);
  kit.box(
    "metal",
    steel,
    [1.2, 1.1, -0.65],
    [0.012, 0.14, 0.012],
    [0.2, 0, 0.25],
  );
  kit.box(
    "metal",
    steel,
    [1.22, 1.1, -0.65],
    [0.012, 0.14, 0.012],
    [-0.2, 0, -0.25],
  );
  // cake boxes with ube ribbon, three stacks
  for (const [x, n] of [
    [2.35, 3],
    [2.8, 2],
    [3.2, 4],
  ] as const)
    for (let i = 0; i < n; i++) {
      kit.box(
        "gloss",
        i % 2 ? "#f6e6ee" : "#fbf6e8",
        [x, 0.99 + i * 0.1, -0.95],
        [0.3, 0.1, 0.3],
      );
      kit.box("matte", UBE, [x, 0.99 + i * 0.1, -0.95], [0.03, 0.102, 0.302]);
    }
  // paper bag stack and a roll of bakery tissue in a holder
  for (let i = 0; i < 4; i++)
    kit.box(
      "matte",
      "#ead7b6",
      [3.35, 0.96 + i * 0.025, -0.62],
      [0.2, 0.025, 0.12],
    );
  kit.cyl("metal", steel, [2.0, 1.18, -0.78], 0.02, 0.4);
  kit.cyl("gloss", "#f6e6ee", [2.0, 1.4, -0.78], 0.11, 0.1, [
    0,
    0,
    Math.PI / 2,
  ]);
  napkinBox(kit, [3.0, 0.96, -0.65]);
  // tip jar and a desk bell
  kit.cyl("gloss", "#dcebe8", [1.0, 1.03, -0.62], 0.11, 0.17);
  kit.box(
    "matte",
    "#7fae72",
    [1.0, 1.0, -0.62],
    [0.05, 0.09, 0.03],
    [0, 0.4, 0.2],
  );
  kit.cyl("matte", UBE, [1.0, 1.125, -0.62], 0.115, 0.02);
  kit.cyl("metal", "#d9b24a", [0.75, 0.98, -0.65], 0.08, 0.05);

  // ---- back wall: the painted sign, a clock and the racks of rolls
  kit.box("matte", "#3a2748", [0, 2.2, -2.06], [3.5, 0.78, 0.06]);
  kit.mat(
    sign("ube-sign", 1400, 300, drawShopSign),
    FACE,
    [0, 2.2, -2.025],
    [3.4, 0.68, 1],
  );
  wallClock(kit, [0, 1.62, -2.1], 0.3);
  // steel baker's racks with sheet pans, behind the case near the back wall
  for (const x of [-0.95, 0.95])
    for (const z of [-2.0, -1.78])
      kit.cyl("metal", steel, [x, 0.8, z], 0.025, 1.6);
  // rolls on the wooden racks and the steel pans
  for (const x of [-3.0, -1.8, 1.8, 3.0])
    for (const y of [0.52, 0.9, 1.28])
      for (let k = 0; k < 4; k++)
        kit.piece(
          "gloss",
          ROLL,
          "#c98a4a",
          [x - 0.36 + k * 0.24 + (rnd() - 0.5) * 0.04, y + 0.04, -1.9],
          [0.17, 0.1, 0.17],
        );
  for (const x of [-0.95, 0.95])
    for (let i = 0; i < 5; i++) {
      kit.box(
        "metal",
        "#aeb3b8",
        [x, 0.3 + i * 0.28, -1.89],
        [0.55, 0.02, 0.4],
      );
      for (let k = 0; k < 3; k++)
        kit.piece(
          "gloss",
          ROLL,
          "#d39a52",
          [x - 0.18 + k * 0.18, 0.34 + i * 0.28, -1.89],
          [0.15, 0.1, 0.15],
        );
    }

  // ---- left wall: the cake order board, the bread list, a framed print
  kit.box("matte", "#3a2748", [-4.065, 1.75, 1.2], [0.02, 1.0, 0.76]);
  kit.mat(
    sign("ube-order", 560, 760, drawOrderBoard),
    FACE,
    [-4.05, 1.75, 1.2],
    [0.7, 0.94, 1],
    [0, Math.PI / 2, 0],
  );
  kit.box("matte", "#17141a", [-4.065, 1.75, 2.45], [0.02, 1.0, 0.76]);
  kit.mat(
    sign("ube-bread", 560, 760, drawBreadList, 0.15),
    FACE,
    [-4.05, 1.75, 2.45],
    [0.7, 0.94, 1],
    [0, Math.PI / 2, 0],
  );
  // a cake fridge on the right wall: dark body, lit glass door, three shelves
  kit.box("matte", "#2a2430", [3.62, 0.95, 1.0], [0.7, 1.9, 0.95]);
  kit.box(
    "glow",
    new THREE.Color("#fff0dc").multiplyScalar(0.9),
    [3.265, 0.98, 1.0],
    [0.004, 1.6, 0.8],
  );
  for (const y of [0.4, 0.85, 1.3])
    kit.box("matte", "#e8e0d0", [3.3, y, 1.0], [0.3, 0.02, 0.8]);
  for (const [i, y] of [0.43, 0.88, 1.33].entries())
    for (let k = 0; k < 2; k++)
      kit.cyl(
        "gloss",
        ["#8a5ab8", "#f4e6d0", "#d98a9a"][(i + k) % 3] ?? UBE,
        [3.3, y + 0.07, 0.75 + k * 0.5],
        0.28,
        0.12,
      );
  kit.box("matte", "#e8e0d0", [3.265, 1.95, 1.0], [0.01, 0.06, 0.85]);

  // ---- pendants over the case: dark cords, warm shades and a bright bulb
  for (const x of [-2.5, -1.3, -0.1]) {
    kit.cyl("matte", "#2a2230", [x, 2.4, -0.9], 0.012, 0.6);
    kit.piece("matte", CONE, "#f4e7cf", [x, 2.07, -0.9], [0.4, 0.22, 0.4]);
    kit.sphere("glow", warm, [x, 2.0, -0.9], [0.12, 0.12, 0.12]);
  }

  // ---- square tables with a white top and an ube edge, pastries on paper
  for (const [x, z] of FOOD_TABLES) {
    kit.box("gloss", "#f6f1e6", [x, 0.755, z], [0.8, 0.025, 0.8]);
    kit.box("gloss", UBE, [x, 0.735, z], [0.82, 0.02, 0.82]);
    kit.cyl("metal", "#2a2230", [x, 0.37, z], 0.06, 0.72);
    kit.box("metal", "#2a2230", [x, 0.02, z], [0.5, 0.03, 0.06]);
    kit.box("metal", "#2a2230", [x, 0.02, z], [0.06, 0.03, 0.5]);
    kit.box(
      "matte",
      "#e6d6b6",
      [x + 0.12, 0.77, z - 0.1],
      [0.24, 0.004, 0.2],
      [0, rnd(), 0],
    );
    for (let k = 0; k < 2; k++)
      kit.piece(
        "gloss",
        ROLL,
        "#c98a4a",
        [x + 0.07 + k * 0.1, 0.79, z - 0.1],
        [0.09, 0.05, 0.09],
      );
    kit.cyl("gloss", "#f4f0e6", [x - 0.2, 0.795, z - 0.18], 0.08, 0.06);
    napkinBox(kit, [x + 0.25, 0.77, z + 0.25]);
  }
  contactShadows(kit, [
    ...FOOD_TABLES.map(([x, z]) => [x, z, 2.2, 1.8] as const),
    [3.62, 1.0, 1.1, 1.4],
    [0, -1.85, 8, 0.7],
  ]);

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/**
 * Meshy's finishes are metallic, which goes black without an environment
 * map in a room, so the display is drawn mostly matte (`DISPLAY_METAL`) and
 * lifted a little (`DISPLAY_SHADE`, a brightness multiplier above white).
 */
const DISPLAY_METAL = 0.1;
const DISPLAY_SHADE = hdr("#ffffff", 1.3);

/** The sweets on the display's treads, two to a tread, front to back. */
const DISPLAY_SWEETS: readonly DishAt[] = (
  [
    ["ensaymada", -0.22],
    ["ube-halaya", 0.22],
    ["pandesal", -0.22],
    ["puto-bumbong", 0.22],
    ["bibingka", -0.22],
    ["puto-kutsinta", 0.22],
  ] as const
).map(([dish, dx], i) => {
  const tread = DISPLAY_TREADS[Math.floor(i / 2)];
  return {
    dish,
    x: WINDOW_DISPLAY.x + dx,
    y: tread?.y ?? 0,
    z: WINDOW_DISPLAY.z + (tread?.z ?? 0),
  };
});

/** The window display (Meshy): a stepped stand against the front-left bay's
 * glass, facing the street, with its sweets. They share one AssetSlot, so a
 * stand that fails to load takes its sweets with it (none float in the
 * window) and the room carries on. */
function WindowDisplay(): JSX.Element {
  const { x, z, halfX, halfZ } = WINDOW_DISPLAY;
  return (
    <AssetSlot>
      <PropSet
        model="purple-pandesal-ube-display"
        dir={meshyDir("purple-pandesal-ube-display")}
        width={halfX * 2}
        depth={halfZ * 2}
        height={DISPLAY_HEIGHT}
        at={[[x, 0, z, 0]]}
        allParts
        metalness={DISPLAY_METAL}
        shade={DISPLAY_SHADE}
      />
      <Dishes items={DISPLAY_SWEETS} scale={0.9} />
    </AssetSlot>
  );
}

/**
 * Everything the bakery adds to the shared shell: the merged kit, the window
 * display, instanced bake trays and sweets in the case, chairs (table 1 has
 * no third chair), a register, display shelves, baskets and a cake.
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
      <WindowDisplay />
      <Bakes items={TRAYS} />
      <Dishes items={SWEETS} scale={1.05} />
      <FoodSet
        model="plastic_monobloc_chair_01"
        width={0.5}
        depth={0.48}
        height={0.84}
        paint="#cdb8e8"
        at={chairs}
      />
      <FoodSet
        model="CashRegister_01"
        width={0.4}
        depth={0.36}
        height={0.34}
        at={[[0.55, 0.96, -0.9, 0]]}
      />
      <FoodSet
        model="wooden_display_shelves_01"
        width={0.37}
        depth={1.08}
        height={1.6}
        at={[-3.0, -1.8, 1.8, 3.0].map(
          (x) => [x, 0, -1.88, Math.PI / 2] as const,
        )}
      />
      <FoodSet
        model="wicker_basket_01"
        width={0.38}
        depth={0.3}
        height={0.12}
        at={[
          [2.0, 0.96, -1.1, 0.3],
          [-3.0, 1.34, -1.88, 0],
        ]}
      />
      <FoodSet
        model="carrot_cake"
        width={0.25}
        depth={0.25}
        height={0.1}
        at={[[2.75, 0.98, -0.6, 0]]}
      />
    </>
  );
}

/**
 * The ube bakery: a lilac-and-cream panaderia with a glass display case of
 * pandesal and ube sweets, racks of fresh bread and a baker behind the
 * counter.
 */
export function UbeBakery({ onPick }: { onPick: PickHandler }): JSX.Element {
  if (!VENUE)
    throw new Error("Purple Pandesal Bakery is missing from the venues");
  return (
    <RealFoodRoom
      venue={VENUE}
      shell={SHELL}
      staff={{
        name: "Dolores",
        role: "cashier",
        seed: 43,
        look: {
          skin: "#633c29",
          hairStyle: "ponytail",
          hairColor: "#4a2a1c",
          lips: "lips-burgundy-cherry",
          brows: "brows-y2k-thin",
          outfit: "fur",
          outfitColor: "#9b5cff",
          shadow: "#7b4dff",
        },
      }}
      onPick={onPick}
    >
      <Fitout />
    </RealFoodRoom>
  );
}
