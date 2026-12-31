// Skyline Supply's static fit-out as one merged group. A Queens-style bodega
// grown to a corner market: mustard walls over a green wainscot, scuffed tile
// under 4500 K troffers in a drop ceiling, gondola shelving with shelf-edge
// price strips and hanging aisle signs, a glass-door cooler wall along the
// back lit 6000 K, a deli and coffee counter on the east wall, two checkouts
// with a lotto display, a cat bed, gum racks and a card reader, a produce
// stand, a newspaper rack, signs in marker. The goods on the shelves are the
// room's own instanced props. Built once in `useMemo` by ../Market.tsx. All
// names are invented. Layout comes from src/game/venues/dining/market.ts.
// Axes: +x east, +z south (the door), -z north (the freezer wall).

import * as THREE from "three";
import {
  AISLES,
  BOUNDS,
  CHECKOUTS,
  DELI,
  FREEZERS,
  PRODUCE,
  SHELF_DEPTH,
} from "../../../../game/venues/dining/market.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  FACE,
  GLASS,
  Kit,
  PRINT,
  UP,
  contactShadows,
  seeded,
  troffer,
  wearMaterial,
} from "../food/real/kit.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import {
  COLD,
  STICK,
  TUBE,
  atlas,
  cellQuad,
  chalkboard,
  fit,
  paperSign,
} from "../../real/shop.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x) and depth (z) in meters. */
const W = x1 - x0;
const D = z1 - z0;
/** Floor to the drop ceiling, in meters. */
export const H = 2.8;
/** The shelf boards' top heights in meters, floor up; ../Market.tsx stocks goods on them. */
export const SHELF_LEVELS = [0.25, 0.75, 1.25, 1.75] as const;
/** Height of a gondola's steel back, in meters (the header board sits on top). */
export const SHELF_H = 2.1;
/** Shared palette: shelf and fixture steel, the mustard wall and the green wainscot. */
const STEEL = "#aab3bc";
const MUSTARD = "#e0bf45";
const GREEN = "#2f6a50";
/** A chunky 8-sided cylinder for cans, cups and urns. */
const CUP = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
/** A low-poly squashable sphere for the cat's body and head. */
const BLOB = new THREE.SphereGeometry(0.5, 6, 4);

/**
 * Speckled drop-ceiling tiles, one 0.6 m tile per texture repeat. The caller
 * owns the material and its map (dispose both).
 */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  const rnd = seeded(77);
  const map = canvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = "#d6d2c4";
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 800; i++) {
        ctx.fillStyle = `rgba(70,64,52,${0.04 + rnd() * 0.1})`;
        ctx.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 2, 1);
      }
      ctx.strokeStyle = "#e8e5da";
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, 128, 128);
    },
    [W / 0.6, D / 0.6],
  );
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
}

/**
 * A tiled shelf-edge price strip for a shelf `len` meters long: cream with
 * four colored tags per 0.5 m repeat (so a tag about every 0.125 m).
 */
function stripMaterial(len: number): THREE.MeshStandardMaterial {
  const map = canvasTex(
    128,
    16,
    (ctx) => {
      ctx.fillStyle = "#f3ecc8";
      ctx.fillRect(0, 0, 128, 16);
      const tags = ["#d8402f", "#f2c230", "#2f6db0", "#3a9d5d"];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = tags[i] ?? "#d8402f";
        ctx.fillRect(i * 32 + 4, 3, 22, 10);
        ctx.fillStyle = "#201a10";
        ctx.fillRect(i * 32 + 8, 6, 12, 2);
      }
    },
    [len / 0.5, 1],
  );
  return new THREE.MeshStandardMaterial({ map, roughness: 0.6 });
}

/** Aisle sign texts, one per atlas cell; only cells 0, 2, 4, 6 (even) are hung, one per aisle. */
const SIGNS = [
  "snacks & chips",
  "drinks",
  "canned goods",
  "bread & cereal",
  "household",
  "candy",
  "baby & pets",
  "frozen",
];

