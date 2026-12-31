// Petal & Stem's static fit-out as one merged group: whitewashed brick over a
// sage wainscot, a butcher-block wrapping counter dressed with ribbon spools,
// a kraft-paper dispenser, a till and a bell, two glass-door coolers full of
// buckets at the back, shelves of vases and trailing plants, dried bunches
// hung from a beam, galvanized buckets standing in water, chalk price lists
// and kraft stem tags, wet concrete with leaf litter. Everything is built once
// in `useMemo` by ../Florist.tsx; the bouquet game's stems and the downloaded
// models are drawn by the room. Layout (bounds, buckets, counter) comes from
// src/game/venues/dining/floristShop.ts. The room is centered on the origin:
// +x east, +z south (the door), -z north (the counter and coolers).

import * as THREE from "three";
import {
  BOUNDS,
  BUCKETS,
  COUNTER,
  COUNTER_TOP,
} from "../../../../game/venues/dining/floristShop.ts";
import { STEMS } from "../../../../game/venues/dining/florist.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  UP,
  contactShadows,
  seeded,
  wearMaterial,
} from "../food/real/kit.ts";
import { poster } from "../../shared/details.ts";
import { hdr } from "../../shared/materials.ts";
import {
  STICK,
  TUBE,
  atlas,
  bigPlant,
  cellQuad,
  chalkboard,
  fit,
  paperSign,
} from "../../real/shop.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x) and depth (z) in meters. */
const W = x1 - x0;
const D = z1 - z0;
/** Floor to ceiling in meters: a Manhattan storefront shop, 3.2 m. */
export const H = 3.2;
/** Wall tint (the wall surface is a plaster texture tinted whitewash). */
const BRICK_WHITE = "#f4efe4";
const SAGE = "#7f9684";
const TERRACOTTA = "#b5694a";
const BRASS = "#a8803a";
const ALU = "#b7bcc0";

/** A low-poly sphere for flower heads and foliage in the coolers. */
const BLOB = new THREE.SphereGeometry(0.5, 6, 4);
/** A galvanized bucket: wider at the rim, capped. */
const BUCKET = new THREE.CylinderGeometry(0.34, 0.26, 1, 18);

/** Stem-tag cells: the eight stems in BUCKETS order. */
const TAG_NAMES = BUCKETS.map(({ stem }) => STEMS[stem].name);

/** Where the coolers stand: two banks against the back wall, 2.1 m each. */
const BANKS = [
  { a: -4.85, b: -2.75 },
  { a: 2.75, b: 4.85 },
] as const;
/** The z of the coolers' front plane: they stand 0.62 m deep from the back wall. */
export const COOLER_FRONT = z0 + 0.62;

/** The palettes of the cooler buckets: head color pairs. */
const BLOOMS: readonly (readonly [string, string])[] = [
  ["#c93a52", "#e07a8c"],
  ["#f4eee4", "#e8dfce"],
  ["#f2b632", "#e39a1e"],
  ["#a98bd1", "#c9b3e6"],
  ["#f1a07a", "#f6c3a4"],
  ["#e87aa8", "#f4a9c6"],
  ["#d9d4c8", "#8fae95"],
  ["#d8553f", "#f08a5c"],
];

