// Rewind Video's static fit-out as one merged group plus every case on every
// shelf. A neighborhood rental store: blue walls with a yellow stripe, gray
// gondola shelves of black cases with face-out posters on top, genre signs
// hanging over each aisle, a wall of new releases, a drop ceiling of
// fluorescent troffers, a checker vinyl floor, a counter with a till, candy and
// a CRT, a popcorn machine, a "be kind, rewind" return box and a standee for
// something coming soon. Everything is invented; no real titles or brands.
// Built once in `useMemo` by ../VideoStore.tsx, which draws the returned cases
// as one instanced mesh. Layout (bounds, shelves, counter) comes from
// src/game/venues/dining/videoStore.ts. Axes: +x east (the counter and popcorn
// machine), +z south (the door), -z north (the back wall).

import * as THREE from "three";
import {
  BACK_SHELF_END,
  BOUNDS,
  COUNTER,
  SHELVES,
  WALL_SHELF,
  WEST_SHELF_END,
} from "../../../../game/venues/dining/videoStore.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  FACE,
  GLASS,
  Kit,
  PRINT,
  UP,
  contactShadows,
  paragraph,
  seeded,
  troffer,
  wearMaterial,
} from "../food/real/kit.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import {
  TUBE,
  atlas,
  cellQuad,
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
/** Floor to the drop ceiling, in meters. */
export const H = 3.0;
/** Height in meters of a gondola and of the wall shelving. */
const GONDOLA_H = 1.5;
const WALL_H = 2.0;
/** Board top heights (m, floor up) of a gondola (five) and of a wall unit (seven). */
const BOARDS_G = [0.15, 0.42, 0.69, 0.96, 1.23];
const BOARDS_W = [0.15, 0.42, 0.69, 0.96, 1.23, 1.5, 1.77];
/** The counter's top height in meters. */
const TOP = 1.0;
/** A chunky low-poly kernel for the popcorn. */
const KERNEL = new THREE.SphereGeometry(0.5, 5, 4);

/** Case colors (the instanced mesh's palette): mostly black keepers, a few blue, red, green and white. */
export const CASE_COLORS: readonly string[] = [
  "#16161a",
  "#16161a",
  "#1c1c22",
  "#16161a",
  "#1b2a4a",
  "#1f1f24",
  "#16161a",
  "#4a1a1a",
  "#223a2a",
  "#16161a",
  "#d8d8dc",
  "#2a2a30",
];

/** Invented film titles, one per poster cell (16). */
const FILMS: readonly string[] = [
  "LASER HEART",
  "GHOST MALL",
  "SUMMER 99",
  "ROLLER QUEEN",
  "STAR PROM",
  "MERMAID BAY",
  "NIGHT SHIFT",
  "THE LAST SLEEPOVER",
  "TURBO DAD",
  "CANDY CRUSH CLUB",
  "DEEP FREEZE",
  "HAUNTED DINER",
  "COSMIC COUSINS",
  "MIXTAPE",
  "SNOW DAY",
  "WRONG NUMBER",
];
/** Top and bottom gradient colors for the poster backgrounds, cycled by cell. */
const SKIES: readonly (readonly [string, string])[] = [
  ["#ff4fb3", "#2a0a4a"],
  ["#3fe0d0", "#0a1a3a"],
  ["#ffd84f", "#ff8a3d"],
  ["#9b5cff", "#ff4fb3"],
  ["#2e7dff", "#0a0a2a"],
  ["#3fe0d0", "#2e7dff"],
  ["#f26a4b", "#1a0f2e"],
  ["#b9e769", "#1d3a4a"],
];

/**
 * Vertical extent of skyline bar `k` on poster `i` within a cell `h` tall:
 * the bar ends at the cell's bottom edge so it never bleeds into the poster below.
 */
export function skylineBar(i: number, k: number, h: number) {
  const top = 110 - ((k * 37 + i) % 40);
  return { top, height: Math.min(90, h - top) };
}

