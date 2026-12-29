// Point and Eat Kitchen, Little Manila's turo-turo, built after a Woodside
// steam-table counter: a 2.7 m drop ceiling with fluorescent troffers, beige
// quarry tile, mustard walls with a hand-painted mural, a stainless steam
// table with a sneeze guard and orange heat lamps, rice cookers and a lit
// price board behind the cashier, laminate four-tops on monobloc chairs, a
// drink cooler, a flag, a grade card and a TV. The plan is the standard food
// shell (src/game/city/buildings/walkInShells.ts) and the three table spots of
// the shared seats (src/game/seats.ts). Throws on render if the
// "kain-tayo-turo-turo" venue is missing from FOOD_VENUES. The shell, staff and
// lights come from ./real/RealFoodRoom.tsx. Part of the shops rooms (see
// ../README.md). Axes: +x east, +z south (the door), -z north (the steam
// table and back wall).

import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { FOOD_VENUES } from "../../../../game/food/venues.ts";
import { FOOD_TABLES } from "../../../../game/seats.ts";
import { Dishes, type DishAt } from "../../shared/Dishes.tsx";
import type { PickHandler } from "../../shared/Floor.tsx";
import { FoodSet } from "./real/FoodSet.tsx";
import {
  BOX,
  CYL,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  contactShadows,
  disposeGroup,
  napkinBox,
  bottle,
  seeded,
  sign,
  steelShelf,
  troffer,
  wallClock,
} from "./real/kit.ts";
import { RealFoodRoom, type ShellSpec } from "./real/RealFoodRoom.tsx";

/** The venue record (menu, staff, tables); missing means the build is broken, so the room throws. */
const VENUE = FOOD_VENUES.find((v) => v.id === "kain-tayo-turo-turo");
/** Floor to ceiling, in meters. */
const H = 2.7;
/** A food piece: a coarse sphere, since a steam table holds a hundred. */
const BIT = new THREE.SphereGeometry(0.5, 8, 6);

/** Settings for the shared `RealFoodRoom` shell: quarry tile, mustard walls over subway-tile wainscot, a tile ceiling, fluorescents and a heat-lamp light. */
const SHELL: ShellSpec = {
  room: "filipino-joint",
  height: H,
  // beige quarry tile; the texture is 8 tiles across 2.4 m
  floor: {
    id: "brown_floor_tiles",
    scale: 0.42,
    color: "#d6cbb8",
    roughness: 0.8,
    mirror: 0.04,
  },
  // warm mustard paint over a plaster set
  wall: { id: "painted_plaster_wall", scale: 0.5, color: "#f4d26a" },
  wainscot: {
    id: "subway_tiles",
    scale: 0.8,
    color: "#efe3c0",
    height: 1.15,
  },
  base: "#3b332c",
  ceiling: { kind: "tile", color: "#d9d5c8" },
  // yellow walls bounce a warm light onto the tile
  fill: { sky: "#fff0c4", ground: "#c9a46a", intensity: 0.85 },
  lights: [
    // the fluorescents: cool white, a little green
    {
      position: [0, 2.45, 2.2],
      color: "#eef6e2",
      intensity: 8.5,
      distance: 12,
    },
    // the heat lamps over the steam table
    {
      position: [-0.6, 1.62, -0.75],
      color: "#ff9a3d",
      intensity: 2,
      distance: 4.5,
    },
  ],
  background: "#1b1f27",
};

/** The steam table runs from x = -3.2 to 1.7 and the cashier's end on to 3.4 (meters). */
const SX0 = -3.2;
const SX1 = 1.7;
const CX1 = 3.4;
/** The steam table's counter top height in meters. */
const TOP = 0.9;

/**
 * What fills each of the nine pans, left to right: a sauce color, the colors
 * of its pieces, the piece count (doubled when drawn) and whether the pieces
 * are big (rice). The trailing comment names each dish.
 */
