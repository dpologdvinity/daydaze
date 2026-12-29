// Dog-Ear Books' static fit-out as one merged group plus the list of every
// book on every shelf. A Brooklyn independent in the Greenlight mold: deep
// green walls over stained wood shelving with a brass rolling ladder, two
// freestanding double-sided stacks, front tables of face-out covers and
// handwritten staff cards, a brick fireplace with two reading chairs on a
// rug, a counter with a till, a lamp and a bell, tote bags and a cork board
// by the door, pendants over every aisle. Built once in `useMemo` by
// ../Bookshop.tsx. Layout numbers (bounds, stacks, tables, counter, fire) come
// from src/game/venues/dining/bookshop.ts; this file only dresses them.
// Axes: +x is east, +z is south (the door), -z is the back wall.

import * as THREE from "three";
import {
  ARMCHAIRS,
  BOUNDS,
  COUNTER,
  FIRE,
  STACKS,
  TABLES,
  WALL_SHELF,
  WEST_SHELF_SOUTH,
  EAST_SHELF_END,
} from "../../../../game/venues/dining/bookshop.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  CONE,
  CYL,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  UP,
  contactShadows,
  paragraph,
  seeded,
  wearMaterial,
} from "../food/real/kit.ts";
import { poster } from "../../shared/details.ts";
import { hdr } from "../../shared/materials.ts";
import {
  BOOK_COLORS,
  SPOT_WARM,
  atlas,
  bigPlant,
  cellQuad,
  chalkboard,
  fit,
  paperSign,
  shelfUnit,
  unitBooks,
  type Spine,
  type Unit,
} from "../../real/shop.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x) and depth (z) in meters. */
const W = x1 - x0;
const D = z1 - z0;
/** Floor to ceiling, in meters; the ceiling plane in ../Bookshop.tsx sits here. */
export const H = 3.4;
const GREEN = "#2e4a3c";
const BRASS = "#a98443";
/** Board heights of a wall unit, floor up, in meters: eight boards, so seven
 * shelf bays under the top board at 2.48 m. */
const BOARDS = [0.1, 0.44, 0.78, 1.12, 1.46, 1.8, 2.14, 2.48];
/** Overall height of a wall unit and of a freestanding stack, in meters. */
const WALL_H = 2.66;
const STACK_H = 2.12;
/** Stacks are shorter: only the lowest six boards (to 1.8 m). */
const BOARDS_STACK = BOARDS.slice(0, 6);

/** Sixteen invented covers: color field, one bold shape, a title, an author. */
const COVERS: readonly { t: string; a: string; bg: string; fg: string }[] = [
  {
    t: "Lanterns for the Ferry",
    a: "Odalys Marrow",
    bg: "#2f4858",
    fg: "#f2c14e",
  },
  { t: "Seven Rooms Over Water", a: "T. Vance", bg: "#8a3b3b", fg: "#f4e3c1" },
  {
    t: "A Field Guide to Nothing",
    a: "June Abara",
    bg: "#e8dcc0",
    fg: "#2c4a3a",
  },
  {
    t: "The Quiet Arithmetic",
    a: "R. Castellan",
    bg: "#1f3d5a",
    fg: "#e6a15a",
  },
  { t: "Salt Year", a: "Pim Hollis", bg: "#c8602d", fg: "#fbefd5" },
  { t: "Small Hours", a: "Neve Adair", bg: "#34344a", fg: "#d9c6f0" },
  {
    t: "How to Cook a Rainy Day",
    a: "Lupe Okafor",
    bg: "#d9a441",
    fg: "#3a2a1a",
  },
  { t: "Orchard Math", a: "Bao Linden", bg: "#6c7d5a", fg: "#f6efd8" },
  { t: "The Tide Almanac", a: "E. Ferreira", bg: "#2c5a62", fg: "#f2e7c9" },
  { t: "Paper Moons", a: "Cass Dumont", bg: "#a54d4d", fg: "#f9e8d0" },
  { t: "Midnight Ledger", a: "A. Voss", bg: "#222120", fg: "#d9a441" },
  {
    t: "Ten Thousand Doors Ajar",
    a: "Wren Idowu",
    bg: "#e2d3a0",
    fg: "#7a1f2a",
  },
  { t: "What the Bees Said", a: "Mara Quill", bg: "#f0c24a", fg: "#2a2a3a" },
  {
    t: "Letters to a Lighthouse",
    a: "Ines Calloway",
    bg: "#3c2340",
    fg: "#f2b8c6",
  },
  { t: "Atlas of Small Rivers", a: "D. Okonjo", bg: "#4a6f8a", fg: "#fff3d6" },
  {
    t: "Everything Is Fine, Mostly",
    a: "Josie Park",
    bg: "#d96c75",
    fg: "#fff6e4",
  },
];