/** A bucket of cut flowers standing on `y` at (x, z), the cooler's stock (random body color and bloom palette). */
function stockBucket(
  kit: Kit,
  rnd: () => number,
  x: number,
  y: number,
  z: number,
) {
  const body =
    ["#d8dad8", "#9aa3a0", "#4f6a58", "#c9a98a"][Math.floor(rnd() * 4)] ??
    "#9aa3a0";
  kit.piece("matte", BUCKET, body, [x, y + 0.11, z], [0.36, 0.22, 0.36]);
  const [a, b] = BLOOMS[Math.floor(rnd() * BLOOMS.length)] ??
    BLOOMS[0] ?? ["#fff", "#fff"];
  // stems, then a cluster of heads above the rim
  for (let i = 0; i < 4; i++)
    kit.piece(
      "matte",
      STICK,
      "#4f7a45",
      [x + (rnd() - 0.5) * 0.18, y + 0.34, z + (rnd() - 0.5) * 0.14],
      [0.012, 0.26, 0.012],
      [(rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3],
    );
  for (let i = 0; i < 6; i++) {
    const s = 0.1 + rnd() * 0.06;
    kit.piece(
      "matte",
      BLOB,
      rnd() < 0.5 ? a : b,
      [
        x + (rnd() - 0.5) * 0.26,
        y + 0.44 + rnd() * 0.1,
        z + (rnd() - 0.5) * 0.2,
      ],
      [s, s * 0.8, s],
    );
  }
}

/** One glass-door cooler bank: cabinet, lit back, doors, shelves and stock. */
function cooler(kit: Kit, rnd: () => number, a: number, b: number) {
  const w = b - a;
  const cx = (a + b) / 2;
  const depth = COOLER_FRONT - z0;
  const cz = z0 + depth / 2;
  // plinth and side walls, a header carrying the sign
  kit.box("matte", "#3a3d3f", [cx, 0.07, cz], [w, 0.14, depth]);
  for (const x of [a, b])
    kit.box("metal", ALU, [x, 1.15, cz], [0.05, 2.3, depth]);
  kit.box("metal", ALU, [cx, 2.15, cz], [w, 0.3, depth]);
  // the lit back: a flat cold panel, then the shelves of wire
  kit.piece(
    "glow",
    FACE,
    hdr("#e2efff", 0.9),
    [cx, 1.07, z0 + 0.012],
    [w - 0.06, 1.86, 1],
  );
  const shelfY = [0.14, 0.62, 1.1, 1.58];
  for (const y of shelfY.slice(1))
    kit.box("metal", "#cfd3d6", [cx, y, cz], [w - 0.06, 0.025, depth - 0.04]);
  // a cold strip light under each shelf front
  for (const y of shelfY.slice(1))
    kit.piece(
      "glow",
      FACE,
      hdr("#cfe6ff", 1.4),
      [cx, y - 0.03, COOLER_FRONT - 0.07],
      [w - 0.1, 0.02, 1],
    );
  // stock: four buckets across each level
  for (const y of shelfY) {
    const top = y === 0.14 ? y : y + 0.0125;
    for (let i = 0; i < 4; i++)
      stockBucket(
        kit,
        rnd,
        a + 0.28 + (i * (w - 0.56)) / 3,
        top,
        z0 + 0.3 + rnd() * 0.12,
      );
  }
  // doors: aluminum posts and a pane of glass over each half
  for (const x of [a + 0.03, cx, b - 0.03])
    kit.box("metal", ALU, [x, 1.07, COOLER_FRONT - 0.03], [0.06, 1.86, 0.05]);
  for (const x of [a + w / 4, a + (3 * w) / 4]) {
    kit.mat(
      GLASS,
      BOX,
      [x, 1.07, COOLER_FRONT - 0.03],
      [w / 2 - 0.08, 1.84, 0.02],
    );
  }
  for (const x of [cx - 0.08, cx + 0.08])
    kit.box(
      "metal",
      "#8e9498",
      [x, 1.07, COOLER_FRONT + 0.0],
      [0.02, 0.5, 0.03],
    );
  // the header sign: hand-lettered on a card
  kit.mat(
    paperSign("florist-cooler", 512, 96, "#2f3b34", "#f1ead8", [
      "fresh cut daily",
    ]),
    FACE,
    [cx, 2.15, COOLER_FRONT + 0.003],
    [w - 0.2, 0.2, 1],
  );
}

/** A hanging dried bunch: a twine loop, a tie, stems fanning down and the
 * heads in a loose cluster at the bottom (the bunch hangs upside down). */
function driedBunch(
  kit: Kit,
  rnd: () => number,
  x: number,
  y: number,
  z: number,
  hue: string,
  bloom: string,
) {
  const len = 0.3 + rnd() * 0.18;
  kit.piece("matte", STICK, "#b59a6a", [x, y + 0.1, z], [0.006, 0.2, 0.006]);
  kit.cyl("matte", "#c9b78a", [x, y - 0.015, z], 0.045, 0.03);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rnd();
    const spread = 0.03 + rnd() * 0.05;
    const dx = Math.cos(a) * spread;
    const dz = Math.sin(a) * spread;
    // each stem leans out from the tie toward its head
    kit.piece(
      "matte",
      STICK,
      "#8f7a55",
      [x + dx / 2, y - len / 2, z + dz / 2],
      [0.007, len, 0.007],
      [dz * 2.2, 0, -dx * 2.2],
    );
    const s = 0.035 + rnd() * 0.035;
    kit.piece(
      "matte",
      BLOB,
      i % 3 === 0 ? bloom : hue,
      [x + dx, y - len - rnd() * 0.03, z + dz],
      [s, s * 0.9, s],
    );
  }
}