const PANS: readonly {
  sauce: string;
  bits: readonly string[];
  n: number;
  big?: boolean;
}[] = [
  { sauce: "#f2eee2", bits: ["#fbf8ee"], n: 14, big: true }, // rice
  { sauce: "#2e180d", bits: ["#4e2b16", "#3a2010"], n: 8 }, // adobo
  { sauce: "#b36a1c", bits: ["#5f7a26", "#5a2f5e", "#6e4a20"], n: 9 }, // kare-kare
  { sauce: "#a8812e", bits: ["#c8bd86", "#5f7a26"], n: 7 }, // sinigang
  { sauce: "#8a4a14", bits: ["#c4801f", "#8e4e12"], n: 8 }, // lechon kawali
  { sauce: "#4f6a1e", bits: ["#c4721a", "#3a5216", "#8e3a1c"], n: 10 }, // pinakbet
  { sauce: "#b8893a", bits: ["#d4a85a", "#c4621a", "#5f7a26"], n: 12 }, // pancit
  { sauce: "#8e320f", bits: ["#a8420e", "#7a2a0c"], n: 6 }, // inasal
  { sauce: "#b8a875", bits: ["#d4c89a", "#a88a40"], n: 8 }, // bulalo broth
];

/** Handwritten price board over the cashier, lit from behind. */
function drawMenu(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#fbf1d2";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#b3261e";
  ctx.fillRect(0, 0, w, h * 0.27);
  ctx.fillStyle = "#fff4d6";
  ctx.font = `800 ${h * 0.19}px ${PRINT}`;
  ctx.textBaseline = "middle";
  ctx.fillText("POINT & EAT KITCHEN", w * 0.03, h * 0.14);
  ctx.font = `700 ${h * 0.14}px ${HAND}`;
  ctx.textAlign = "right";
  ctx.fillText("Kain na! Turo-turo", w * 0.97, h * 0.14);
  ctx.textAlign = "left";
  ctx.fillStyle = "#2a1a10";
  const rows: readonly (readonly [string, string])[] = [
    ["1 CHOICE + RICE", "$9.00"],
    ["2 CHOICES + RICE", "$11.50"],
    ["3 CHOICES + RICE", "$14.00"],
    ["EXTRA ULAM", "$5.50"],
  ];
  ctx.font = `700 ${h * 0.12}px ${HAND}`;
  rows.forEach(([a, b], i) => {
    const y = h * (0.4 + i * 0.145);
    ctx.fillText(a, w * 0.03, y);
    ctx.textAlign = "right";
    ctx.fillText(b, w * 0.47, y);
    ctx.textAlign = "left";
    ctx.fillRect(w * 0.03, y + h * 0.05, w * 0.44, 2);
  });
  ctx.fillStyle = "#b3261e";
  ctx.font = `700 ${h * 0.12}px ${HAND}`;
  ctx.fillText("Pumili ka ng ulam!", w * 0.53, h * 0.4);
  ctx.fillStyle = "#2a1a10";
  ctx.font = `700 ${h * 0.1}px ${HAND}`;
  const extras = [
    "Pancit or lumpia, 4 pc ..... $3",
    "Halo-halo ................ $5",
    "Buko juice ................ $2.50",
    "Calamansi juice ........ $3",
    "Cash only, salamat po!",
  ];
  extras.forEach((t, i) => ctx.fillText(t, w * 0.53, h * (0.54 + i * 0.12)));
}

/** A hand-painted mural of the islands: Mayon, rice terraces, palms and a
 * banca, with a greeting. */
