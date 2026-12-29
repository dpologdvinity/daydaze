// Vinyl Vault's static fit-out as one merged group plus every record sleeve in
// the crate bins. An East Village record shop: charcoal walls under a flyer
// collage, three long crate bins of sleeves with hand-lettered genre dividers,
// wall racks of face-out covers lit by track spots, a counter with two decks
// and a mixer, a glass listening booth with headphones, boxes of unpriced
// records on the floor. Built once in `useMemo` by ../VinylVault.tsx; the
// platter that spins is the room's own mesh, and the returned sleeves are drawn
// there as one instanced mesh. Layout (bounds, crates, counter, booth) comes
// from src/game/venues/dining/vinylVault.ts. Axes: +x east (the counter and
// booth), +z south (the door), -z north (the back wall).

import * as THREE from "three";
import {
  BOOTH,
  BOUNDS,
  COUNTER,
  CRATES,
} from "../../../../game/venues/dining/vinylVault.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  UP,
  contactShadows,
  seeded,
  wearMaterial,
} from "../food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";
import {
  atlas,
  cellQuad,
  fillRow,
  fit,
  flyer,
  paperSign,
  trackLight,
  type Spine,
} from "../../real/shop.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x) and depth (z) in meters. */
const W = x1 - x0;
const D = z1 - z0;
/** Floor to ceiling in meters: a basement-low painted black ceiling. */
export const H = 3.2;
/** The two decks on the counter: their x centers; the left one (5.0) holds the spinning platter. */
export const DECK_X = [5.0, 6.5] as const;
/** The decks' shared z, and the platter's resting height, in meters. */
export const DECK_Z = -0.62;
export const DECK_TOP = 1.075;
/** Height in meters of a bin's top edge and the width/height of a sleeve (12 in = 0.31 m). */
const BIN_TOP = 0.82;
const SLEEVE = 0.31;
/** Brass for hooks and fittings. */
const BRASS = "#a98443";

/** Sleeve colors: card stock in every dye, plus plain white and black. */
export const SLEEVE_COLORS: readonly string[] = [
  "#e63946",
  "#f1c453",
  "#2a9d8f",
  "#264653",
  "#f4a261",
  "#8d5a97",
  "#e9e3d4",
  "#1d1d1f",
  "#d95f76",
  "#4f9bd9",
  "#7fb069",
  "#d8d2c0",
  "#ff7f50",
  "#3d405b",
];

/** Invented band names, one per cover (32, matching the 8 by 4 atlas). */
const BANDS = [
  "NEON TIDE",
  "the SLOW JAMS",
  "PALM FM",
  "Velvet Hour",
  "GUTTER SAINTS",
  "Static Bloom",
  "HONEY RADAR",
  "Lo-Fi Lagoon",
  "Sunday Fuzz",
  "MIRROR BALL",
  "Night Bus",
  "The Paper Cranes",
  "HEARTBEAT MOTEL",
  "Cold Open",
  "DISCO SUN",
  "Salt & Static",
  "Twin Peaks Mall",
  "ROLLER QUEEN",
  "Orbit Club",
  "Moth Orchestra",
  "SUGAR CRASH",
  "Late Fee",
  "Blue Hour",
  "GLITTER ROT",
  "Wax Lyrical",
  "Pocket Thunder",
  "The Understudies",
  "CHIPTUNE CHURCH",
  "Linen",
  "Rooftop Choir",
  "FULL MOON FUNK",
  "Jelly Ghost",
];
/** Background and motif colors for the covers, cycled per cell. */
const FIELDS = [
  "#e63946",
  "#f1c453",
  "#2a9d8f",
  "#264653",
  "#f4a261",
  "#8d5a97",
  "#e9e3d4",
  "#1d1d1f",
  "#d95f76",
  "#4f9bd9",
  "#7fb069",
  "#ff7f50",
];