/** The covers atlas: 4 by 4 cells of 128 by 192. */
function coverAtlas() {
  return atlas("books-covers", 4, 4, 128, 192, (ctx, i, x, y, w, h) => {
    const c = COVERS[i % COVERS.length] ?? COVERS[0];
    if (!c) return;
    ctx.fillStyle = c.bg;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = c.fg;
    // one bold shape per cover, chosen by index
    const m = i % 4;
    if (m === 0) {
      ctx.beginPath();
      ctx.arc(x + w / 2, y + 62, 34, 0, Math.PI * 2);
      ctx.fill();
    } else if (m === 1) {
      for (let k = 0; k < 5; k++)
        ctx.fillRect(x + 14, y + 22 + k * 15, w - 28, 7);
    } else if (m === 2) {
      ctx.beginPath();
      ctx.moveTo(x + 22, y + 104);
      ctx.lineTo(x + w / 2, y + 28);
      ctx.lineTo(x + w - 22, y + 104);
      ctx.fill();
    } else {
      ctx.fillRect(x + 28, y + 28, w - 56, 70);
      ctx.fillStyle = c.bg;
      ctx.fillRect(x + 40, y + 40, w - 80, 46);
    }
    ctx.fillStyle = c.fg;
    ctx.textAlign = "center";
    ctx.font = "bold 15px Georgia, 'Times New Roman', serif";
    paragraph(ctx, c.t, x + w / 2, y + 126, w - 18, 17);
    ctx.font = "11px Georgia, serif";
    ctx.fillText(c.a, x + w / 2, y + h - 10);
  });
}

/** Handwritten staff-card text, three lines per card, one entry per atlas cell. */
const CARD_LINES: readonly (readonly string[])[] = [
  ["ines says", "read this on a train", "and miss your stop"],
  ["staff pick", "a quiet, funny", "heartbreaker"],
  ["if you liked", "the ferry book,", "start here"],
  ["signed copy!", "ask at the", "counter"],
  ["short stories", "you can finish", "before the bus"],
  ["new in paper", "we sold out twice", "so we reordered"],
  ["for the cook", "who reads in", "the pantry"],
  ["our cat", "approves of", "this one"],
];
/** Paper tints cycled across the cards. */
const CARD_COLORS = ["#f4eed8", "#f6e7a8", "#f3d0d0", "#d6e6d2"];

/** Staff cards and shelf-talkers: 4 by 2 cells of hand-lettered paper. */
function cardAtlas() {
  return atlas("books-cards", 4, 2, 256, 160, (ctx, i, x, y, w, h) => {
    ctx.fillStyle = CARD_COLORS[i % CARD_COLORS.length] ?? "#f4eed8";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(60,40,20,0.35)";
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
    ctx.fillStyle = "#2a2a3a";
    ctx.textAlign = "center";
    const lines = CARD_LINES[i % CARD_LINES.length] ?? [];
    lines.forEach((line, k) => {
      fit(ctx, line, HAND, k === 0 ? 40 : 34, w - 34, k === 0 ? "bold" : "");
      ctx.fillText(line, x + w / 2, y + 48 + k * 40);
    });
  });
}

/** The genre signs on top of the stacks, kraft paper in marker. */
function signAtlas() {
  const names = [
    "fiction",
    "nonfiction",
    "poetry & plays",
    "kids & young adult",
  ];
  return atlas("books-signs", 2, 2, 384, 128, (ctx, i, x, y, w, h) => {
    ctx.fillStyle = "#c2a176";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#2b2118";
    ctx.textAlign = "center";
    const name = names[i] ?? "";
    fit(ctx, name, HAND, 78, w - 40, "bold");
    ctx.fillText(name, x + w / 2, y + h * 0.66);
  });
}