/** The hanging aisle signs, 2 by 4 cells. */
function aisleSigns() {
  const colors = [
    "#d8402f",
    "#2f6db0",
    "#3a9d5d",
    "#e07a2f",
    "#7a4a8a",
    "#d889a4",
    "#8a6a3a",
    "#4a7fb0",
  ];
  return atlas("market-aisles", 2, 4, 320, 96, (ctx, i, x, y, w, h) => {
    ctx.fillStyle = colors[i] ?? "#2f6db0";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#fff6e0";
    ctx.textAlign = "center";
    const t = (SIGNS[i] ?? "").toUpperCase();
    fit(ctx, t, PRINT, 40, w - 30, "bold");
    ctx.fillText(t, x + w / 2, y + h * 0.64);
  });
}

/**
 * A scratch-off lotto panel: a 4 by 3 grid of bright tickets, all invented
 * games (no real lottery brands). Decor only; nothing here can be played.
 */
function lottoPanel() {
  const names = [
    "LUCKY 7",
    "GOLD RUSH",
    "CASH POP",
    "TRIPLE SUN",
    "FAST 5",
    "MEGA FUN",
    "WILD CHERRY",
    "DOUBLER",
    "BIG BREAK",
    "LUCKY DAY",
    "JACKPOT JR",
    "HOT 8",
  ];
  const cols = [
    "#d8402f",
    "#f2c230",
    "#2f9a5a",
    "#2f6db0",
    "#e07a2f",
    "#7a4a8a",
  ];
  return atlas("market-lotto", 4, 3, 96, 96, (ctx, i, x, y, w, h) => {
    ctx.fillStyle = cols[i % cols.length] ?? "#d8402f";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#fff6e0";
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 36, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#201a10";
    ctx.textAlign = "center";
    fit(ctx, names[i] ?? "", PRINT, 15, w - 10, "bold");
    ctx.fillText(names[i] ?? "", x + w / 2, y + h - 14);
  });
}

/**
 * One cooler door centered at x = `cx`, `w` wide, against the back wall:
 * aluminum frame, a cold lit back, glass, and three shelves of invented cans
 * and bottles (cans stand at random heights, some bottles with a neck).
 */
function coolerDoor(kit: Kit, rnd: () => number, cx: number, w: number) {
  const front = FREEZERS.z1;
  kit.box(
    "metal",
    "#b7bcc0",
    [cx - w / 2, 1.2, front + 0.02],
    [0.05, 2.4, 0.05],
  );
  kit.piece(
    "glow",
    FACE,
    COLD,
    [cx, 1.2, FREEZERS.z0 + 0.03],
    [w - 0.05, 2.3, 1],
  );
  const canColors = [
    "#d8402f",
    "#2f6db0",
    "#f2c230",
    "#3a9d5d",
    "#e07a2f",
    "#d889a4",
    "#7a4a8a",
    "#e8e4d6",
  ];
  for (const y of [0.3, 0.88, 1.46]) {
    kit.box(
      "metal",
      "#cfd3d6",
      [cx, y, FREEZERS.z0 + 0.35],
      [w - 0.06, 0.02, 0.7],
    );
    const n = Math.floor((w - 0.2) / 0.1);
    for (let i = 0; i < n; i++) {
      const col = canColors[Math.floor(rnd() * canColors.length)] ?? "#d8402f";
      const px = cx - (n - 1) * 0.05 + i * 0.1;
      if (rnd() < 0.5)
        kit.piece(
          "gloss",
          CUP,
          col,
          [px, y + 0.09, front - 0.12],
          [0.065, 0.17, 0.065],
        );
      else {
        kit.piece(
          "gloss",
          CUP,
          col,
          [px, y + 0.12, front - 0.12],
          [0.075, 0.2, 0.075],
        );
        kit.piece(
          "gloss",
          CUP,
          col,
          [px, y + 0.27, front - 0.12],
          [0.03, 0.1, 0.03],
        );
      }
    }
  }
  kit.mat(GLASS, BOX, [cx, 1.2, front + 0.03], [w - 0.06, 2.3, 0.02]);
  kit.box(
    "metal",
    "#8e9498",
    [cx + w / 2 - 0.1, 1.2, front + 0.07],
    [0.025, 0.6, 0.03],
  );
}