function drawMural(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.75);
  sky.addColorStop(0, "#f4c27a");
  sky.addColorStop(0.6, "#f2a066");
  sky.addColorStop(1, "#e88a78");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#fff1b8";
  ctx.beginPath();
  ctx.arc(w * 0.74, h * 0.3, h * 0.13, 0, Math.PI * 2);
  ctx.fill();
  // Mayon, a perfect cone
  ctx.fillStyle = "#8a6a9a";
  ctx.beginPath();
  ctx.moveTo(w * 0.16, h * 0.74);
  ctx.quadraticCurveTo(w * 0.33, h * 0.5, w * 0.36, h * 0.18);
  ctx.quadraticCurveTo(w * 0.39, h * 0.5, w * 0.58, h * 0.74);
  ctx.fill();
  ctx.fillStyle = "rgba(255,240,220,0.35)";
  ctx.beginPath();
  ctx.moveTo(w * 0.36, h * 0.18);
  ctx.quadraticCurveTo(w * 0.345, h * 0.4, w * 0.3, h * 0.6);
  ctx.lineTo(w * 0.36, h * 0.5);
  ctx.fill();
  // green hills and rice terrace stripes
  ctx.fillStyle = "#6f9b4a";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.78);
  ctx.quadraticCurveTo(w * 0.25, h * 0.6, w * 0.5, h * 0.76);
  ctx.quadraticCurveTo(w * 0.75, h * 0.62, w, h * 0.74);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = i % 2 ? "#4f8240" : "#98b85a";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h * (0.84 + i * 0.026));
    ctx.quadraticCurveTo(
      w * 0.3,
      h * (0.76 + i * 0.026),
      w * 0.6,
      h * (0.84 + i * 0.026),
    );
    ctx.stroke();
  }
  // the sea and a banca with its outriggers
  ctx.fillStyle = "#3a8fa8";
  ctx.fillRect(w * 0.62, h * 0.8, w * 0.38, h * 0.2);
  ctx.fillStyle = "#7a4a22";
  ctx.beginPath();
  ctx.moveTo(w * 0.72, h * 0.86);
  ctx.lineTo(w * 0.9, h * 0.86);
  ctx.lineTo(w * 0.86, h * 0.92);
  ctx.lineTo(w * 0.76, h * 0.92);
  ctx.fill();
  ctx.strokeStyle = "#7a4a22";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.74, h * 0.88);
  ctx.lineTo(w * 0.7, h * 0.95);
  ctx.moveTo(w * 0.88, h * 0.88);
  ctx.lineTo(w * 0.92, h * 0.95);
  ctx.stroke();
  // palms
  const palm = (x: number, base: number, size: number) => {
    ctx.strokeStyle = "#5a3a1e";
    ctx.lineWidth = size * 0.07;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(
      x + size * 0.2,
      base - size * 0.5,
      x + size * 0.1,
      base - size,
    );
    ctx.stroke();
    ctx.fillStyle = "#2f6a34";
    for (let k = 0; k < 7; k++) {
      ctx.save();
      ctx.translate(x + size * 0.1, base - size);
      ctx.rotate(-1.2 + k * 0.4);
      ctx.beginPath();
      ctx.ellipse(size * 0.32, 0, size * 0.34, size * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };
  palm(w * 0.07, h * 0.9, h * 0.5);
  palm(w * 0.13, h * 0.92, h * 0.38);
  palm(w * 0.94, h * 0.84, h * 0.42);
  // a nipa hut
  ctx.fillStyle = "#a8794a";
  ctx.fillRect(w * 0.47, h * 0.7, w * 0.07, h * 0.1);
  ctx.fillStyle = "#c9a35a";
  ctx.beginPath();
  ctx.moveTo(w * 0.45, h * 0.7);
  ctx.lineTo(w * 0.505, h * 0.6);
  ctx.lineTo(w * 0.56, h * 0.7);
  ctx.fill();
  // the greeting, in white paint with a dark edge
  ctx.font = `800 ${h * 0.2}px ${HAND}`;
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#7a2a1a";
  ctx.fillStyle = "#fff6dc";
  ctx.strokeText("Mabuhay!", w * 0.04, h * 0.2);
  ctx.fillText("Mabuhay!", w * 0.04, h * 0.2);
}

/** The flag of the Philippines on the right wall: blue over red, a white triangle and a gold sun. */
function drawFlag(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#0038a8";
  ctx.fillRect(0, 0, w, h / 2);
  ctx.fillStyle = "#ce1126";
  ctx.fillRect(0, h / 2, w, h / 2);
  ctx.fillStyle = "#fcfcfc";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.5, h / 2);
  ctx.lineTo(0, h);
  ctx.fill();
  ctx.fillStyle = "#fcd116";
  ctx.beginPath();
  ctx.arc(w * 0.17, h / 2, h * 0.11, 0, Math.PI * 2);
  ctx.fill();
}