/** A rug: a bordered field with a medallion, in rust, navy and cream. */
function rugMaterial() {
  return atlas("books-rug", 1, 1, 256, 340, (ctx, _i, x, y, w, h) => {
    ctx.fillStyle = "#7a2a2a";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#1f2a4a";
    ctx.lineWidth = 18;
    ctx.strokeRect(x + 14, y + 14, w - 28, h - 28);
    ctx.strokeStyle = "#e6d6b0";
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 34, y + 34, w - 68, h - 68);
    ctx.fillStyle = "#1f2a4a";
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, 62, 92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c9a45a";
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, 38, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7a2a2a";
    for (let k = 0; k < 8; k++) {
      ctx.beginPath();
      ctx.arc(
        x + 50 + (k % 4) * 52,
        y + 54 + Math.floor(k / 4) * (h - 108),
        8,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  });
}

/** A pile of books lying flat at (x, y, z), `n` high, each a little askew. */
function pile(
  kit: Kit,
  rnd: () => number,
  x: number,
  y: number,
  z: number,
  n: number,
) {
  for (let i = 0; i < n; i++) {
    const c = BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)] ?? "#5a1f25";
    kit.box(
      "matte",
      c,
      [
        x + (rnd() - 0.5) * 0.02,
        y + 0.018 + i * 0.036,
        z + (rnd() - 0.5) * 0.02,
      ],
      [0.2 - rnd() * 0.03, 0.034, 0.27 - rnd() * 0.04],
      [0, (rnd() - 0.5) * 0.25, 0],
    );
    // the pale page block showing at the open edge
    kit.box(
      "matte",
      "#e8dfc6",
      [x, y + 0.018 + i * 0.036, z + 0.12],
      [0.17, 0.028, 0.03],
    );
  }
}

/** A front table: a wood top on four legs, covers face out on little
 * easels along the back, piles in front, and a card on each pile. */
function frontTable(
  kit: Kit,
  rnd: () => number,
  wood: THREE.Material,
  covers: THREE.Material,
  cards: THREE.Material,
  t: { x: number; z: number; w: number; d: number },
  coverBase: number,
  cardBase: number,
) {
  const top = 0.78;
  kit.mat(wood, BOX, [t.x, top - 0.025, t.z], [t.w, 0.05, t.d]);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      kit.mat(
        wood,
        BOX,
        [
          t.x + (sx * (t.w - 0.12)) / 2,
          (top - 0.05) / 2,
          t.z + (sz * (t.d - 0.12)) / 2,
        ],
        [0.07, top - 0.05, 0.07],
      );
  // face-out covers across the back, leaning on the top
  const n = Math.floor((t.w - 0.2) / 0.3);
  for (let i = 0; i < n; i++) {
    const cx = t.x - (n - 1) * 0.15 + i * 0.3;
    kit.mat(
      covers,
      cellQuad(4, 4, coverBase + i, 0.2, 0.29),
      [cx, top + 0.15, t.z - t.d / 2 + 0.16],
      [1, 1, 1],
      [-0.3, 0, 0],
    );
    kit.box(
      "matte",
      "#3a3028",
      [cx, top + 0.01, t.z - t.d / 2 + 0.2],
      [0.2, 0.02, 0.05],
    );
  }
  // piles in front, with a card propped on each
  const piles = Math.max(2, Math.floor(t.w / 0.7));
  for (let i = 0; i < piles; i++) {
    const px = t.x - ((piles - 1) * 0.55) / 2 + i * 0.55;
    pile(kit, rnd, px, top, t.z + 0.12, 4 + Math.floor(rnd() * 5));
    kit.mat(
      cards,
      cellQuad(4, 2, cardBase + i, 0.14, 0.09),
      [px, top + 0.06, t.z + t.d / 2 - 0.12],
      [1, 1, 1],
      [-0.25, 0, 0],
    );
  }
}

/** One pendant: cord, a deep-green enamel dome and a warm lit lens. */
function pendant(kit: Kit, x: number, z: number, drop: number) {
  const y = H - drop;
  kit.cyl("matte", "#141211", [x, H - drop / 2, z], 0.012, drop);
  kit.piece("metal", CONE, "#1f3a2e", [x, y - 0.08, z], [0.36, 0.2, 0.36]);
  kit.piece("glow", DOWN, SPOT_WARM, [x, y - 0.17, z], [0.28, 1, 0.28]);
  kit.cyl("metal", BRASS, [x, y + 0.03, z], 0.05, 0.05);
}