/** A tabby asleep on a round bed: a loaf of body, a head, ears and a tail. */
function cat(kit: Kit, x: number, y: number, z: number) {
  kit.piece("matte", CUP, "#8a6a4a", [x, y + 0.04, z], [0.46, 0.08, 0.46]);
  kit.piece("matte", BLOB, "#d9902f", [x, y + 0.14, z], [0.34, 0.2, 0.22]);
  kit.piece(
    "matte",
    BLOB,
    "#d9902f",
    [x - 0.15, y + 0.16, z + 0.04],
    [0.16, 0.14, 0.15],
  );
  for (const dz of [-0.04, 0.05])
    kit.piece(
      "matte",
      new THREE.ConeGeometry(0.5, 1, 4),
      "#d9902f",
      [x - 0.16, y + 0.26, z + dz],
      [0.05, 0.07, 0.05],
    );
  kit.piece(
    "matte",
    BLOB,
    "#f2e0c0",
    [x + 0.12, y + 0.1, z + 0.1],
    [0.14, 0.08, 0.06],
  );
}

/**
 * Everything in the shop as one merged group (no ceiling; see
 * `ceilingMaterial`). The caller owns it and disposes it (`disposeGroup`).
 * Deterministic: seeded random, so every visit looks the same.
 */
export function buildMarket(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(4242);
  const wall = surface("painted_plaster_wall", {
    scale: 0.5,
    color: MUSTARD,
    roughness: 0.9,
  });
  const aisleMat = aisleSigns();

  // shell: mustard walls over a green wainscot with a cap rail and a base
  kit.mat(wall, BOX, [0, H / 2, z0 - 0.15], [W + 0.4, H, 0.3]);
  for (const x of [x0 - 0.15, x1 + 0.15])
    kit.mat(wall, BOX, [x, H / 2, (z0 + z1) / 2], [0.3, H, D]);
  kit.box("matte", GREEN, [0, 0.55, z0 + 0.02], [W, 1.1, 0.04]);
  for (const x of [x0 + 0.02, x1 - 0.02])
    kit.box("matte", GREEN, [x, 0.55, (z0 + z1) / 2], [0.04, 1.1, D]);
  kit.box("matte", "#efe6c8", [0, 1.12, z0 + 0.03], [W, 0.04, 0.07]);
  for (const x of [x0 + 0.03, x1 - 0.03])
    kit.box("matte", "#efe6c8", [x, 1.12, (z0 + z1) / 2], [0.07, 0.04, D]);
  // a red stripe near the ceiling, as bodegas paint
  kit.box("matte", "#c8261f", [0, 2.55, z0 + 0.025], [W, 0.1, 0.03]);
  for (const x of [x0 + 0.025, x1 - 0.025])
    kit.box("matte", "#c8261f", [x, 2.55, (z0 + z1) / 2], [0.03, 0.1, D]);

  kit.mat(wearMaterial(), UP, [0, 0.004, (z0 + z1) / 2], [W - 0.2, 1, D - 0.2]);
  contactShadows(kit, [
    ...AISLES.map((a): [number, number, number, number] => [
      a.x,
      (a.z0 + a.z1) / 2,
      1.5,
      a.z1 - a.z0 + 0.6,
    ]),
    ...CHECKOUTS.map((c): [number, number, number, number] => [
      c.x,
      (c.z0 + c.z1) / 2,
      1.5,
      c.z1 - c.z0 + 0.5,
    ]),
  ]);

  // gondola shelving: a steel back, boards with price strips, a header sign
  for (const a of AISLES) {
    const len = a.z1 - a.z0;
    const cz = (a.z0 + a.z1) / 2;
    const strip = stripMaterial(len);
    kit.box("metal", STEEL, [a.x, SHELF_H / 2, cz], [0.05, SHELF_H, len]);
    kit.box("matte", "#3a3d40", [a.x, 0.08, cz], [SHELF_DEPTH, 0.16, len]);
    for (const y of SHELF_LEVELS) {
      kit.box("metal", STEEL, [a.x, y - 0.02, cz], [SHELF_DEPTH, 0.04, len]);
      for (const s of [-1, 1])
        kit.mat(
          strip,
          new THREE.PlaneGeometry(len, 0.04),
          [a.x + s * (SHELF_DEPTH / 2 + 0.002), y - 0.03, cz],
          [1, 1, 1],
          [0, s * (Math.PI / 2), 0],
        );
    }
    for (const s of [-1, 1]) {
      kit.box(
        "matte",
        [MUSTARD, "#c8261f", "#2f6db0", "#3a9d5d"][AISLES.indexOf(a) % 4] ??
          MUSTARD,
        [a.x + s * 0.04, SHELF_H + 0.2, cz],
        [0.03, 0.4, len],
      );
    }
    kit.box(
      "metal",
      STEEL,
      [a.x, SHELF_H + 0.01, a.z1],
      [SHELF_DEPTH, 0.02, 0.05],
    );
    // the hanging sign over the aisle's front end, facing the door
    const i = AISLES.indexOf(a);
    for (const e of [-0.4, 0.4])
      kit.piece(
        "matte",
        STICK,
        "#222",
        [a.x + e, H - 0.25, a.z1 + 0.5],
        [0.012, 0.5, 0.012],
      );
    kit.mat(
      aisleMat,
      cellQuad(2, 4, i * 2, 0.92, 0.28),
      [a.x, H - 0.55, a.z1 + 0.5],
      [1, 1, 1],
    );
    kit.mat(
      aisleMat,
      cellQuad(2, 4, i * 2, 0.92, 0.28),
      [a.x, H - 0.55, a.z1 + 0.5 - 0.015],
      [1, 1, 1],
      [0, Math.PI, 0],
    );
  }

  // the cooler wall along the back: twelve glass doors lit cold
  kit.box(
    "metal",
    "#b7bcc0",
    [0, 2.55, FREEZERS.z1 - 0.05],
    [FREEZERS.x1 - FREEZERS.x0, 0.25, 0.7],
  );
  kit.box(
    "matte",
    "#2b2f33",
    [0, 0.07, (FREEZERS.z0 + FREEZERS.z1) / 2],
    [FREEZERS.x1 - FREEZERS.x0, 0.14, FREEZERS.z1 - FREEZERS.z0],
  );
  for (const sx of [FREEZERS.x0, FREEZERS.x1])
    kit.box(
      "metal",
      "#b7bcc0",
      [sx, 1.2, (FREEZERS.z0 + FREEZERS.z1) / 2],
      [0.05, 2.4, FREEZERS.z1 - FREEZERS.z0],
    );
  const cw = (FREEZERS.x1 - FREEZERS.x0) / 12;
  for (let i = 0; i < 12; i++)
    coolerDoor(kit, rnd, FREEZERS.x0 + cw * (i + 0.5), cw);
  kit.mat(
    paperSign(
      "market-cold",
      512,
      64,
      "#1f3a5a",
      "#f6f0d8",
      ["COLD DRINKS · ICE · MILK"],
      { font: PRINT },
    ),
    FACE,
    [0, 2.56, FREEZERS.z1 + 0.31],
    [4.2, 0.2, 1],
  );

  // the deli and coffee counter on the east wall, customers on the west side
  const dz = (DELI.z0 + DELI.z1) / 2;
  const dl = DELI.z1 - DELI.z0;
  kit.box("matte", "#9aa3ae", [DELI.x0 + 0.5, 0.47, dz], [1.0, 0.94, dl]);
  kit.box(
    "gloss",
    "#d8d4c8",
    [DELI.x0 + 0.5, 0.96, dz],
    [1.04, 0.04, dl + 0.04],
  );
  kit.box("matte", "#f2c230", [DELI.x0 - 0.005, 0.07, dz], [0.02, 0.14, dl]);
  // the deli case: a glass front over trays of salads and cold cuts
  kit.mat(
    GLASS,
    BOX,
    [DELI.x0 + 0.2, 1.2, DELI.z0 + 0.9],
    [0.4, 0.45, 1.7],
    [0, 0, 0.35],
  );
  const food = [
    "#c8603a",
    "#e8d08a",
    "#6a9a4a",
    "#d889a4",
    "#e4dcc8",
    "#a84a3a",
  ];
  for (let i = 0; i < 6; i++) {
    kit.box(
      "metal",
      "#c9ccd0",
      [DELI.x0 + 0.4, 1.0, DELI.z0 + 0.2 + i * 0.28],
      [0.3, 0.03, 0.24],
    );
    kit.piece(
      "matte",
      BLOB,
      food[i % food.length] ?? "#c8603a",
      [DELI.x0 + 0.4, 1.05, DELI.z0 + 0.2 + i * 0.28],
      [0.26, 0.1, 0.2],
    );
  }
  // slicer and a paper roll, then the coffee station
  kit.box(
    "metal",
    "#c9ccd0",
    [DELI.x0 + 0.65, 1.04, DELI.z0 + 2.0],
    [0.3, 0.12, 0.4],
  );
  kit.piece(
    "metal",
    CUP,
    "#e4e6e8",
    [DELI.x0 + 0.65, 1.16, DELI.z0 + 2.0],
    [0.24, 0.02, 0.24],
    [0, 0, Math.PI / 2],
  );
  for (let i = 0; i < 3; i++) {
    const z = -5.0 + i * 0.4;
    kit.piece(
      "metal",
      CUP,
      "#2a2a2e",
      [DELI.x0 + 0.6, 1.2, z],
      [0.26, 0.5, 0.26],
    );
    kit.box("metal", "#c9ccd0", [DELI.x0 + 0.4, 1.0, z], [0.04, 0.05, 0.04]);
  }
  for (let i = 0; i < 4; i++)
    kit.piece(
      "matte",
      new THREE.ConeGeometry(0.5, 1, 8),
      "#f3f0e6",
      [DELI.x0 + 0.3, 1.1, -5.0 + i * 0.1],
      [0.08, 0.16, 0.08],
      [Math.PI, 0, 0],
    );
  kit.piece(
    "gloss",
    CUP,
    "#c8261f",
    [DELI.x0 + 0.85, 1.05, -4.1],
    [0.1, 0.12, 0.1],
  );
  kit.mat(
    chalkboard("market-menu", 512, 384, "deli grocery", [
      "egg & cheese  $4",
      "turkey club  $7",
      "chopped cheese  $6",
      "coffee  $1",
      "ask for the special",
    ]),
    FACE,
    [DELI.x1 + 0.0, 1.9, dz],
    [1.6, 0.9, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    paperSign(
      "market-hours",
      256,
      160,
      "#f6f0d8",
      "#201a10",
      ["open 6am", "to midnight", "cash only under $5"],
      { border: true },
    ),
    FACE,
    [DELI.x1, 1.2, -3.6],
    [0.5, 0.31, 1],
    [0, -Math.PI / 2, 0],
  );

  // the checkouts: stainless belts, a lotto display, a card reader, a cat bed
  const lotto = lottoPanel();
  CHECKOUTS.forEach((c, i) => {
    const cz = (c.z0 + c.z1) / 2;
    kit.box("matte", "#6a7480", [c.x, 0.45, cz], [0.8, 0.9, c.z1 - c.z0]);
    kit.box(
      "gloss",
      "#d8d4c8",
      [c.x, 0.92, cz],
      [0.84, 0.04, c.z1 - c.z0 + 0.04],
    );
    kit.box(
      "matte",
      "#141418",
      [c.x - 0.12, 0.95, cz - 0.3],
      [0.4, 0.015, c.z1 - c.z0 - 0.9],
    );
    // the card reader and a tip jar, and a gum and candy rack on the customer side
    kit.box(
      "gloss",
      "#1a1a1e",
      [c.x + 0.2, 1.0, c.z1 - 0.5],
      [0.1, 0.1, 0.14],
      [0.4, 0, 0],
    );
    kit.piece(
      "gloss",
      CUP,
      "#cfe6e4",
      [c.x + 0.3, 1.05, c.z0 + 0.25],
      [0.12, 0.16, 0.12],
    );
    // an open rack: two uprights and five shelves, boxes facing the aisle
    for (const dz of [-0.38, 0.38])
      kit.box(
        "metal",
        "#aab3bc",
        [c.x - 0.6, 0.65, c.z1 - 0.3 + dz],
        [0.3, 1.3, 0.03],
      );
    for (let r = 0; r < 5; r++) {
      kit.box(
        "metal",
        "#aab3bc",
        [c.x - 0.6, 0.25 + r * 0.24, c.z1 - 0.3],
        [0.3, 0.02, 0.8],
      );
      for (let k = 0; k < 9; k++)
        kit.box(
          "matte",
          ["#d8402f", "#f2c230", "#2f6db0", "#3a9d5d", "#e07a2f"][
            (r + k) % 5
          ] ?? "#d8402f",
          [c.x - 0.6, 0.3 + r * 0.24, c.z1 - 0.66 + k * 0.085],
          [0.05, 0.09, 0.07],
        );
    }
    if (i === 0) {
      // lotto panel on the counter's north end, facing the customers
      kit.box("matte", "#1a1a1e", [c.x, 1.3, c.z0 + 0.3], [0.05, 0.7, 0.5]);
      kit.mat(
        lotto,
        new THREE.PlaneGeometry(0.5, 0.4),
        [c.x - 0.03, 1.3, c.z0 + 0.3],
        [1, 1, 1],
        [0, -Math.PI / 2, 0],
      );
      cat(kit, c.x, 0.94, c.z1 - 0.3);
    }
  });
  kit.mat(
    paperSign(
      "market-cashonly",
      256,
      128,
      "#fff6c8",
      "#c8261f",
      ["CASH ONLY", "under $5, card above"],
      { border: true },
    ),
    FACE,
    [CHECKOUTS[0]?.x ? CHECKOUTS[0].x - 0.405 : 3.0, 0.6, 3.3],
    [0.5, 0.25, 1],
    [0, -Math.PI / 2, 0],
  );

  // the produce stand: a wood base, a green mat, tags on sticks
  const pw = PRODUCE.x1 - PRODUCE.x0;
  const pz = (PRODUCE.z0 + PRODUCE.z1) / 2;
  const wood = surface("wood_veneer", {
    scale: 1,
    color: "#b88a5a",
    roughness: 0.7,
  });
  kit.mat(
    wood,
    BOX,
    [(PRODUCE.x0 + PRODUCE.x1) / 2, 0.35, pz],
    [pw, 0.7, PRODUCE.z1 - PRODUCE.z0],
  );
  kit.piece(
    "matte",
    UP,
    "#3d8a3c",
    [(PRODUCE.x0 + PRODUCE.x1) / 2, 0.705, pz],
    [pw - 0.1, 1, PRODUCE.z1 - PRODUCE.z0 - 0.1],
  );
  for (let i = 0; i < 5; i++) {
    kit.piece(
      "matte",
      STICK,
      "#d8d0b0",
      [PRODUCE.x0 + 0.5 + i * 0.72, 0.9, PRODUCE.z1 - 0.1],
      [0.012, 0.4, 0.012],
    );
    kit.box(
      "matte",
      "#f6f0d8",
      [PRODUCE.x0 + 0.5 + i * 0.72, 1.12, PRODUCE.z1 - 0.1],
      [0.16, 0.1, 0.01],
    );
    kit.box(
      "matte",
      ["#d8402f", "#2f9a5a", "#e07a2f", "#d8402f", "#2f9a5a"][i] ?? "#d8402f",
      [PRODUCE.x0 + 0.5 + i * 0.72, 1.12, PRODUCE.z1 - 0.095],
      [0.1, 0.03, 0.004],
    );
  }
  kit.mat(
    paperSign(
      "market-produce",
      320,
      96,
      "#2f9a5a",
      "#fff6e0",
      ["fresh produce"],
      { font: PRINT },
    ),
    FACE,
    [(PRODUCE.x0 + PRODUCE.x1) / 2, 1.8, PRODUCE.z0 - 0.02],
    [1.6, 0.4, 1],
    [0, Math.PI, 0],
  );

  // by the door: a newspaper rack, a stack of baskets, the grade card, an ATM
  kit.box("metal", "#aab3bc", [x0 + 0.4, 0.7, 5.4], [0.5, 1.4, 0.3]);
  for (let i = 0; i < 6; i++)
    kit.box(
      "matte",
      ["#e8e4d6", "#d9c9a0", "#c8d0e0"][i % 3] ?? "#e8e4d6",
      [x0 + 0.4, 0.2 + i * 0.2, 5.56],
      [0.4, 0.18, 0.02],
    );
  for (let i = 0; i < 4; i++)
    kit.box(
      "matte",
      i % 2 ? "#d8402f" : "#2f6db0",
      [-3.4, 0.14 + i * 0.28, 6.4],
      [0.45, 0.26, 0.32],
      [0, i * 0.1, 0],
    );
  kit.mat(
    paperSign(
      "market-grade",
      128,
      160,
      "#f6f0d8",
      "#2a6a3a",
      ["A", "grade pending"],
      { font: PRINT, border: true },
    ),
    FACE,
    [x1 - 0.04, 1.5, 6.2],
    [0.28, 0.35, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.box(
    "gloss",
    "#2a2d33",
    [x1 - 0.35, 0.8, 5.3],
    [0.5, 1.6, 0.4],
    [0, 0, 0],
  );
  kit.piece(
    "glow",
    FACE,
    hdr("#7fd0ff", 1.2),
    [x1 - 0.6, 1.3, 5.3],
    [0.3, 0.24, 1],
    [0, -Math.PI / 2, 0],
  );
  // stock boxes stacked in the back corner
  for (const [bx, by, bz, r] of [
    [x0 + 0.6, 0.2, -3.6, 0.1],
    [x0 + 0.6, 0.2, -4.3, -0.1],
    [x0 + 0.6, 0.58, -3.9, 0.2],
    [x0 + 0.6, 0.2, -5.0, 0.05],
  ] as const) {
    kit.box("matte", "#b8946a", [bx, by, bz], [0.55, 0.4, 0.6], [0, r, 0]);
    kit.box(
      "matte",
      "#d9c9a0",
      [bx, by + 0.201, bz],
      [0.06, 0.004, 0.6],
      [0, r, 0],
    );
  }
  // a convex security mirror and a camera in the front corner
  kit.piece(
    "metal",
    new THREE.SphereGeometry(0.5, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    "#dfe6ee",
    [x1 - 0.2, 2.35, z1 - 0.2],
    [0.5, 0.5, 0.5],
    [Math.PI / 2, 0, 0.8],
  );
  kit.box("matte", "#202226", [x0 + 0.2, 2.4, z1 - 0.3], [0.1, 0.1, 0.2]);

  // lights: troffer fixtures in the drop ceiling (visible fixtures only; the
  // room's actual lighting is the point lights in ../Market.tsx)
  for (let x = -7.5; x <= 8; x += 3)
    for (let z = -6; z <= 6; z += 3) troffer(kit, [x, H, z], [0.6, 1.2], TUBE);
  return kit.build();
}