/** A food-safety "GRADE A" card (a local copy; other rooms use `drawGrade` from ./wave2/signs.ts). */
function drawGrade(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#1f58a0";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#f4f4f0";
  ctx.fillRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88);
  ctx.fillStyle = "#1f58a0";
  ctx.font = `800 ${h * 0.12}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.fillText("GRADE", w / 2, h * 0.2);
  ctx.font = `800 ${h * 0.6}px ${PRINT}`;
  ctx.fillText("A", w / 2, h * 0.72);
  ctx.font = `700 ${h * 0.07}px ${PRINT}`;
  ctx.fillText("DEPARTMENT OF HEALTH", w / 2, h * 0.87);
}

/** The wall TV: two figures in a drama close-up with a Filipino subtitle. */
function drawTv(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#27324e");
  g.addColorStop(1, "#6a3a52");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // two figures in a teleserye close-up
  ctx.fillStyle = "#d9a07a";
  ctx.beginPath();
  ctx.arc(w * 0.38, h * 0.38, h * 0.16, 0, Math.PI * 2);
  ctx.arc(w * 0.62, h * 0.4, h * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a1418";
  ctx.beginPath();
  ctx.arc(w * 0.38, h * 0.32, h * 0.16, Math.PI, 0);
  ctx.arc(w * 0.62, h * 0.34, h * 0.15, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#b8344a";
  ctx.fillRect(w * 0.26, h * 0.56, w * 0.24, h * 0.44);
  ctx.fillStyle = "#2f5a8a";
  ctx.fillRect(w * 0.52, h * 0.56, w * 0.24, h * 0.44);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(w * 0.1, h * 0.82, w * 0.8, h * 0.12);
  ctx.fillStyle = "#fff6c8";
  ctx.font = `600 ${h * 0.075}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.fillText("Hindi ako aalis, Mahal.", w / 2, h * 0.9);
}