/** A pot on a shelf with a loose mound of foliage and, usually, a trailing vine. */
function potPlant(
  kit: Kit,
  rnd: () => number,
  x: number,
  y: number,
  z: number,
  trail: boolean,
) {
  const pot =
    [TERRACOTTA, "#e4d9c4", "#5e7a6e", "#c98b5a"][Math.floor(rnd() * 4)] ??
    TERRACOTTA;
  const d = 0.09 + rnd() * 0.05;
  kit.cyl("matte", pot, [x, y + d * 0.45, z], d, d * 0.9);
  const greens = ["#3f7a45", "#4f8a50", "#2f6a40", "#6a9a58", "#58803c"];
  // four or five small leaf clumps at different heights, not one dome
  for (let i = 0; i < 5; i++) {
    const g = greens[Math.floor(rnd() * greens.length)] ?? "#3f7a45";
    const s = 0.06 + rnd() * 0.06;
    kit.piece(
      "matte",
      BLOB,
      g,
      [
        x + (rnd() - 0.5) * d * 1.4,
        y + d * 0.95 + rnd() * 0.1,
        z + (rnd() - 0.5) * d * 1.2,
      ],
      [s * 1.2, s * 0.8, s],
    );
  }
  if (trail)
    for (let i = 0; i < 3; i++) {
      const len = 0.3 + rnd() * 0.45;
      const vx = x + (rnd() - 0.5) * d;
      kit.box(
        "matte",
        "#3a6a3c",
        [vx, y + d * 0.6 - len / 2, z + d * 0.55],
        [0.012, len, 0.01],
      );
      for (let k = 0; k < 4; k++)
        kit.piece(
          "matte",
          BLOB,
          "#4f8a50",
          [vx + (rnd() - 0.5) * 0.03, y + d * 0.6 - rnd() * len, z + d * 0.58],
          [0.04, 0.03, 0.025],
        );
    }
}

/**
 * Builds the whole static shop as one merged group (no ceiling; see
 * `ceilingMaterial`). The caller owns it and disposes it (`disposeGroup`).
 * Deterministic: a fixed seed makes every visit look the same.
 */