/** Sixteen invented film posters, 4 by 4 cells of 128 by 192. */
function posterAtlas() {
  return atlas("video-posters", 4, 4, 128, 192, (ctx, i, x, y, w, h) => {
    const [a, b] = SKIES[i % SKIES.length] ??
      SKIES[0] ?? ["#ff4fb3", "#2a0a4a"];
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    // a big sun or moon, then a skyline or a pair of silhouettes
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.arc(x + 64, y + 70, 26 + (i % 3) * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#141018";
    if (i % 2 === 0) {
      for (let k = 0; k < 8; k++) {
        const bar = skylineBar(i, k, h);
        ctx.fillRect(x + k * 16, y + bar.top, 14, bar.height);
      }
    } else {
      ctx.beginPath();
      ctx.arc(x + 48, y + 112, 11, 0, Math.PI * 2);
      ctx.arc(x + 80, y + 108, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x + 38, y + 122, 20, 44);
      ctx.fillRect(x + 70, y + 118, 20, 48);
    }
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "bold 15px sans-serif";
    paragraph(ctx, FILMS[i % FILMS.length] ?? "", x + 64, y + 178, w - 14, 16);
  });
}

/** Genre sign texts, one per atlas cell (8); the signs are drawn in `signAtlas`. */
const GENRES = [
  "comedy",
  "action",
  "horror",
  "family",
  "drama",
  "classics",
  "new releases",
  "staff picks",
];

/** The genre signs that hang over the aisles, 2 by 4 cells. */
function signAtlas() {
  const colors = [
    "#f2c230",
    "#d8402f",
    "#2b2b30",
    "#3a9d5d",
    "#5b3a8a",
    "#8a6a3a",
    "#2f5da8",
    "#e07a2f",
  ];
  return atlas("video-genres", 2, 4, 384, 128, (ctx, i, x, y, w, h) => {
    ctx.fillStyle = colors[i % colors.length] ?? "#2f5da8";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
    ctx.fillStyle = i === 0 ? "#201a10" : "#fff6e0";
    ctx.textAlign = "center";
    const t = (GENRES[i % GENRES.length] ?? "").toUpperCase();
    fit(ctx, t, PRINT, 66, w - 50, "bold");
    ctx.fillText(t, x + w / 2, y + h * 0.66);
  });
}

/**
 * The floor map: a 2 by 2 cream and powder-blue checker (each tile 0.45 m, so
 * a 0.9 m repeat) with grout lines and scuffs, repeated over the whole floor.
 * The caller owns and disposes the texture.
 */
export function floorTexture(): THREE.CanvasTexture {
  const rnd = seeded(91);
  return canvasTex(
    256,
    256,
    (ctx) => {
      for (let r = 0; r < 2; r++)
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? "#d9d4c4" : "#8fa6b8";
          ctx.fillRect(c * 128, r * 128, 128, 128);
        }
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = `rgba(60,55,45,${0.03 + rnd() * 0.07})`;
        ctx.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 5, 1);
      }
      ctx.strokeStyle = "rgba(50,46,40,0.55)";
      ctx.lineWidth = 2;
      for (let k = 0; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 128, 0);
        ctx.lineTo(k * 128, 256);
        ctx.moveTo(0, k * 128);
        ctx.lineTo(256, k * 128);
        ctx.stroke();
      }
    },
    [W / 0.9, D / 0.9],
  );
}

/**
 * A drop ceiling of speckled tiles in a T-bar grid, one 0.6 m tile per
 * repeat. The caller owns the material and its map (dispose both).
 */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  const rnd = seeded(13);
  const map = canvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = "#d8d6cc";
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = `rgba(70,64,52,${0.04 + rnd() * 0.1})`;
        ctx.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 2, 1);
      }
      ctx.fillStyle = "rgba(150,120,70,0.08)";
      ctx.beginPath();
      ctx.ellipse(40, 44, 20, 12, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#eceae0";
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, 128, 128);
    },
    [W / 0.6, D / 0.6],
  );
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
}

/**
 * The CRT color-bar picture, 7 vertical bars crossed by a dark horizontal
 * band. The texture repeats in v and the room scrolls it, so the band is what
 * visibly rolls (the bars alone are constant in y).
 * The caller owns and disposes it.
 */