/** A cork-brown bulletin board of pinned notices and a "balikbayan box" caption. */
function drawBulletin(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#b58a56";
  ctx.fillRect(0, 0, w, h);
  const rnd = seeded(5);
  const colors = [
    "#f4f0e4",
    "#f6d84a",
    "#e86a8a",
    "#7ac0e0",
    "#f4f0e4",
    "#98d27a",
  ];
  for (let i = 0; i < 9; i++) {
    const x = rnd() * (w - 70);
    const y = rnd() * (h - 80);
    ctx.save();
    ctx.translate(x + 30, y + 35);
    ctx.rotate((rnd() - 0.5) * 0.2);
    ctx.fillStyle = colors[i % colors.length] ?? "#f4f0e4";
    ctx.fillRect(-30, -35, 60, 70);
    ctx.fillStyle = "rgba(40,30,20,0.55)";
    for (let l = 0; l < 4; l++)
      ctx.fillRect(-24, -26 + l * 11, 36 + rnd() * 10, 3);
    ctx.fillStyle = "#c2281e";
    ctx.beginPath();
    ctx.arc(0, -32, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#2a1a10";
  ctx.font = `700 22px ${HAND}`;
  ctx.fillText("Balikbayan box pick-up", 12, h - 10);
}

/** The drink cooler's header strip (juices, soda, water). */
function drawCoolerHead(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#e8e3d3";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1c6a8a";
  ctx.font = `800 ${h * 0.62}px ${PRINT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText("BUKO JUICE · SODA · TUBIG", w / 2, h / 2, w * 0.94);
}

/** The "cash only" card by the register. */
function drawCashOnly(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#fbf6e4";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#b3261e";
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.fillStyle = "#b3261e";
  ctx.font = `800 ${h * 0.36}px ${HAND}`;
  ctx.textAlign = "center";
  ctx.fillText("CASH ONLY", w / 2, h * 0.5);
  ctx.fillStyle = "#2a1a10";
  ctx.font = `700 ${h * 0.24}px ${HAND}`;
  ctx.fillText("ATM sa kanto", w / 2, h * 0.82);
}

/** The kitchen door's "staff only" sign with a bilingual handwashing reminder. */
function drawStaffOnly(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#e8e4d8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#2a2a2a";
  ctx.font = `800 ${h * 0.34}px ${PRINT}`;
  ctx.textAlign = "center";
  ctx.fillText("STAFF ONLY", w / 2, h * 0.42);
  ctx.font = `600 ${h * 0.2}px ${PRINT}`;
  ctx.fillText("Wash hands. Hugasan ang kamay.", w / 2, h * 0.78, w * 0.9);
}

/** Everything static in the room, merged: counter, steam table, shelves,
 * cooler, tables, lights, wall dressing. */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(41);
  const steelC = "#c6cacd";

  // ---- steam table: laminate cabinet, stainless top, tray rail, pans
  const sw = SX1 - SX0;
  const smid = (SX0 + SX1) / 2;
  kit.box("gloss", "#a03a22", [smid, 0.43, -0.88], [sw, 0.86, 0.66]);
  kit.box("matte", "#26211e", [smid, 0.05, -0.56], [sw, 0.1, 0.03]);
  kit.box("metal", steelC, [smid, TOP, -0.88], [sw + 0.04, 0.04, 0.72]);
  // the laminate's panel seams
  for (let i = 1; i < 8; i++)
    kit.box(
      "matte",
      "#7a2e1c",
      [SX0 + i * 0.6, 0.45, -0.553],
      [0.012, 0.8, 0.008],
    );
  // tray slide on two rods
  for (const y of [0.74, 0.8])
    kit.piece("metal", BOX, "#cfd2d6", [smid, y, -0.5], [sw, 0.018, 0.018]);
  for (let i = 0; i <= 4; i++)
    kit.box(
      "metal",
      "#cfd2d6",
      [SX0 + 0.1 + (i * (sw - 0.2)) / 4, 0.77, -0.55],
      [0.02, 0.1, 0.1],
    );
  // nine hot pans with food
  PANS.forEach((p, i) => {
    const x = SX0 + 0.32 + i * 0.54;
    kit.box("metal", "#b7bcc0", [x, TOP + 0.05, -0.88], [0.5, 0.07, 0.46]);
    kit.box("gloss", p.sauce, [x, TOP + 0.082, -0.88], [0.45, 0.03, 0.41]);
    // pieces packed to a heap: bigger toward the middle of the pan
    for (let k = 0; k < p.n * 2; k++) {
      const c = p.bits[k % p.bits.length] ?? p.sauce;
      const ax = (rnd() - 0.5) * 0.36;
      const az = (rnd() - 0.5) * 0.32;
      const heap = 1 - Math.hypot(ax / 0.18, az / 0.16) * 0.4;
      const r = (p.big ? 0.075 : 0.045 + rnd() * 0.03) * Math.max(heap, 0.5);
      kit.piece(
        "gloss",
        BIT,
        c,
        [x + ax, TOP + 0.1 + r * 0.5 * heap, -0.88 + az],
        [r * 2, r * (p.big ? 1.5 : 1.2), r * 2],
      );
    }
    // a serving spoon leaning in the pan
    kit.cyl(
      "metal",
      "#d4d7da",
      [x + 0.17, TOP + 0.17, -0.97],
      0.012,
      0.28,
      [0.3, 0, 0.35],
    );
  });
  // sneeze guard on stainless posts, with the heat lamps under its hood
  const posts = [SX0 + 0.02, smid, SX1 - 0.02];
  for (const px of posts)
    kit.cyl("metal", "#cfd2d6", [px, 1.2, -0.6], 0.022, 0.6);
  kit.box("metal", "#bfc4c8", [smid, 1.52, -0.84], [sw + 0.06, 0.05, 0.55]);
  for (let i = 0; i < 9; i++) {
    const x = SX0 + 0.32 + i * 0.54;
    kit.sphere(
      "glow",
      new THREE.Color("#ff8a2a").multiplyScalar(2.2),
      [x, 1.47, -0.84],
      [0.08, 0.07, 0.08],
    );
  }
  kit.mat(GLASS, FACE, [smid, 1.2, -0.6], [sw, 0.42, 1], [-0.28, 0, 0]);

  // ---- cashier end: laminate counter, register spot, tip jar, to-go boxes
  kit.box(
    "gloss",
    "#a03a22",
    [(SX1 + CX1) / 2, 0.45, -0.88],
    [CX1 - SX1, 0.9, 0.66],
  );
  kit.box(
    "gloss",
    "#d8ccb4",
    [(SX1 + CX1) / 2, 0.92, -0.88],
    [CX1 - SX1 + 0.02, 0.04, 0.72],
  );
  kit.box(
    "matte",
    "#26211e",
    [(SX1 + CX1) / 2, 0.05, -0.56],
    [CX1 - SX1, 0.1, 0.03],
  );
  // to-go clamshell boxes, stacked, and a bag of lids
  for (let i = 0; i < 4; i++)
    kit.box(
      "gloss",
      "#f4f1ea",
      [3.15, 0.97 + i * 0.07, -1.0],
      [0.26, 0.07, 0.2],
    );
  for (let i = 0; i < 3; i++)
    kit.box(
      "gloss",
      "#f4f1ea",
      [2.82, 0.97 + i * 0.07, -1.08],
      [0.26, 0.07, 0.2],
    );
  // tip jar: a glass jar with a few bills in it
  kit.cyl("gloss", "#d9ece8", [2.62, 1.03, -0.62], 0.11, 0.17);
  kit.box(
    "matte",
    "#7fae72",
    [2.62, 1.0, -0.62],
    [0.05, 0.09, 0.03],
    [0, 0.4, 0.2],
  );
  kit.cyl("matte", "#b3261e", [2.62, 1.125, -0.62], 0.115, 0.02);
  napkinBox(kit, [2.85, 0.94, -0.65]);
  // a paper menu stand and the cash-only card
  kit.box("matte", "#2a2522", [1.95, 0.97, -0.62], [0.2, 0.06, 0.1]);
  kit.mat(
    sign("cash-only", 256, 100, drawCashOnly),
    FACE,
    [2.2, 1.12, -0.5],
    [0.3, 0.12, 1],
  );

  // ---- back wall: price board, rice cookers, shelf, cooler, door, clock
  kit.box("matte", "#241f1b", [0, 2.2, -2.06], [3.64, 0.88, 0.07]);
  kit.mat(
    sign("turo-menu", 1536, 384, drawMenu, 0.7),
    FACE,
    [0, 2.2, -2.02],
    [3.5, 0.74, 1],
  );
  kit.box("metal", "#bfc4c8", [-0.2, 0.86, -1.97], [3.0, 0.04, 0.26]);
  for (let i = 0; i < 6; i++)
    kit.box(
      "metal",
      "#aeb3b8",
      [-1.6 + i * 0.58, 0.45, -1.97],
      [0.03, 0.86, 0.03],
    );
  kit.box("matte", "#cfcbbf", [-0.2, 0.3, -1.97], [3.0, 0.02, 0.26]);
  for (const [i, x] of [-1.35, -0.8, -0.25].entries()) {
    kit.cyl("gloss", "#e9e6dc", [x, 1.02, -1.97], 0.34, 0.26);
    kit.cyl("gloss", "#b3302a", [x, 1.17, -1.97], 0.35, 0.05);
    kit.sphere(
      "glow",
      new THREE.Color(i === 1 ? "#ffb347" : "#7dff7d").multiplyScalar(0.9),
      [x + 0.1, 1.04, -1.8],
      [0.025, 0.025, 0.025],
    );
  }
  // sauce jugs and a stack of plastic bags by the cookers
  bottle(kit, [0.95, 0.88, -1.97], "#7a4a1c", "#b3261e", 0.3, 0.09);
  bottle(kit, [1.12, 0.88, -1.97], "#1f1a16", "#2f7a3a", 0.3, 0.09);
  kit.box("matte", "#e0dccf", [1.3, 0.92, -1.97], [0.2, 0.06, 0.16]);
  // wire shelving with stock
  const tops = steelShelf(kit, [-2.3, -1.85], [1.3, 0.4, 2.15], 5);
  tops.forEach((y, row) => {
    for (let k = 0; k < 6; k++) {
      const x = -2.85 + k * 0.22 + rnd() * 0.04;
      if (row === 0)
        kit.box("matte", "#d8d0b8", [x, y + 0.1, -1.85], [0.2, 0.2, 0.3]);
      else if (row === 1)
        kit.box(
          "gloss",
          "#f4f1ea",
          [x, y + 0.09 + (k % 3) * 0.0, -1.85],
          [0.2, 0.18, 0.28],
        );
      else if (row === 2)
        kit.cyl(
          "gloss",
          ["#c24a2a", "#2f7a3a", "#d9a82e", "#7a4a1c"][k % 4] ?? "#c24a2a",
          [x, y + 0.1, -1.85],
          0.11,
          0.2,
        );
      else if (row === 3)
        kit.box("matte", "#b88a52", [x, y + 0.08, -1.85], [0.2, 0.16, 0.26]);
      else kit.box("matte", "#e8e4d4", [x, y + 0.05, -1.85], [0.2, 0.1, 0.3]);
    }
  });
  // glass-door drink cooler
  kit.box("matte", "#2a2e32", [-3.5, 1.0, -1.7], [0.9, 2.0, 0.7]);
  kit.box(
    "glow",
    new THREE.Color("#d6e8f2").multiplyScalar(0.9),
    [-3.5, 1.0, -1.348],
    [0.78, 1.7, 0.004],
  );
  for (let r = 0; r < 5; r++)
    for (let k = 0; k < 5; k++) {
      const c =
        ["#e0852a", "#d93a2a", "#e8d03a", "#3a9a52", "#f0f0f0"][(r + k) % 5] ??
        "#fff";
      kit.cyl(
        "gloss",
        c,
        [-3.8 + k * 0.15, 0.4 + r * 0.31, -1.352],
        0.07,
        0.22,
      );
    }
  kit.mat(
    sign("cooler-head", 512, 64, drawCoolerHead, 0.9),
    FACE,
    [-3.5, 1.9, -1.347],
    [0.78, 0.1, 1],
  );
  // the kitchen door with its porthole, a sign, the clock
  kit.box("matte", "#d1c4a0", [2.5, 1.02, -2.06], [0.95, 2.05, 0.06]);
  kit.box("matte", "#a89a76", [2.5, 1.02, -2.025], [0.99, 2.09, 0.01]);
  kit.piece(
    "glow",
    CYL,
    new THREE.Color("#fff0c0"),
    [2.5, 1.55, -2.02],
    [0.26, 0.01, 0.26],
    [Math.PI / 2, 0, 0],
  );
  kit.cyl("metal", "#c6cacd", [2.2, 1.0, -2.0], 0.04, 0.012, [
    Math.PI / 2,
    0,
    0,
  ]);
  kit.mat(
    sign("staff-only", 384, 96, drawStaffOnly),
    FACE,
    [2.5, 1.95, -2.02],
    [0.5, 0.12, 1],
  );
  wallClock(kit, [1.45, 2.35, -2.1]);

  // ---- a floor trash bin and a mop bucket by the back right corner
  kit.cyl("matte", "#3f4a45", [3.55, 0.36, -1.75], 0.42, 0.72);
  kit.cyl("matte", "#2f3733", [3.55, 0.74, -1.75], 0.44, 0.04);
  kit.cyl("gloss", "#e8c23a", [3.55, 0.2, -1.2], 0.32, 0.4);
  kit.cyl("metal", "#aeb3b8", [3.55, 0.85, -1.2], 0.024, 1.3, [0, 0, 0.1]);

  // ---- side walls: the mural, TV, flag, bulletin board, grade card
  kit.mat(
    sign("turo-mural", 1360, 520, drawMural),
    FACE,
    [-4.06, 1.92, 2.5],
    [3.5, 1.3, 1],
    [0, Math.PI / 2, 0],
  );
  kit.box("matte", "#3b2a1c", [-4.075, 1.92, 2.5], [0.02, 1.34, 3.54]);
  kit.box("matte", "#17181a", [4.05, 2.0, 1.4], [0.05, 0.66, 1.12]);
  kit.mat(
    sign("turo-tv", 640, 360, drawTv, 0.9),
    FACE,
    [4.02, 2.0, 1.4],
    [1.04, 0.58, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.box("metal", "#2b2b2e", [4.03, 1.62, 1.4], [0.04, 0.06, 0.5]);
  kit.mat(
    sign("turo-flag", 300, 180, drawFlag),
    FACE,
    [4.06, 1.85, 3.2],
    [0.9, 0.54, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("turo-board", 400, 280, drawBulletin),
    FACE,
    [4.06, 1.65, 4.3],
    [0.7, 0.5, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("turo-grade", 200, 200, drawGrade, 0.25),
    FACE,
    [4.06, 1.55, 5.05],
    [0.3, 0.3, 1],
    [0, -Math.PI / 2, 0],
  );
  // a red fire extinguisher on the left wall by the door
  kit.cyl("gloss", "#c2281e", [-3.98, 0.95, 5.0], 0.13, 0.42);
  kit.cyl("matte", "#1c1a18", [-3.98, 1.2, 5.0], 0.06, 0.1);

  // ---- laminate four-tops: top, edge band, pedestal and cross feet
  for (const [x, z] of FOOD_TABLES) {
    kit.box("gloss", "#c8a468", [x, 0.755, z], [0.88, 0.025, 0.88]);
    kit.box("matte", "#2b2520", [x, 0.735, z], [0.9, 0.02, 0.9]);
    kit.cyl("metal", "#9aa0a6", [x, 0.37, z], 0.07, 0.72);
    kit.box("metal", "#9aa0a6", [x, 0.02, z], [0.56, 0.03, 0.07]);
    kit.box("metal", "#9aa0a6", [x, 0.02, z], [0.07, 0.03, 0.56]);
    napkinBox(kit, [x + 0.27, 0.77, z - 0.27]);
    bottle(kit, [x - 0.28, 0.77, z - 0.3], "#9a5a1a", "#b3261e");
    bottle(kit, [x - 0.2, 0.77, z - 0.3], "#2a160c", "#2f7a3a", 0.16);
    bottle(kit, [x - 0.12, 0.77, z - 0.3], "#d8c9a0", "#f1eee6", 0.17);
    kit.cyl("gloss", "#f1eee6", [x + 0.05, 0.8, z - 0.32], 0.03, 0.06);
    kit.cyl("gloss", "#2a2522", [x + 0.1, 0.8, z - 0.32], 0.03, 0.06);
  }
  contactShadows(kit, [
    ...FOOD_TABLES.map(([x, z]) => [x, z, 2.2, 1.8] as const),
    [3.55, -1.75, 0.8, 0.8] as const,
    [-3.5, -1.7, 1.2, 0.9] as const,
    [-2.3, -1.85, 1.5, 0.6] as const,
  ]);

  // ---- ceiling troffers over the whole room, 4000 K and a little green
  for (const z of [-1.0, 1.2, 3.4, 5.0])
    for (const x of [-1.8, 1.8])
      troffer(
        kit,
        [x, H, z],
        [1.2, 0.6],
        new THREE.Color("#eef7e4").multiplyScalar(2.2),
      );

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/**
 * The turo-turo's own pieces: the merged static kit, instanced chairs (table 1
 * has two; the other tables are four-tops), the Meshy dishes on the tables, a
 * register, pots and a wet-floor sign.
 */
function Fitout(): JSX.Element {
  const group = useMemo(buildKit, []);
  useEffect(() => () => disposeGroup(group), [group]);
  const chairs = useMemo(
    () =>
      FOOD_TABLES.flatMap(([x, z], i) => [
        [x - 0.72, 0, z, Math.PI / 2] as const,
        [x + 0.72, 0, z, -Math.PI / 2] as const,
        ...(i === 1
          ? []
          : [[x, 0, z - 0.62, 0] as const, [x, 0, z + 0.62, Math.PI] as const]),
      ]),
    [],
  );
  const meals = useMemo<readonly DishAt[]>(
    () =>
      (["adobo", "sinigang", "lumpia"] as const).map((dish, i) => {
        const [x, z] = FOOD_TABLES[i] ?? [0, 0];
        return { dish, x: x - 0.1, y: 0.775, z: z + 0.15 };
      }),
    [],
  );
  return (
    <>
      <primitive object={group} />
      <Dishes items={meals} scale={1.1} />
      <FoodSet
        model="plastic_monobloc_chair_01"
        width={0.52}
        depth={0.5}
        height={0.86}
        at={chairs}
      />
      <FoodSet
        model="CashRegister_01"
        width={0.4}
        depth={0.36}
        height={0.34}
        at={[[2.28, 0.94, -0.9, 0]]}
      />
      <FoodSet
        model="pot_enamel_01"
        width={0.3}
        depth={0.3}
        height={0.2}
        at={[
          [0.55, 0.9, -1.97, 0],
          [1.2, 0.9, -1.97, 0.8],
        ]}
      />
      <FoodSet
        model="WetFloorSign_01"
        width={0.3}
        depth={0.3}
        height={0.62}
        at={[[-1.3, 0, 4.75, 0.5]]}
      />
    </>
  );
}

/**
 * The turo-turo: a point-and-eat Filipino kitchen with a steam table, a
 * price board, a mural and a cashier behind the counter.
 */
export function FilipinoJoint({
  onPick,
}: {
  onPick: PickHandler;
}): JSX.Element {
  if (!VENUE)
    throw new Error("Point and Eat Kitchen is missing from the venues");
  return (
    <RealFoodRoom
      venue={VENUE}
      shell={SHELL}
      staff={{
        name: "Tita Nena",
        role: "cashier",
        seed: 41,
        look: {
          skin: "#94603f",
          hairStyle: "buns",
          hairColor: "#1b1014",
          lips: "lips-hot-pink-glam",
          brows: "brows-sculpted-espresso",
          outfit: "blouse",
          outfitColor: "#ffb02e",
          shadow: "#ff2f9a",
        },
      }}
      onPick={onPick}
    >
      <Fitout />
    </RealFoodRoom>
  );
}