export function buildFlorist(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(8021);
  const wall = surface("white_plaster_02", {
    scale: 0.5,
    color: BRICK_WHITE,
    roughness: 0.92,
  });
  const wood = surface("wood_veneer", {
    scale: 1.2,
    color: "#c49a66",
    roughness: 0.62,
  });

  // shell: whitewashed walls on three sides (north, west, east; south is open)
  kit.mat(wall, BOX, [0, H / 2, z0 - 0.15], [W + 0.4, H, 0.3]);
  for (const x of [x0 - 0.15, x1 + 0.15])
    kit.mat(wall, BOX, [x, H / 2, 0], [0.3, H, D]);
  // a painted sage wainscot with a cap rail, and a dark base
  kit.box("matte", SAGE, [0, 0.5, z0 + 0.02], [W, 1.0, 0.04]);
  for (const x of [x0 + 0.02, x1 - 0.02])
    kit.box("matte", SAGE, [x, 0.5, 0], [0.04, 1.0, D]);
  kit.box("matte", "#e9e3d4", [0, 1.02, z0 + 0.03], [W, 0.04, 0.07]);
  for (const x of [x0 + 0.03, x1 - 0.03])
    kit.box("matte", "#e9e3d4", [x, 1.02, 0], [0.07, 0.04, D]);
  kit.box("matte", "#2f2b27", [0, 0.045, z0 + 0.045], [W, 0.09, 0.03]);
  for (const x of [x0 + 0.045, x1 - 0.045])
    kit.box("matte", "#2f2b27", [x, 0.045, 0], [0.03, 0.09, D]);

  // wear and contact shadows on the wet concrete
  kit.mat(wearMaterial(), UP, [0, 0.004, 0], [W - 0.2, 1, D - 0.2]);
  contactShadows(kit, [
    ...BUCKETS.map(({ at: [x, z] }): [number, number, number, number] => [
      x,
      z,
      0.95,
      0.95,
    ]),
    [0, -3.5, 5.4, 1.5],
    [-3.8, -4.7, 2.4, 0.9],
    [3.8, -4.7, 2.4, 0.9],
  ]);
  // leaf litter and fallen petals under the buckets and by the counter
  const LEAF = ["#4a7a3e", "#5f8a48", "#3c6a38"];
  const PETAL = ["#e8809a", "#f4eee4", "#f2b632", "#c93a52"];
  for (let i = 0; i < 46; i++) {
    const nearBucket = BUCKETS[i % BUCKETS.length]?.at ?? [0, 0];
    const bx =
      i < 30
        ? nearBucket[0] + (nearBucket[0] < 0 ? 1 : -1) * rnd() * 1.1
        : (rnd() - 0.5) * 4.6;
    const bz =
      i < 30 ? nearBucket[1] + (rnd() - 0.5) * 1.2 : -2.9 + rnd() * 0.5;
    const s = 0.03 + rnd() * 0.04;
    kit.piece(
      "matte",
      UP,
      i % 3 === 0
        ? (PETAL[i % PETAL.length] ?? "#e8809a")
        : (LEAF[i % LEAF.length] ?? "#4a7a3e"),
      [bx, 0.007 + (i % 5) * 0.0004, bz],
      [s * 1.7, 1, s],
      [0, rnd() * Math.PI * 2, 0],
    );
  }
  // a floor drain and a door mat
  kit.cyl("metal", "#55585a", [0.8, 0.004, 1.2], 0.26, 0.008);
  for (let i = -2; i <= 2; i++)
    kit.box(
      "matte",
      "#20201f",
      [0.8 + i * 0.045, 0.01, 1.2],
      [0.012, 0.004, 0.22],
    );
  kit.box("matte", "#3b3631", [0, 0.012, 4.55], [1.5, 0.022, 0.85]);
  for (let i = -3; i <= 3; i++)
    kit.box("matte", "#524a40", [i * 0.2, 0.025, 4.55], [0.05, 0.006, 0.75]);

  // buckets of the bouquet game: galvanized, standing in water
  for (const {
    at: [x, z],
  } of BUCKETS) {
    kit.piece("metal", BUCKET, "#9ea6aa", [x, 0.25, z], [1, 0.5, 1]);
    kit.cyl("metal", "#7d8589", [x, 0.505, z], 0.7, 0.02);
    // water, a dark glossy disc just under the rim
    kit.piece("gloss", UP, "#2c3f3c", [x, 0.512, z], [0.62, 1, 0.62]);
  }

  // the coolers, flush with the back wall at both corners
  for (const { a, b } of BANKS) cooler(kit, rnd, a, b);

  // the wrapping counter: a painted base with battens, a butcher-block top
  const cw = COUNTER.x1 - COUNTER.x0;
  const cz = (COUNTER.z0 + COUNTER.z1) / 2;
  kit.box("matte", SAGE, [0, 0.47, cz], [cw, 0.94, COUNTER.z1 - COUNTER.z0]);
  for (let x = COUNTER.x0 + 0.3; x < COUNTER.x1; x += 0.6)
    kit.box(
      "matte",
      "#92a898",
      [x, 0.47, COUNTER.z1 + 0.006],
      [0.5, 0.78, 0.012],
    );
  kit.box("matte", "#2b2825", [0, 0.04, COUNTER.z1 + 0.02], [cw, 0.08, 0.04]);
  kit.mat(
    wood,
    BOX,
    [0, COUNTER_TOP - 0.015, cz + 0.05],
    [cw + 0.2, 0.06, COUNTER.z1 - COUNTER.z0 + 0.2],
  );
  const top = COUNTER_TOP + 0.015;
  // ribbon spools on dowels at the west end
  kit.box("matte", "#8a6a48", [-1.45, top + 0.02, -3.8], [0.7, 0.04, 0.2]);
  const SPOOLS = [
    "#e8a0b8",
    "#f4efe4",
    "#6f9a72",
    "#e5b55a",
    "#b7a0d6",
    "#c9604a",
  ];
  for (let i = 0; i < 4; i++) {
    const x = -1.7 + i * 0.2;
    kit.piece(
      "matte",
      STICK,
      "#8a6a48",
      [x, top + 0.2, -3.8],
      [0.015, 0.34, 0.015],
    );
    for (let k = 0; k < 3; k++)
      kit.cyl(
        "gloss",
        SPOOLS[(i + k * 2) % SPOOLS.length] ?? "#e8a0b8",
        [x, top + 0.09 + k * 0.1, -3.8],
        0.12,
        0.07,
      );
  }
  // kraft paper on its spindle at the east end, a tear bar and a sheet pulled out
  for (const z of [-3.95, -3.55])
    kit.box("matte", "#8a6a48", [1.85, top + 0.17, z], [0.04, 0.34, 0.04]);
  kit.cyl("matte", "#b8946a", [1.85, top + 0.25, -3.75], 0.24, 0.4, [
    Math.PI / 2,
    0,
    0,
  ]);
  kit.box("matte", "#c7a678", [1.85, top + 0.06, -3.45], [0.4, 0.004, 0.25]);
  kit.box("metal", "#c3c7ca", [1.85, top + 0.1, -3.32], [0.44, 0.02, 0.02]);
  // a brass bell, a jar of scissors and pens, a spool of twine, a pile of cuttings
  kit.cyl("metal", BRASS, [-1.0, top + 0.02, -3.3], 0.09, 0.03);
  kit.sphere("metal", BRASS, [-1.0, top + 0.05, -3.3], [0.08, 0.06, 0.08]);
  kit.cyl("gloss", "#d9d4c8", [-0.6, top + 0.07, -3.75], 0.08, 0.14);
  for (let i = 0; i < 4; i++)
    kit.box(
      "metal",
      i % 2 ? "#c3c7ca" : "#2b2825",
      [-0.6 + (i - 1.5) * 0.012, top + 0.19, -3.75],
      [0.01, 0.12, 0.01],
      [0.1 * (i - 1.5), 0, 0.1 * (i - 1.5)],
    );
  kit.cyl("matte", "#cdb98e", [1.2, top + 0.03, -3.3], 0.07, 0.06);
  for (let i = 0; i < 16; i++) {
    const s = 0.04 + rnd() * 0.06;
    kit.piece(
      "matte",
      UP,
      i % 4 === 0 ? "#e8809a" : "#4f7a45",
      [0.6 + rnd() * 0.5, top + 0.003, -3.6 + rnd() * 0.4],
      [s * 1.6, 1, s],
      [0, rnd() * Math.PI * 2, 0],
    );
  }
  // a hand-lettered card on the counter
  kit.mat(
    paperSign(
      "florist-counter-card",
      256,
      160,
      "#f1ead8",
      "#4a3a2a",
      ["wrapped free", "tied with ribbon", "cash or card"],
      { border: true },
    ),
    UP,
    [-0.55, top + 0.004, -3.25],
    [0.24, 1, 0.15],
  );

  // back-wall shelves behind the clerk (z0 side): the lower holds kraft rolls
  // and ribbon boxes here, the upper takes the instanced vases from ../Florist.tsx
  for (const y of [1.5, 1.98]) {
    kit.box("matte", "#8a6a48", [0, y, z0 + 0.13], [4.7, 0.04, 0.26]);
    for (const x of [-2.2, 0, 2.2])
      kit.box("metal", "#2b2825", [x, y - 0.06, z0 + 0.04], [0.03, 0.12, 0.03]);
  }
  // kraft rolls and ribbon boxes on the lower shelf; the upper shelf is vases
  for (let i = 0; i < 7; i++) {
    const x = -2.1 + i * 0.7;
    if (i % 2 === 0) {
      kit.cyl("matte", "#b8946a", [x, 1.52 + 0.1, z0 + 0.13], 0.14, 0.2);
      kit.cyl("matte", "#c7a678", [x, 1.52 + 0.1, z0 + 0.13], 0.1, 0.205);
    } else
      kit.box(
        "matte",
        ["#e9e3d4", "#d8a8b4", "#9ab3a0"][(i >> 1) % 3] ?? "#e9e3d4",
        [x, 1.52 + 0.07, z0 + 0.13],
        [0.22, 0.14, 0.18],
      );
  }

  // dried bunches hung from a beam over the counter
  kit.box("matte", "#6a4c34", [0, 2.82, -3.45], [4.4, 0.08, 0.08]);
  for (const x of [-2.1, 2.1])
    kit.piece("matte", STICK, "#2b2825", [x, 3.0, -3.45], [0.015, 0.4, 0.015]);
  const DRY: readonly (readonly [string, string])[] = [
    ["#b79a6a", "#d9b8a0"],
    ["#a98a6a", "#b87a68"],
    ["#c9b78a", "#a9a0c4"],
    ["#9c8a66", "#e2c47a"],
  ];
  for (let i = 0; i < 10; i++) {
    const [h, bl] = DRY[i % DRY.length] ?? DRY[0] ?? ["#b79a6a", "#d9b8a0"];
    driedBunch(kit, rnd, -2.0 + i * 0.44, 2.8 - rnd() * 0.04, -3.45, h, bl);
  }

  // practical lights: two caged bulbs over the counter on cords, tube fixtures
  for (const x of [-1.2, 1.2]) {
    kit.piece("matte", STICK, "#141211", [x, 2.9, -2.6], [0.012, 0.6, 0.012]);
    kit.cyl("matte", "#2b2825", [x, 2.58, -2.6], 0.1, 0.09);
    kit.sphere("glow", hdr("#ffcf92", 2.4), [x, 2.5, -2.6], [0.1, 0.12, 0.1]);
  }
  for (const [x, z] of [
    [-2.2, 0.8],
    [2.2, 0.8],
    [-2.2, 3.4],
    [2.2, 3.4],
  ] as const) {
    kit.piece("matte", DOWN, "#bdbdb4", [x, H - 0.004, z], [1.3, 1, 0.22]);
    kit.piece("glow", DOWN, TUBE, [x, H - 0.012, z], [1.2, 1, 0.12]);
  }
  // side walls: trailing plants on shelves (z within +-3.5, clear of the chalkboards at z 3.72+), stem tags and chalk lists
  for (const x of [x0 + 0.12, x1 - 0.12]) {
    const side = x < 0 ? 1 : -1;
    kit.box("matte", "#8a6a48", [x, 1.8, 0.0], [0.24, 0.04, 7.0]);
    for (let z = -3.6; z <= 3.6; z += 1.2)
      kit.box(
        "metal",
        "#2b2825",
        [x - side * 0.1, 1.74, z],
        [0.03, 0.12, 0.03],
      );
    for (let z = -3.3; z <= 3.3; z += 0.55 + rnd() * 0.25)
      potPlant(kit, rnd, x, 1.82, z, rnd() < 0.6);
  }
  const tags = atlas(
    "florist-stem-tags",
    4,
    2,
    256,
    140,
    (ctx, i, x, y, w, h) => {
      ctx.fillStyle = "#c9a578";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(60,40,20,0.45)";
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
      ctx.fillStyle = "#e9ddc3";
      ctx.beginPath();
      ctx.arc(x + w / 2, y + 22, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3b2a1a";
      ctx.textAlign = "center";
      const name = TAG_NAMES[i] ?? "";
      const price = BUCKETS[i] ? `${STEMS[BUCKETS[i].stem].price} coins` : "";
      fit(ctx, name, HAND, 54, w - 40, "bold");
      ctx.fillText(name, x + w / 2, y + 78);
      ctx.font = `bold 34px ${HAND}`;
      ctx.fillText(price, x + w / 2, y + 118);
    },
  );
  BUCKETS.forEach(({ at: [bx, bz] }, i) => {
    const west = bx < 0;
    kit.mat(
      tags,
      cellQuad(4, 2, i, 0.34, 0.19),
      [west ? x0 + 0.045 : x1 - 0.045, 1.28, bz],
      [1, 1, 1],
      [0, west ? Math.PI / 2 : -Math.PI / 2, 0],
    );
    // the string it hangs from
    kit.box(
      "matte",
      "#e6dbc2",
      [west ? x0 + 0.04 : x1 - 0.04, 1.4, bz],
      [0.004, 0.06, 0.004],
    );
  });
  const price = STEMS;
  const list = BUCKETS.map(
    ({ stem }) => `${price[stem].name}  ${price[stem].price}`,
  );
  kit.mat(
    chalkboard("florist-stem-list", 512, 384, "the stem list", list),
    FACE,
    [x0 + 0.05, 1.95, 4.2],
    [0.95, 0.72, 1],
    [0, Math.PI / 2, 0],
  );
  kit.mat(
    chalkboard("florist-hours", 512, 384, "petal & stem", [
      "pick 3 to 12 stems",
      "wrapped & tied free",
      "open mon to sat",
      "8 till 6",
      "sundays 9 to 3",
      "cash or card",
    ]),
    FACE,
    [x1 - 0.05, 1.95, 4.2],
    [0.95, 0.72, 1],
    [0, -Math.PI / 2, 0],
  );
  // wood frames for both boards
  for (const x of [x0 + 0.04, x1 - 0.04])
    kit.box("matte", "#8a6a48", [x, 1.95, 4.2], [0.03, 0.78, 1.01], undefined);

  // framed botanical prints, high on the side walls
  for (let i = 0; i < 3; i++)
    poster(
      kit.batch,
      { x: x0 + 0.04, y: 2.5, z: -2.8 + i * 2.4, ry: Math.PI / 2 },
      i + 1,
      0.5,
      0.65,
    );
  for (let i = 0; i < 3; i++)
    poster(
      kit.batch,
      { x: x1 - 0.04, y: 2.5, z: -2.8 + i * 2.4, ry: -Math.PI / 2 },
      i + 4,
      0.5,
      0.65,
    );

  bigPlant(kit, [-4.15, 4.1], 1.5);
  bigPlant(kit, [4.15, 4.1], 1.7, "#c9b894");
  // the A-frame chalkboard by the door: two leaning legs and a chalked face
  const aboard = chalkboard("florist-aframe", 384, 512, "fresh today", [
    "peonies are in",
    "tulips by the dozen",
    "ask for the house",
    "bouquet",
    "~ ~ ~",
  ]);
  for (const s of [-1, 1])
    kit.box(
      "matte",
      "#8a6a48",
      [-2.2, 0.5, 4.2 + s * 0.2],
      [0.62, 1.0, 0.03],
      [s * -0.2, 0, 0],
    );
  kit.mat(
    aboard,
    FACE,
    [-2.2, 0.52, 4.2 + 0.2 + 0.02],
    [0.52, 0.8, 1],
    [-0.2, 0, 0],
  );
  return kit.build();
}

/**
 * Plaster for the ceiling plane the room adds at height `H`; the caller pairs
 * it with a downward-facing plane, so it is culled when seen from above.
 */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#d8d2c6", roughness: 0.95 });
}