export function barsTexture(): THREE.CanvasTexture {
  const t = canvasTex(128, 96, (ctx) => {
    const bars = [
      "#c0c0c0",
      "#c0c000",
      "#00c0c0",
      "#00c000",
      "#c000c0",
      "#c00000",
      "#0000c0",
    ];
    bars.forEach((b, i) => {
      ctx.fillStyle = b;
      ctx.fillRect((i * 128) / 7, 0, 128 / 7 + 1, 96);
    });
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(0, 36, 128, 22);
  });
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** The popcorn machine against the east wall: a red base, a glass cabinet full
 * of popcorn, a lit header, a scoop and a stack of striped bags. */
function popcorn(kit: Kit, rnd: () => number, z: number) {
  const x = x1 - 0.5;
  kit.box("gloss", "#b8201f", [x, 0.45, z], [0.7, 0.9, 0.6]);
  kit.box("metal", "#cfd2d6", [x, 0.92, z], [0.74, 0.04, 0.64]);
  kit.mat(GLASS, BOX, [x, 1.3, z], [0.66, 0.7, 0.56]);
  for (const dz of [-0.28, 0.28])
    kit.box("metal", "#b8201f", [x, 1.3, z + dz], [0.66, 0.72, 0.03]);
  kit.box("gloss", "#b8201f", [x, 1.72, z], [0.7, 0.14, 0.6]);
  kit.box("glow", hdr("#ffd36a", 2), [x - 0.355, 1.72, z], [0.01, 0.1, 0.5]);
  for (let i = 0; i < 45; i++) {
    const s = 0.07 + rnd() * 0.03;
    kit.piece(
      "matte",
      KERNEL,
      rnd() < 0.2 ? "#f1d38a" : "#f6ecd0",
      [x - 0.28 + rnd() * 0.56, 1.0 + rnd() * 0.25, z - 0.24 + rnd() * 0.48],
      [s, s * 0.85, s],
    );
  }
  for (let i = 0; i < 6; i++)
    kit.box(
      "matte",
      i % 2 ? "#f6ecd0" : "#d8402f",
      [x - 0.05, 0.97 + i * 0.012, z + 0.9],
      [0.24, 0.012, 0.18],
    );
}

/**
 * One hanging genre sign: two cords and a board with the atlas cell `i` on
 * on its front only, at (x, z). `yaw` 0 faces +z (south, the door), PI/2
 * faces +x (east).
 */
function hanging(
  kit: Kit,
  signs: THREE.Material,
  i: number,
  x: number,
  z: number,
  yaw: number,
) {
  const y = H - 0.45;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  for (const e of [-0.4, 0.4])
    kit.cyl("matte", "#222", [x + e * c, H - 0.2, z - e * s], 0.01, 0.4);
  kit.box(
    "matte",
    "#f4f4ee",
    [x - s * 0.012, y, z - c * 0.012],
    [0.96, 0.34, 0.02],
    [0, yaw, 0],
  );
  kit.mat(
    signs,
    cellQuad(2, 4, i, 0.9, 0.3),
    [x + s * 0.014, y, z + c * 0.014],
    [1, 1, 1],
    [0, yaw, 0],
  );
}

/**
 * Everything in the shop as one merged group (no ceiling; see
 * `ceilingMaterial`), and the spines of the cases on its shelves for the room
 * to draw as one instanced mesh. The caller owns and disposes both.
 */
export function buildVideo(): { group: THREE.Group; cases: Spine[] } {
  const kit = new Kit();
  const rnd = seeded(2929);
  const posters = posterAtlas();
  const signs = signAtlas();
  const wall = surface("painted_plaster_wall", {
    scale: 0.5,
    color: "#3a68b0",
    roughness: 0.9,
  });
  const lam = surface("plastic", {
    scale: 1,
    color: "#c9ccd2",
    roughness: 0.45,
  });
  const back = surface("plastic", {
    scale: 1,
    color: "#2a4a7a",
    roughness: 0.6,
  });
  const top = surface("laminate_floor_02", {
    scale: 1,
    color: "#d9c9ad",
    roughness: 0.5,
  });
  const cases: Spine[] = [];

  // shell: blue walls over a gray wainscot, a yellow stripe, a dark base
  kit.mat(wall, BOX, [0, H / 2, z0 - 0.15], [W + 0.4, H, 0.3]);
  for (const x of [x0 - 0.15, x1 + 0.15])
    kit.mat(wall, BOX, [x, H / 2, 0], [0.3, H, D]);
  kit.box("matte", "#aab4c0", [0, 0.5, z0 + 0.02], [W, 1.0, 0.04]);
  for (const x of [x0 + 0.02, x1 - 0.02])
    kit.box("matte", "#aab4c0", [x, 0.5, 0], [0.04, 1.0, D]);
  kit.box("matte", "#f2c230", [0, 1.07, z0 + 0.025], [W, 0.1, 0.05]);
  for (const x of [x0 + 0.025, x1 - 0.025])
    kit.box("matte", "#f2c230", [x, 1.07, 0], [0.05, 0.1, D]);
  kit.box("matte", "#26262a", [0, 0.06, z0 + 0.04], [W, 0.12, 0.04]);
  for (const x of [x0 + 0.04, x1 - 0.04])
    kit.box("matte", "#26262a", [x, 0.06, 0], [0.04, 0.12, D]);

  kit.mat(wearMaterial(), UP, [0, 0.004, 0], [W - 0.2, 1, D - 0.2]);
  contactShadows(kit, [
    ...SHELVES.map((s): [number, number, number, number] => [
      s.x,
      (s.z0 + s.z1) / 2,
      1.5,
      s.z1 - s.z0 + 0.6,
    ]),
    [(COUNTER.x0 + COUNTER.x1) / 2, (COUNTER.z0 + COUNTER.z1) / 2, 4.2, 1.8],
  ]);

  // gondola shelving: two back-to-back units per row, one facing each aisle
  const units: Unit[] = [];
  for (const s of SHELVES) {
    const cz = (s.z0 + s.z1) / 2;
    const len = s.z1 - s.z0;
    units.push(
      {
        cx: s.x - 0.015,
        cz,
        yaw: -Math.PI / 2,
        len,
        depth: 0.36,
        height: GONDOLA_H,
        boards: BOARDS_G,
      },
      {
        cx: s.x + 0.015,
        cz,
        yaw: Math.PI / 2,
        len,
        depth: 0.36,
        height: GONDOLA_H,
        boards: BOARDS_G,
      },
    );
  }
  // wall shelving along the back and west walls
  units.push(
    {
      cx: (x0 + BACK_SHELF_END) / 2,
      cz: z0,
      yaw: 0,
      len: BACK_SHELF_END - x0,
      depth: WALL_SHELF - 0.04,
      height: WALL_H,
      boards: BOARDS_W,
    },
    {
      cx: x0,
      cz: (z0 + WALL_SHELF + WEST_SHELF_END) / 2,
      yaw: Math.PI / 2,
      len: WEST_SHELF_END - z0 - WALL_SHELF,
      depth: WALL_SHELF - 0.04,
      height: WALL_H,
      boards: BOARDS_W,
    },
  );
  for (const u of units) {
    shelfUnit(kit, lam, back, u);
    cases.push(
      ...unitBooks(u, rnd, CASE_COLORS.length, {
        minH: 0.18,
        wMin: 0.014,
        wMax: 0.03,
      }),
    );
  }
  // face-out posters on top of every gondola, one per 0.5 m on both sides,
  // standing upright (the last rotation term is zero)
  SHELVES.forEach((s, si) => {
    const n = Math.floor((s.z1 - s.z0) / 0.5);
    for (let i = 0; i < n; i++) {
      const z = s.z0 + 0.3 + i * 0.5;
      for (const side of [-1, 1])
        kit.mat(
          posters,
          cellQuad(4, 4, (si * 5 + i * 3 + (side + 1)) % 16, 0.3, 0.45),
          [s.x + side * 0.17, GONDOLA_H + 0.28, z],
          [1, 1, 1],
          [0, (side * Math.PI) / 2, -side * 0.0],
        );
    }
  });
  // the new-releases wall: big posters in the band above the back shelves
  for (let i = 0; i < 10; i++)
    kit.mat(
      posters,
      cellQuad(4, 4, (i * 3) % 16, 0.52, 0.78),
      [x0 + 0.9 + i * 1.05, 2.5, z0 + 0.035],
      [1, 1, 1],
    );
  for (let i = 0; i < 8; i++)
    kit.mat(
      posters,
      cellQuad(4, 4, (i * 5 + 2) % 16, 0.52, 0.78),
      [x0 + 0.035, 2.5, z0 + 1.2 + i * 1.1],
      [1, 1, 1],
      [0, Math.PI / 2, 0],
    );
  kit.mat(
    paperSign("video-newrel", 384, 96, "#f2c230", "#201a10", ["NEW RELEASES"], {
      font: PRINT,
    }),
    FACE,
    [x0 + 2.2, 2.0 + 0.01, z0 + 0.04],
    [1.6, 0.4, 1],
  );

  // hanging genre signs over the aisles (facing the door) and the west wall
  SHELVES.forEach((s, i) =>
    hanging(kit, signs, [1, 0, 4][i] ?? 0, s.x, s.z1 + 0.35, 0),
  );
  for (const [i, z] of [-3.5, -0.5, 2.5].entries())
    hanging(kit, signs, [2, 5, 3][i % 3] ?? 2, x0 + 0.7, z, Math.PI / 2);

  // the counter: a laminate top, a gray front with a yellow kick, glass candy
  const cw = COUNTER.x1 - COUNTER.x0;
  const cd = COUNTER.z1 - COUNTER.z0;
  const ccx = (COUNTER.x0 + COUNTER.x1) / 2;
  const ccz = (COUNTER.z0 + COUNTER.z1) / 2;
  kit.box("matte", "#9aa3ae", [ccx, 0.47, ccz], [cw, 0.94, cd]);
  kit.box(
    "matte",
    "#f2c230",
    [ccx, 0.05, COUNTER.z1 + 0.01],
    [cw + 0.02, 0.1, 0.03],
  );
  kit.mat(top, BOX, [ccx, TOP - 0.02, ccz], [cw + 0.1, 0.06, cd + 0.1]);
  // a candy shelf along the front, rows of boxes in every color
  kit.box(
    "matte",
    "#c9ccd2",
    [ccx - 0.6, 0.78, COUNTER.z1 + 0.09],
    [1.6, 0.03, 0.18],
  );
  kit.box(
    "matte",
    "#c9ccd2",
    [ccx - 0.6, 0.55, COUNTER.z1 + 0.09],
    [1.6, 0.03, 0.18],
  );
  for (const y of [0.78, 0.55])
    for (let i = 0; i < 12; i++)
      kit.box(
        "matte",
        ["#d8402f", "#f2c230", "#3a9d5d", "#2f5da8", "#e07a2f", "#8a5ad0"][
          (i + (y > 0.6 ? 0 : 2)) % 6
        ] ?? "#d8402f",
        [ccx - 1.3 + i * 0.13, y + 0.06, COUNTER.z1 + 0.09],
        [0.1, 0.1, 0.08],
      );
  // glass candy case on the west end, jars of gum, and a hand-lettered rule
  kit.mat(
    GLASS,
    BOX,
    [COUNTER.x0 + 0.4, TOP + 0.14, ccz + 0.05],
    [0.6, 0.24, 0.5],
  );
  for (let i = 0; i < 12; i++)
    kit.box(
      "matte",
      ["#d8402f", "#f2c230", "#3a9d5d", "#2f5da8"][i % 4] ?? "#d8402f",
      [
        COUNTER.x0 + 0.2 + (i % 4) * 0.13,
        TOP + 0.05 + Math.floor(i / 4) * 0.06,
        ccz - 0.05 + (i % 3) * 0.1,
      ],
      [0.1, 0.05, 0.08],
    );
  kit.mat(
    paperSign(
      "video-rule",
      320,
      200,
      "#f6f0d8",
      "#1c1c20",
      ["BE KIND,", "REWIND", "late fees are real"],
      { border: true },
    ),
    FACE,
    [ccx + 0.4, TOP + 0.25, COUNTER.z0 + 0.12],
    [0.5, 0.31, 1],
    [-0.15, Math.PI, 0],
  );
  kit.mat(
    paperSign(
      "video-member",
      320,
      200,
      "#f2c230",
      "#201a10",
      ["rewards card", "10th rental free", "ask Tasha"],
      { border: true },
    ),
    FACE,
    [COUNTER.x1 + 0.0, 1.5, COUNTER.z0 - 0.02],
    [0.55, 0.34, 1],
    [0, Math.PI, 0],
  );
  // a stack of returns, a bell, a cup of pens, a card spinner
  for (let i = 0; i < 6; i++)
    kit.box(
      "matte",
      "#16161a",
      [6.4, TOP + 0.02 + i * 0.016, ccz + 0.3],
      [0.14, 0.014, 0.19],
      [0, (rnd() - 0.5) * 0.4, 0],
    );
  kit.cyl("metal", "#a98443", [6.0, TOP + 0.02, ccz + 0.3], 0.09, 0.03);
  kit.cyl("gloss", "#c9b894", [5.9, TOP + 0.06, ccz - 0.2], 0.08, 0.12);

  // the return box by the door: a red drop with a slot and a sign
  kit.box("gloss", "#c8102e", [x1 - 0.45, 0.45, 4], [0.5, 0.9, 0.5]);
  kit.box("matte", "#141018", [x1 - 0.45 - 0.254, 0.78, 4], [0.02, 0.06, 0.34]);
  kit.mat(
    paperSign(
      "video-return",
      320,
      200,
      "#f6f0d8",
      "#c8102e",
      ["RETURNS", "be kind, rewind", "no wet tapes"],
      { border: true },
    ),
    FACE,
    [x1 - 0.02, 1.5, 4],
    [0.6, 0.38, 1],
    [0, -Math.PI / 2, 0],
  );
  popcorn(kit, rnd, -3);
  // cartons being unpacked in the back corner: kraft boxes, tape, a flap open
  for (const [bx, by, bz, w, h, d, r] of [
    [x1 - 0.9, 0.17, z0 + 0.6, 0.6, 0.34, 0.45, 0.1],
    [x1 - 1.7, 0.14, z0 + 0.55, 0.5, 0.28, 0.4, -0.15],
    [x1 - 1.0, 0.5, z0 + 0.6, 0.45, 0.32, 0.38, 0.3],
  ] as const) {
    kit.box("matte", "#b8946a", [bx, by, bz], [w, h, d], [0, r, 0]);
    kit.box(
      "matte",
      "#d9c9a0",
      [bx, by + h / 2 + 0.002, bz],
      [0.06, 0.004, d + 0.01],
      [0, r, 0],
    );
  }

  // a cardboard standee near the door
  kit.box("matte", "#4a3a2a", [-6.4, 0.015, 5.0], [0.5, 0.03, 0.3]);
  kit.mat(
    posters,
    cellQuad(4, 4, 9, 0.7, 1.05),
    [-6.4, 0.95, 5.0 + 0.01],
    [1, 1, 1],
    [-0.05, 0.3, 0],
  );
  kit.box(
    "matte",
    "#e8e0c8",
    [-6.4, 0.95, 5.0 - 0.005],
    [0.72, 1.07, 0.01],
    [-0.05, 0.3, 0],
  );

  // lights: troffers in the drop ceiling over every aisle and the counter
  for (const x of [-6.5, -3.5, -0.5, 2.5, 5.5])
    for (const z of [-4.2, -1.2, 1.8, 4.5])
      troffer(kit, [x, H, z], [0.6, 1.2], TUBE);
  return { group: kit.build(), cases };
}