/** A hanging cloth tote on its hook at the east wall. */
function tote(
  kit: Kit,
  brand: THREE.Material,
  z: number,
  y: number,
  color: string,
) {
  const x = x1 - 0.03;
  kit.box("metal", BRASS, [x - 0.02, y + 0.25, z], [0.04, 0.03, 0.03]);
  kit.box("matte", color, [x - 0.03, y, z], [0.02, 0.4, 0.34]);
  // the two handles, one over the other
  kit.box("matte", color, [x - 0.035, y + 0.26, z], [0.012, 0.14, 0.02]);
  kit.mat(
    brand,
    FACE,
    [x - 0.045, y - 0.02, z],
    [0.22, 0.12, 1],
    [0, -Math.PI / 2, 0],
  );
}

/**
 * Everything in the shop as one merged group, plus the spine list for the
 * instanced book mesh. The caller owns and must dispose both. The ceiling is
 * not in the group; see `ceilingMaterial`.
 */
export function buildBookshop(): { group: THREE.Group; spines: Spine[] } {
  const kit = new Kit();
  const rnd = seeded(5417);
  const covers = coverAtlas();
  const cards = cardAtlas();
  const signs = signAtlas();
  const wall = surface("painted_plaster_wall", {
    scale: 0.5,
    color: GREEN,
    roughness: 0.9,
  });
  const wood = surface("dark_wooden_planks", {
    scale: 1,
    color: "#6a4a34",
    roughness: 0.62,
  });
  const back = surface("dark_wooden_planks", {
    scale: 1,
    color: "#2a1d15",
    roughness: 0.8,
  });
  const brick = surface("brick_wall_13", { scale: 0.6, color: "#b9694a" });
  const leather = surface("brown_leather", {
    scale: 1,
    color: "#7a3d1c",
    roughness: 0.55,
  });
  const tableWood = surface("dark_wooden_planks", {
    scale: 1.1,
    color: "#8a6446",
    roughness: 0.55,
  });

  // shell: deep green plaster on the three walls, crown molding at the top
  kit.mat(wall, BOX, [0, H / 2, z0 - 0.15], [W + 0.4, H, 0.3]);
  for (const x of [x0 - 0.15, x1 + 0.15])
    kit.mat(wall, BOX, [x, H / 2, (z0 + z1) / 2], [0.3, H, D]);
  kit.box("matte", "#e6dcc4", [0, H - 0.07, z0 + 0.05], [W, 0.14, 0.1]);
  for (const x of [x0 + 0.05, x1 - 0.05])
    kit.box("matte", "#e6dcc4", [x, H - 0.07, (z0 + z1) / 2], [0.1, 0.14, D]);
  kit.box("matte", "#2b2218", [0, 0.06, z0 + 0.03], [W, 0.12, 0.06]);

  // wear along the aisles; shadows under tables, chairs and stacks
  kit.mat(wearMaterial(), UP, [0, 0.004, 0], [W - 0.4, 1, D - 0.4]);
  contactShadows(kit, [
    ...TABLES.map((t): [number, number, number, number] => [
      t.x,
      t.z,
      t.w + 0.5,
      t.d + 0.5,
    ]),
    ...STACKS.map((s): [number, number, number, number] => [
      s.x,
      (s.z0 + s.z1) / 2,
      1.4,
      s.z1 - s.z0 + 0.6,
    ]),
    [(COUNTER.x0 + COUNTER.x1) / 2, (COUNTER.z0 + COUNTER.z1) / 2, 2, 3.2],
  ]);

  // wall shelving: back wall, west wall either side of the fire, east wall
  const units: Unit[] = [
    {
      cx: 0,
      cz: z0,
      yaw: 0,
      len: W,
      depth: WALL_SHELF - 0.07,
      height: WALL_H,
      boards: BOARDS,
    },
    {
      cx: x0,
      cz: (z0 + 0.45 + (FIRE.z0 - 0.4)) / 2,
      yaw: Math.PI / 2,
      len: FIRE.z0 - 0.4 - z0 - 0.45,
      depth: WALL_SHELF - 0.07,
      height: WALL_H,
      boards: BOARDS,
    },
    {
      cx: x0,
      cz: (WEST_SHELF_SOUTH.z0 + WEST_SHELF_SOUTH.z1) / 2,
      yaw: Math.PI / 2,
      len: WEST_SHELF_SOUTH.z1 - WEST_SHELF_SOUTH.z0,
      depth: WALL_SHELF - 0.07,
      height: WALL_H,
      boards: BOARDS,
    },
    {
      cx: x1,
      cz: (z0 + 0.45 + EAST_SHELF_END) / 2,
      yaw: -Math.PI / 2,
      len: EAST_SHELF_END - z0 - 0.45,
      depth: WALL_SHELF - 0.07,
      height: WALL_H,
      boards: BOARDS,
    },
  ];
  // the stacks: two back-to-back units each (yaw -PI/2 faces west, +PI/2
  // faces east; yaw 0 faces south), offset 1.5 cm from the center line so the backs do not z-fight
  for (const s of STACKS) {
    const cz = (s.z0 + s.z1) / 2;
    const len = s.z1 - s.z0;
    units.push(
      {
        cx: s.x - 0.015,
        cz,
        yaw: -Math.PI / 2,
        len,
        depth: 0.36,
        height: STACK_H,
        boards: BOARDS_STACK,
      },
      {
        cx: s.x + 0.015,
        cz,
        yaw: Math.PI / 2,
        len,
        depth: 0.36,
        height: STACK_H,
        boards: BOARDS_STACK,
      },
    );
  }
  const spines: Spine[] = [];
  for (const u of units) {
    shelfUnit(kit, wood, back, u);
    spines.push(...unitBooks(u, rnd));
  }
  // end caps of the stacks: a genre sign on each front end, a face-out shelf
  STACKS.forEach((s, i) => {
    kit.mat(
      signs,
      cellQuad(2, 2, i, 0.8, 0.27),
      [s.x, STACK_H + 0.3, s.z1 + 0.01],
      [1, 1, 1],
    );
    kit.mat(wood, BOX, [s.x, STACK_H + 0.3, s.z1 - 0.01], [0.84, 0.31, 0.02]);
    for (const dx of [-0.32, 0.32])
      kit.box(
        "matte",
        "#2b2218",
        [s.x + dx, STACK_H + 0.1, s.z1 - 0.01],
        [0.03, 0.2, 0.03],
      );
  });

  // shelf-talkers: staff cards stuck to the board edges at reading height, on
  // the four wall units only (units[0..3]). (lx, lz) is the card's offset along
  // and out from the unit, rotated by the unit's yaw into room x and z.
  for (let i = 0; i < 46; i++) {
    const u = units[i % 4];
    if (!u) continue;
    const t = rnd();
    const y = BOARDS[3 + Math.floor(rnd() * 3)] ?? 1.46;
    const lx = (t - 0.5) * (u.len - 0.4);
    const c = Math.cos(u.yaw);
    const s = Math.sin(u.yaw);
    const lz = u.depth + 0.004;
    kit.mat(
      cards,
      cellQuad(4, 2, i % 8, 0.12, 0.075),
      [u.cx + lx * c + lz * s, y - 0.035, u.cz - lx * s + lz * c],
      [1, 1, 1],
      [0, u.yaw, 0],
    );
  }

  // the rolling ladder: a brass rail on the shelf tops, two rails, rungs, wheels
  kit.cyl("metal", BRASS, [0, 2.78, z0 + 0.44], 0.025, W - 1, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (const dx of [-0.26, 0.26])
    kit.box(
      "matte",
      "#5a3d28",
      [-3.2 + dx, 1.4, z0 + 0.78],
      [0.05, 2.9, 0.05],
      [-0.14, 0, 0],
    );
  for (let y = 0.35; y < 2.7; y += 0.33)
    kit.box(
      "matte",
      "#5a3d28",
      [-3.2, y, z0 + 0.45 + (2.78 - y) * 0.14 + 0.18],
      [0.5, 0.04, 0.045],
    );
  for (const dx of [-0.26, 0.26])
    kit.cyl("metal", "#2b2825", [-3.2 + dx, 2.78, z0 + 0.5], 0.07, 0.04, [
      0,
      0,
      Math.PI / 2,
    ]);
  // a few framed prints in the green band over the shelves
  for (let i = 0; i < 4; i++)
    poster(
      kit.batch,
      { x: -5.4 + i * 3.6, y: 3.05, z: z0 + 0.02, ry: 0 },
      i,
      0.5,
      0.4,
    );

  // front tables with covers, piles and cards
  const [t1, t2] = TABLES;
  if (t1) frontTable(kit, rnd, tableWood, covers, cards, t1, 0, 0);
  if (t2) frontTable(kit, rnd, tableWood, covers, cards, t2, 8, 4);

  // the fireplace: brick breast, a stone hearth, mantel, a fire in the grate
  const fz = (FIRE.z0 + FIRE.z1) / 2;
  const fd = FIRE.z1 - FIRE.z0;
  kit.mat(brick, BOX, [x0 + 0.4, 0.65, fz], [0.8, 1.3, fd]);
  kit.mat(brick, BOX, [x0 + 0.3, 2.2, fz], [0.6, 1.8, fd - 0.6]);
  kit.mat(brick, BOX, [x0 + 0.25, 3.15, fz], [0.5, 0.5, fd - 0.2]);
  kit.mat(wood, BOX, [x0 + 0.5, 1.36, fz], [1.0, 0.08, fd + 0.3]);
  kit.box("matte", "#4a4640", [x0 + 0.95, 0.03, fz], [0.9, 0.06, fd + 0.2]);
  kit.box("matte", "#0f0a08", [x0 + 0.82, 0.45, fz], [0.1, 0.7, 1.1]);
  for (let i = 0; i < 4; i++) {
    kit.piece(
      "glow",
      CONE,
      hdr("#ff8a2e", 3),
      [x0 + 0.62, 0.3 + (i % 2) * 0.05, fz - 0.3 + i * 0.2],
      [0.2, 0.36 + (i % 2) * 0.14, 0.2],
    );
    kit.cyl(
      "matte",
      "#2a1a10",
      [x0 + 0.66, 0.1, fz - 0.3 + i * 0.2],
      0.1,
      0.55,
      [Math.PI / 2, 0, 0.3],
    );
  }
  // a mirror over the mantel, candlesticks and a clock on it
  kit.box("metal", BRASS, [x0 + 0.52, 2.35, fz], [0.03, 0.9, 1.1]);
  kit.mat(GLASS, BOX, [x0 + 0.54, 2.35, fz], [0.02, 0.84, 1.04]);
  for (const dz of [-0.6, 0, 0.6]) {
    kit.cyl("metal", BRASS, [x0 + 0.5, 1.5, fz + dz], 0.04, 0.14);
    kit.cyl("matte", "#efe6cc", [x0 + 0.5, 1.64, fz + dz], 0.025, 0.12);
  }

  // armchairs' rug, and the side table between the chairs
  kit.mat(rugMaterial(), UP, [-5.8, 0.012, fz], [2.4, 1, 3.2]);
  for (const {
    at: [x, z],
  } of ARMCHAIRS)
    kit.piece("matte", UP, "#1a120e", [x, 0.014, z], [1.1, 1, 1.1]);
  kit.cyl("matte", "#4a3426", [-4.9, 0.6, fz], 0.5, 0.04);
  kit.cyl("matte", "#4a3426", [-4.9, 0.3, fz], 0.07, 0.58);
  kit.cyl("matte", "#4a3426", [-4.9, 0.02, fz], 0.3, 0.04);
  kit.cyl("gloss", "#e8e0d0", [-4.95, 0.665, fz - 0.08], 0.09, 0.1);
  pile(kit, rnd, -4.82, 0.62, fz + 0.1, 3);

  // the counter: stained wood base, a leather top, till, lamp, bell, bags
  const cw = COUNTER.x1 - COUNTER.x0;
  const cd = COUNTER.z1 - COUNTER.z0;
  const cx = (COUNTER.x0 + COUNTER.x1) / 2;
  const cz = (COUNTER.z0 + COUNTER.z1) / 2;
  kit.mat(wood, BOX, [cx, 0.5, cz], [cw, 1, cd]);
  kit.mat(back, BOX, [COUNTER.x0 - 0.004, 0.5, cz], [0.012, 0.8, cd - 0.2]);
  kit.mat(leather, BOX, [cx, 1.03, cz], [cw + 0.12, 0.05, cd + 0.12]);
  const top = 1.055;
  // banker's lamp: brass stem, a green shade glowing
  kit.cyl("metal", BRASS, [cx - 0.1, top + 0.01, COUNTER.z0 + 0.3], 0.14, 0.02);
  kit.cyl("metal", BRASS, [cx - 0.1, top + 0.18, COUNTER.z0 + 0.3], 0.02, 0.32);
  kit.piece(
    "glow",
    CYL,
    hdr("#3fbf6a", 1.3),
    [cx - 0.1, top + 0.38, COUNTER.z0 + 0.3],
    [0.32, 0.1, 0.16],
    [0, 0, Math.PI / 2],
  );
  // bell, a cup of bookmarks, a stack of paper bags, a pile of holds
  kit.cyl("metal", BRASS, [cx + 0.05, top + 0.02, COUNTER.z1 - 0.2], 0.1, 0.03);
  kit.sphere(
    "metal",
    BRASS,
    [cx + 0.05, top + 0.055, COUNTER.z1 - 0.2],
    [0.08, 0.06, 0.08],
  );
  kit.cyl(
    "gloss",
    "#c9b894",
    [cx + 0.3, top + 0.06, COUNTER.z1 - 0.3],
    0.09,
    0.12,
  );
  for (let i = 0; i < 6; i++)
    kit.box(
      "matte",
      ["#d96c75", "#4a6f8a", "#e2d3a0"][i % 3] ?? "#d96c75",
      [cx + 0.3 + (i - 2.5) * 0.012, top + 0.17, COUNTER.z1 - 0.3],
      [0.012, 0.1, 0.03],
      [0.15 * (i - 2.5), 0, 0.1 * (i - 2.5)],
    );
  kit.box(
    "matte",
    "#b8946a",
    [cx - 0.35, top + 0.1, COUNTER.z1 - 0.5],
    [0.26, 0.2, 0.12],
  );
  pile(kit, rnd, cx + 0.2, top, COUNTER.z0 + 0.6, 5);
  // a staff-recommends stand on the counter's front edge
  kit.mat(
    cards,
    cellQuad(4, 2, 2, 0.2, 0.125),
    [COUNTER.x0 - 0.02, top + 0.1, cz + 0.4],
    [1, 1, 1],
    [-0.2, -Math.PI / 2, 0],
  );

  // totes on hooks, a cork board with flyers and the hours, on the east wall
  const brand = paperSign(
    "books-tote",
    256,
    160,
    "#e8dfc9",
    "#2e4a3c",
    ["dog-ear", "books"],
    { border: true },
  );
  tote(kit, brand, 4.0, 1.7, "#e8dfc9");
  tote(kit, brand, 4.45, 1.72, "#c8602d");
  tote(kit, brand, 4.9, 1.7, "#2c5a62");
  kit.box("matte", "#a9794a", [x1 - 0.03, 1.5, 5.35], [0.03, 1.0, 1.0]);
  kit.mat(
    paperSign(
      "books-slam",
      256,
      320,
      "#f2e7c9",
      "#2a2a3a",
      [
        "poetry slam",
        "fridays 8pm",
        "sign up at the counter",
        "free, bring a poem",
      ],
      { border: true },
    ),
    FACE,
    [x1 - 0.055, 1.55, 5.05],
    [0.36, 0.45, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    paperSign(
      "books-hours",
      256,
      192,
      "#f6efd8",
      "#2e4a3c",
      ["open daily", "10 to 8", "pets welcome", "cat on duty"],
      { border: true },
    ),
    FACE,
    [x1 - 0.055, 1.4, 5.5],
    [0.36, 0.27, 1],
    [0, -Math.PI / 2, 0],
  );
  // a sandwich board by the door
  const board = chalkboard("books-aframe", 384, 512, "tonight", [
    "open mic at 8",
    "bring a poem",
    "or just listen",
    "free tea",
  ]);
  for (const s of [-1, 1])
    kit.box(
      "matte",
      "#6a4a34",
      [-2.3, 0.5, 5.2 + s * 0.2],
      [0.6, 1.0, 0.03],
      [s * -0.2, 0, 0],
    );
  kit.mat(board, FACE, [-2.3, 0.52, 5.42], [0.52, 0.8, 1], [-0.2, 0, 0]);

  // pendants over every aisle and over the front tables
  for (const x of [-4.4, 0.3, 4.4])
    for (const z of [-5, -2.5, 0.2]) pendant(kit, x, z, 0.75 + rnd() * 0.15);
  for (const t of TABLES) pendant(kit, t.x, t.z - 0.2, 1.1);
  bigPlant(kit, [x0 + 0.7, z1 - 0.7], 1.7);
  bigPlant(kit, [x1 - 0.7, z1 - 0.7], 1.5, "#c9b894");
  return { group: kit.build(), spines };
}

/**
 * Cream plaster for the ceiling plane. The caller supplies a downward-facing
 * plane (`DOWN`), so the single-sided material is culled when seen from above.
 */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#d9d0bb", roughness: 0.95 });
}