/** Thirty-two album covers, 8 by 4 cells: a field, one bold motif, a name. */
function coverAtlas() {
  return atlas("vinyl-covers", 8, 4, 96, 96, (ctx, i, x, y, w, h) => {
    const a = FIELDS[i % FIELDS.length] ?? "#e63946";
    const b = FIELDS[(i * 5 + 3) % FIELDS.length] ?? "#264653";
    ctx.fillStyle = a;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = b;
    switch (i % 5) {
      case 0:
        ctx.beginPath();
        ctx.arc(x + w / 2, y + 40, 26, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 1:
        for (let k = 0; k < 5; k++) ctx.fillRect(x, y + 8 + k * 12, w, 6);
        break;
      case 2:
        ctx.beginPath();
        ctx.moveTo(x + 14, y + 70);
        ctx.lineTo(x + w / 2, y + 10);
        ctx.lineTo(x + w - 14, y + 70);
        ctx.fill();
        break;
      case 3:
        for (let r = 0; r < 3; r++)
          for (let c = 0; c < 3; c++)
            if ((r + c) % 2 === 0)
              ctx.fillRect(x + 14 + c * 22, y + 8 + r * 22, 22, 22);
        break;
      default:
        ctx.beginPath();
        ctx.arc(x + w / 2, y + 40, 30, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(x + w / 2 - 30, y + 40, 60, 16);
    }
    ctx.fillStyle = "#151412";
    ctx.textAlign = "center";
    const name = BANDS[i % BANDS.length] ?? "";
    fit(ctx, name, PRINT, 13, w - 12, "bold");
    ctx.fillText(name, x + w / 2, y + h - 10);
  });
}

/** Divider tab texts, one per atlas cell (16). */
const GENRES = [
  "new arrivals",
  "rock",
  "soul & r&b",
  "jazz",
  "funk & disco",
  "hip hop",
  "latin",
  "ambient",
  "new wave",
  "reggae",
  "country",
  "soundtracks",
  "local bands",
  "$5 bargain",
  "staff picks",
  "used 45s",
];

/** Hand-lettered divider cards for the crate bins, 4 by 4 cells. */
function dividerAtlas() {
  return atlas("vinyl-dividers", 4, 4, 256, 80, (ctx, i, x, y, w, h) => {
    ctx.fillStyle =
      i % 3 === 0 ? "#f6e7a8" : i % 3 === 1 ? "#f3d0d0" : "#e9e3d4";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(40,30,20,0.4)";
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = "#1c1c20";
    ctx.textAlign = "center";
    const g = GENRES[i % GENRES.length] ?? "";
    fit(ctx, g, HAND, 52, w - 28, "bold");
    ctx.fillText(g, x + w / 2, y + h * 0.7);
  });
}

/** Gig-flyer headline and small print, one pair per atlas cell (16; all invented events). */
const FLY_HEADS: readonly (readonly [string, string])[] = [
  ["BASEMENT SHOW", "sat 9pm · $5 · all ages"],
  ["RECORD FAIR", "sun 11 to 4 · free entry"],
  ["OPEN MIC", "tues · sign up at 7"],
  ["FUZZ NIGHT", "three bands · doors 8"],
  ["TAPE RELEASE", "fri · bring a friend"],
  ["ROLLER DISCO", "last sat of the month"],
  ["NEON TIDE", "live · one night only"],
  ["LOST CAT", "orange, answers to Toast"],
  ["SYNTH CLUB", "learn the modular"],
  ["HOUSE PARTY", "ask at the counter"],
  ["PALM FM", "residency · thursdays"],
  ["ZINE SWAP", "bring one, take one"],
  ["SLOW JAMS", "vinyl only · no phones"],
  ["BAND WANTED", "drums + bass, no egos"],
  ["MIDNIGHT MOVIE", "scary and cheap"],
  ["BENEFIT SHOW", "all door to the shelter"],
];
/** Flyer paper, ink and accent colors, cycled by cell. */
const FLY_PALETTES: readonly (readonly [string, string, string])[] = [
  ["#f3ead2", "#1b1b1f", "#d9453a"],
  ["#1b1b1f", "#f3ead2", "#f1c453"],
  ["#f1c453", "#1b1b1f", "#e63946"],
  ["#d95f76", "#1b1b1f", "#f3ead2"],
  ["#4f9bd9", "#f3ead2", "#1b1b1f"],
  ["#7fb069", "#1b1b1f", "#f3ead2"],
];

/** Sixteen photocopied gig flyers, 4 by 4 cells of 160 by 224. */
function flyerAtlas() {
  return atlas("vinyl-flyers", 4, 4, 160, 224, (ctx, i, x, y, w, h) => {
    const [head, small] = FLY_HEADS[i % FLY_HEADS.length] ??
      FLY_HEADS[0] ?? ["", ""];
    flyer(
      ctx,
      x,
      y,
      w,
      h,
      head,
      small,
      i + 3,
      FLY_PALETTES[i % FLY_PALETTES.length] ?? [
        "#f3ead2",
        "#1b1b1f",
        "#d9453a",
      ],
    );
  });
}

/**
 * One bin at `c`: a wood cabinet, a lip, a toe kick and the divider tabs.
 * The two rows of sleeves are appended to `out` as spines for the shared
 * instanced mesh. `tabBase` offsets which divider cells this bin uses (cells
 * wrap modulo 16, so ranges can overlap).
 */
function bin(
  kit: Kit,
  rnd: () => number,
  wood: THREE.Material,
  dividers: THREE.Material,
  c: { x: number; z0: number; z1: number },
  out: Spine[],
  tabBase: number,
) {
  const len = c.z1 - c.z0;
  const cz = (c.z0 + c.z1) / 2;
  kit.mat(wood, BOX, [c.x, BIN_TOP / 2 - 0.02, cz], [1.0, BIN_TOP - 0.04, len]);
  // a lip around the top, so the sleeves stand in a tray
  for (const s of [-1, 1])
    kit.mat(wood, BOX, [c.x + s * 0.48, BIN_TOP + 0.04, cz], [0.04, 0.1, len]);
  for (const s of [-1, 1])
    kit.mat(
      wood,
      BOX,
      [c.x, BIN_TOP + 0.04, cz + (s * (len - 0.04)) / 2],
      [1.0, 0.1, 0.04],
    );
  kit.mat(wood, BOX, [c.x, BIN_TOP + 0.03, cz], [0.04, 0.08, len]);
  // a painted toe kick (a dark plinth)
  kit.box("matte", "#1d1b19", [c.x, 0.05, cz], [1.04, 0.1, len + 0.04]);
  for (const dx of [-0.22, 0.22]) {
    const run = fillRow(
      {
        a: [c.x + dx, c.z0 + 0.08],
        b: [c.x + dx, c.z1 - 0.08],
        y: BIN_TOP,
        yaw: Math.PI / 2,
        maxH: SLEEVE + 0.015,
        d: SLEEVE,
      },
      rnd,
      SLEEVE_COLORS.length,
      { minH: SLEEVE - 0.004, wMin: 0.006, wMax: 0.014 },
    );
    out.push(...run);
    // tabs: a divider every half meter, facing the front of the shop
    for (let z = c.z0 + 0.3; z < c.z1 - 0.2; z += 0.5 + rnd() * 0.15) {
      const i = tabBase + Math.floor(rnd() * 16);
      kit.mat(
        dividers,
        cellQuad(4, 4, i, 0.28, 0.0875),
        [c.x + dx, BIN_TOP + SLEEVE + 0.03, z],
        [1, 1, 1],
      );
      kit.box(
        "matte",
        "#e9e3d4",
        [c.x + dx, BIN_TOP + SLEEVE - 0.04, z - 0.003],
        [0.28, 0.11, 0.006],
      );
    }
  }
}

/** Headphones on a hook: a band and two cups, hung at (x, y, z); the hook sits just above. */
function headphones(kit: Kit, x: number, y: number, z: number) {
  kit.piece(
    "matte",
    new THREE.TorusGeometry(0.5, 0.06, 6, 14, Math.PI),
    "#1d1d1f",
    [x, y, z],
    [0.16, 0.16, 0.16],
  );
  for (const s of [-1, 1])
    kit.cyl("matte", "#c63d3d", [x + s * 0.08, y - 0.02, z], 0.07, 0.04, [
      0,
      0,
      Math.PI / 2,
    ]);
  kit.box("metal", BRASS, [x, y + 0.1, z - 0.02], [0.02, 0.05, 0.02]);
}

/**
 * Everything in the shop as one merged group (no ceiling; see
 * `ceilingMaterial`), and the spines of the sleeves in its bins for the room
 * to draw as one instanced mesh. The caller owns and disposes both.
 */
export function buildVinyl(): { group: THREE.Group; sleeves: Spine[] } {
  const kit = new Kit();
  const rnd = seeded(7733);
  const covers = coverAtlas();
  const dividers = dividerAtlas();
  const flyers = flyerAtlas();
  const wall = surface("painted_plaster_wall", {
    scale: 0.5,
    color: "#66706f",
    roughness: 0.92,
  });
  const wood = surface("wood_veneer", {
    scale: 1.2,
    color: "#8a5f3d",
    roughness: 0.6,
  });
  const dark = surface("dark_wooden_planks", {
    scale: 1,
    color: "#3a2a20",
    roughness: 0.6,
  });
  const sleeves: Spine[] = [];

  // shell: charcoal plaster, black baseboard
  kit.mat(wall, BOX, [0, H / 2, z0 - 0.15], [W + 0.4, H, 0.3]);
  for (const x of [x0 - 0.15, x1 + 0.15])
    kit.mat(wall, BOX, [x, H / 2, 0], [0.3, H, D]);
  kit.box("matte", "#141312", [0, 0.07, z0 + 0.03], [W, 0.14, 0.06]);
  for (const x of [x0 + 0.03, x1 - 0.03])
    kit.box("matte", "#141312", [x, 0.07, 0], [0.06, 0.14, D]);

  // wear on the dark linoleum and shadows under the bins and counter
  kit.mat(wearMaterial(), UP, [0, 0.004, 0], [W - 0.2, 1, D - 0.2]);
  contactShadows(kit, [
    ...CRATES.map((c): [number, number, number, number] => [
      c.x,
      (c.z0 + c.z1) / 2,
      1.8,
      c.z1 - c.z0 + 0.8,
    ]),
    [(COUNTER.x0 + COUNTER.x1) / 2, (COUNTER.z0 + COUNTER.z1) / 2, 4.2, 2],
  ]);

  // the three crate bins, a different range of dividers on each
  CRATES.forEach((c, i) => bin(kit, rnd, wood, dividers, c, sleeves, i * 5));

  // wall racks: rails of face-out covers, three rows high, along three walls
  const rail = (
    a: number,
    b: number,
    y: number,
    along: "x" | "z",
    plane: number,
    yaw: number,
    dir: number,
  ) => {
    for (let t = a; t < b; t += 0.38) {
      if (rnd() < 0.05) continue;
      const cell = Math.floor(rnd() * 32);
      const pos: [number, number, number] =
        along === "x"
          ? [t, y, plane + dir * 0.034]
          : [plane + dir * 0.034, y, t];
      kit.mat(
        covers,
        cellQuad(8, 4, cell, 0.3, 0.3),
        pos,
        [1, 1, 1],
        [-0.08, yaw, 0],
      );
    }
    // the ledge each row of covers leans on
    if (along === "x")
      kit.mat(
        dark,
        BOX,
        [(a + b) / 2, y - 0.165, plane + dir * 0.04],
        [b - a, 0.025, 0.08],
      );
    else
      kit.mat(
        dark,
        BOX,
        [plane + dir * 0.04, y - 0.165, (a + b) / 2],
        [0.08, 0.025, b - a],
      );
  };
  for (const y of [1.4, 1.85, 2.3]) {
    rail(x0 + 0.5, 4.7, y, "x", z0, 0, 1);
    rail(z0 + 0.5, z1 - 0.8, y, "z", x0, Math.PI / 2, 1);
  }
  for (const y of [1.55, 2.0])
    rail(0.8, z1 - 0.8, y, "z", x1, -Math.PI / 2, -1);

  // the gig-flyer collage: overlapping photocopies in the bands between
  const flyerAt = (
    x: number,
    y: number,
    z: number,
    yaw: number,
    layer: number,
  ) => {
    const cell = Math.floor(rnd() * 16);
    const s = 0.2 + rnd() * 0.12;
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const o = 0.004 + layer * 0.0015;
    kit.mat(
      flyers,
      cellQuad(4, 4, cell, s, s * 1.4),
      [x + sn * o, y, z + c * o],
      [1, 1, 1],
      [0, yaw, (rnd() - 0.5) * 0.12],
    );
  };
  for (let i = 0; i < 46; i++) {
    const y = rnd() < 0.5 ? 0.55 + rnd() * 0.5 : 2.65 + rnd() * 0.4;
    flyerAt(x0 + 0.4 + rnd() * 12.6, y, z0 + 0.02, 0, i);
  }
  for (let i = 0; i < 40; i++) {
    const y = rnd() < 0.5 ? 0.55 + rnd() * 0.5 : 2.65 + rnd() * 0.4;
    flyerAt(x0 + 0.02, y, z0 + 0.6 + rnd() * 10.4, Math.PI / 2, i);
  }
  for (let i = 0; i < 26; i++)
    flyerAt(x1 - 0.02, 0.6 + rnd() * 2.4, -3.3 + rnd() * 8.8, -Math.PI / 2, i);

  // the counter: a wood front, a black top, decks, a mixer, a till
  const cw = COUNTER.x1 - COUNTER.x0;
  const cd = COUNTER.z1 - COUNTER.z0;
  const ccx = (COUNTER.x0 + COUNTER.x1) / 2;
  const ccz = (COUNTER.z0 + COUNTER.z1) / 2;
  kit.mat(wood, BOX, [ccx, 0.48, ccz], [cw, 0.96, cd]);
  kit.box("gloss", "#18181a", [ccx, 0.985, ccz], [cw + 0.1, 0.04, cd + 0.1]);
  // price-sticker bands and a taped sign on the front
  kit.box(
    "matte",
    "#f1c453",
    [ccx - 1.2, 0.5, COUNTER.z1 + 0.003],
    [0.5, 0.05, 0.004],
  );
  kit.mat(
    paperSign(
      "vinyl-nobags",
      256,
      160,
      "#f3ead2",
      "#c8261f",
      ["NO BAGS", "past the counter", "thank you!"],
      { border: true },
    ),
    FACE,
    [ccx + 1.0, 0.62, COUNTER.z1 + 0.006],
    [0.4, 0.25, 1],
  );
  kit.mat(
    paperSign(
      "vinyl-price",
      256,
      160,
      "#f6e7a8",
      "#1c1c20",
      ["every record", "30 coins", "dig away"],
      { border: true },
    ),
    FACE,
    [ccx - 0.2, 0.62, COUNTER.z1 + 0.006],
    [0.4, 0.25, 1],
  );
  // two decks and a mixer between them
  for (const dx of DECK_X) {
    kit.box(
      "gloss",
      "#232326",
      [dx, DECK_TOP - 0.03, DECK_Z],
      [0.46, 0.06, 0.38],
    );
    kit.cyl("metal", "#9a9ca0", [dx, DECK_TOP + 0.002, DECK_Z], 0.05, 0.004);
    kit.box(
      "metal",
      "#b9bbbe",
      [dx + 0.17, DECK_TOP + 0.03, DECK_Z - 0.1],
      [0.012, 0.012, 0.22],
      [0, 0.4, 0],
    );
    for (const k of [-1, 1])
      kit.box(
        "metal",
        "#e4e4e4",
        [dx - 0.2, DECK_TOP + 0.01, DECK_Z + k * 0.11],
        [0.03, 0.01, 0.03],
      );
  }
  kit.box(
    "gloss",
    "#2a2a2e",
    [(DECK_X[0] + DECK_X[1]) / 2, DECK_TOP - 0.025, DECK_Z],
    [0.34, 0.07, 0.32],
  );
  for (let i = 0; i < 6; i++)
    kit.cyl(
      "metal",
      i % 2 ? "#d83a3a" : "#e4e4e4",
      [
        (DECK_X[0] + DECK_X[1]) / 2 - 0.12 + i * 0.048,
        DECK_TOP + 0.02,
        DECK_Z + 0.04,
      ],
      0.025,
      0.02,
    );
  kit.box(
    "glow",
    hdr("#f1c453", 1.5),
    [(DECK_X[0] + DECK_X[1]) / 2, DECK_TOP + 0.012, DECK_Z - 0.1],
    [0.22, 0.004, 0.02],
  );
  // a stack of new arrivals on the counter and a cup of pens
  for (let i = 0; i < 7; i++)
    kit.box(
      "matte",
      SLEEVE_COLORS[(i * 3) % SLEEVE_COLORS.length] ?? "#e63946",
      [4.5, 1.005 + i * 0.006 + 0.004, -0.3],
      [0.31, 0.006, 0.31],
      [0, (rnd() - 0.5) * 0.3, 0],
    );
  kit.cyl("gloss", "#c9b894", [7.25, 1.06, -0.25], 0.08, 0.12);
  for (let i = 0; i < 4; i++)
    kit.box(
      "matte",
      "#c8261f",
      [7.25 + (i - 1.5) * 0.012, 1.17, -0.25],
      [0.01, 0.12, 0.01],
      [0.1 * (i - 1.5), 0, 0],
    );

  // two shelves on the east wall behind the counter: rarities in plastic on
  // the lower (the room adds a boombox and a radio as models)
  const sx = x1 - 0.14;
  kit.mat(dark, BOX, [sx, 1.7, -1.5], [0.28, 0.04, 3.6]);
  kit.mat(dark, BOX, [sx, 2.3, -1.5], [0.28, 0.04, 3.6]);
  for (let i = 0; i < 7; i++)
    kit.mat(
      covers,
      cellQuad(8, 4, (i * 3) % 32, 0.26, 0.26),
      [sx - 0.04, 1.86, -3.2 + i * 0.5],
      [1, 1, 1],
      [-0.1, -Math.PI / 2, 0],
    );

  // the glass listening booth: two panes, a bench, a deck, a stool, headphones
  const bw = BOOTH.x1 - BOOTH.x0;
  const bd = BOOTH.z1 - BOOTH.z0;
  const bcx = (BOOTH.x0 + BOOTH.x1) / 2;
  kit.mat(GLASS, BOX, [bcx, 1.2, BOOTH.z1], [bw, 2.4, 0.04]);
  kit.mat(
    GLASS,
    BOX,
    [BOOTH.x0, 1.2, (BOOTH.z0 + BOOTH.z1) / 2],
    [0.04, 2.4, bd],
  );
  kit.box("metal", "#1d1d1f", [bcx, 2.4, BOOTH.z1], [bw, 0.05, 0.06]);
  kit.box(
    "metal",
    "#1d1d1f",
    [BOOTH.x0, 2.4, (BOOTH.z0 + BOOTH.z1) / 2],
    [0.06, 0.05, bd],
  );
  for (const [x, z] of [
    [BOOTH.x0, BOOTH.z1],
    [BOOTH.x1, BOOTH.z1],
    [BOOTH.x0, BOOTH.z0],
  ] as const)
    kit.box("metal", "#1d1d1f", [x, 1.2, z], [0.06, 2.4, 0.06]);
  kit.mat(wood, BOX, [bcx, 0.75, z0 + 0.4], [bw - 0.4, 0.05, 0.6]);
  for (const x of [BOOTH.x0 + 0.3, BOOTH.x1 - 0.3])
    kit.mat(wood, BOX, [x, 0.36, z0 + 0.4], [0.05, 0.72, 0.5]);
  kit.box("gloss", "#232326", [bcx - 0.5, 0.8, z0 + 0.4], [0.46, 0.05, 0.38]);
  kit.cyl("gloss", "#101012", [bcx - 0.5, 0.835, z0 + 0.4], 0.32, 0.008);
  kit.cyl("matte", "#e63946", [bcx - 0.5, 0.84, z0 + 0.4], 0.1, 0.004);
  headphones(kit, bcx + 0.2, 1.5, z0 + 0.06);
  headphones(kit, bcx + 0.6, 1.5, z0 + 0.06);
  // a tape-labeled speaker on each side of the booth's back wall
  for (const x of [BOOTH.x0 + 0.35, BOOTH.x1 - 0.35]) {
    kit.box("matte", "#1a1a1c", [x, 1.25, z0 + 0.25], [0.4, 0.6, 0.35]);
    kit.cyl("matte", "#2c2c30", [x, 1.15, z0 + 0.435], 0.26, 0.01, [
      Math.PI / 2,
      0,
      0,
    ]);
    kit.cyl("matte", "#2c2c30", [x, 1.4, z0 + 0.435], 0.12, 0.01, [
      Math.PI / 2,
      0,
      0,
    ]);
  }
  kit.mat(
    paperSign(
      "vinyl-listen",
      256,
      160,
      "#f3ead2",
      "#1c1c20",
      ["listening station", "ask before you spin", "30 coins"],
      { border: true },
    ),
    FACE,
    [bcx, 1.9, z0 + 0.03],
    [0.6, 0.38, 1],
  );

  // practical lights: tracks of warm spots over the back and west racks
  trackLight(kit, [-1.5, H, z0 + 1.0], 11, 7, { lean: -0.5 });
  trackLight(kit, [x0 + 1.0, H, 0], 10, 6, { alongZ: true, lean: 0.5 });
  trackLight(kit, [-1.0, H, 1.5], 9, 4);
  return { group: kit.build(), sleeves };
}

/**
 * Matte black paint for the ceiling plane the room adds at height `H`; paired
 * with a downward-facing plane, so it is culled when seen from above.
 */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#1c1b1a", roughness: 0.95 });
}
