// Swell Surf Co.'s static fit-out as one merged group: a Jersey-shore-style
// surf shack with corrugated tin and plank walls, a plank deck, a counter with
// hand-painted rate boards and a wax bin, a rack of real-shaped boards on the
// east wall, a wetsuit wall, a pegboard of flip-flops, stickers on everything,
// a fishnet under the tin roof, string lights, and on the sand a rental rack,
// two striped beach chairs under an umbrella, a cooler, towels and a beach
// ball. The surf break itself (water, wave, board) stays in ../SurfShack.tsx,
// which calls `buildSurf` once in `useMemo` and disposes the group on unmount.
// Layout rectangles (SHACK, RACK, CHAIRS) come from
// src/game/venues/water/surfShack.ts; units are meters, +z is south (toward the
// shack's back), the sea is to the north. All names and copy are invented.

import * as THREE from "three";
import {
  CHAIRS,
  RACK,
  SHACK,
  SHACK_BOARD_COUNT,
  shackBoardZ,
} from "../../../../game/venues/water/surfShack.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  DOWN,
  FACE,
  HAND,
  Kit,
  UP,
  contactShadows,
  seeded,
} from "../../shops/food/real/kit.ts";
import { poster, stringLights } from "../../shared/details.ts";
import { canvasTex } from "../../shared/materials.ts";
import {
  STICK,
  atlas,
  chalkboard,
  fit,
  paperSign,
  type V3,
} from "../../real/shop.ts";

/** Board colors: the sherbet shades of a rental fleet. */
export const BOARD_COLORS = [
  "#ff5a9a",
  "#3fd0c8",
  "#ffd84f",
  "#ff8a3d",
  "#9b6cff",
  "#f4f0e0",
  "#4fa0e8",
];
// Shared unit shapes, scaled per use: a cylinder (cups, discs) and a rough ball.
const CUP = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const BLOB = new THREE.SphereGeometry(0.5, 6, 4);

/** A fin: a swept quadrilateral, 12 cm tall, 1 cm thick. */
const finGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.09, 0);
  s.lineTo(0.02, 0.12);
  s.lineTo(0, 0.12);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
})();

/** One finished board's parts, baked standing with its base at the origin,
 * the deck facing +z and leaning back by `tilt` radians. */
type BoardParts = {
  body: THREE.BufferGeometry;
  stripe: THREE.BufferGeometry;
  fins: THREE.BufferGeometry[];
};
// Cache keyed by size and tilt, so the 17 boards share a few geometries. The
// geometries live for the module's life; disposing the built group frees their
// GPU copies, and three re-uploads them if a later build reuses them.
const boards = new Map<string, BoardParts>();

/** A surfboard outline `len` long and `wid` wide, the nose at +y: pointed nose,
 * widest a little ahead of the middle, a rounded tail; 0.05 thick. */
function boardParts(len: number, wid: number, tilt: number): BoardParts {
  const key = `${len}|${wid}|${tilt}`;
  const cached = boards.get(key);
  if (cached) return cached;
  const half = (t: number) =>
    (wid / 2) * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.1)), 0.55);
  const shape = new THREE.Shape();
  const n = 14;
  shape.moveTo(0, 0);
  for (let i = 1; i <= n; i++) shape.lineTo(half(i / n), (i / n) * len);
  for (let i = n - 1; i >= 1; i--) shape.lineTo(-half(i / n), (i / n) * len);
  shape.closePath();
  const lean = (g: THREE.BufferGeometry) => g.rotateX(-tilt);
  const body = lean(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 1,
      curveSegments: 1,
    }).translate(0, 0, -0.02),
  );
  const stripe = lean(
    BOX.clone()
      .scale(wid * 0.28, len * 0.6, 0.004)
      .translate(0, len * 0.5, 0.054),
  );
  const fins = [-0.07, 0, 0.07].map((dx) =>
    lean(finGeo.clone().translate(dx - 0.045, 0.04, -0.06)),
  );
  const parts = { body, stripe, fins };
  boards.set(key, parts);
  return parts;
}

/** A surfboard standing at `at` ([x, y, z], its base), its deck turned to face
 * yaw `face` (radians), leaning back `tilt` radians, `len` long and `wid`
 * wide, in `color` with an `accent` stripe and three fins. */
function board(
  kit: Kit,
  color: string,
  accent: string,
  at: V3,
  len: number,
  wid: number,
  face: number,
  tilt: number,
) {
  const p = boardParts(len, wid, tilt);
  const rot: V3 = [0, face, 0];
  kit.piece("gloss", p.body, color, at, [1, 1, 1], rot);
  kit.piece("gloss", p.stripe, accent, at, [1, 1, 1], rot);
  for (const f of p.fins) kit.piece("matte", f, "#1d1d20", at, [1, 1, 1], rot);
}

/** A striped canvas material: `a` and `b` in `n` bands. */
function striped(a: string, b: string, n: number): THREE.MeshStandardMaterial {
  const map = canvasTex(64, 64, (ctx) => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? b : a;
      ctx.fillRect((i * 64) / n, 0, 64 / n + 1, 64);
    }
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
}

// Titles of the four counter rate boards (the atlas cells, left to right, top
// to bottom); the subtitles are in `rateBoards`.
const RATES = ["RENTALS", "LESSONS", "WAX + LEASHES", "SURF REPORT"];

/** Hand-painted rate boards for the counter front, 2 by 2 cells. */
function rateBoards() {
  const bg = ["#ff5a9a", "#3fd0c8", "#ffd84f", "#4fa0e8"];
  const sub = [
    "by the hour · ask Kai",
    "first wave free",
    "wax $1 · leash $5",
    "2 to 3 ft · glassy",
  ];
  return atlas("surf-rates", 2, 2, 320, 160, (ctx, i, x, y, w, h) => {
    ctx.fillStyle = bg[i] ?? "#ff5a9a";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#fff6e0";
    ctx.lineWidth = 7;
    ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
    ctx.fillStyle = i === 2 ? "#201a10" : "#fff6e0";
    ctx.textAlign = "center";
    const t = RATES[i] ?? "";
    fit(ctx, t, HAND, 62, w - 50, "bold");
    ctx.fillText(t, x + w / 2, y + 76);
    ctx.font = `28px ${HAND}`;
    ctx.fillText(sub[i] ?? "", x + w / 2, y + 122);
  });
}

/** A transparent diamond fishnet for hanging under the roof. */
function netMaterial(): THREE.MeshBasicMaterial {
  const map = canvasTex(
    64,
    64,
    (ctx) => {
      ctx.clearRect(0, 0, 64, 64);
      ctx.strokeStyle = "#cdbf98";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(64, 64);
      ctx.moveTo(0, 64);
      ctx.lineTo(64, 0);
      ctx.stroke();
    },
    [8, 8],
  );
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
  });
}

/** A hung wetsuit: torso, two arms, two legs, a colored panel and a hanger. */
function wetsuit(kit: Kit, x: number, z: number, color: string, panel: string) {
  const y = 1.95;
  kit.box("matte", "#cfd3d6", [x, y + 0.03, z], [0.4, 0.015, 0.015]);
  kit.box("matte", color, [x, y - 0.3, z], [0.34, 0.5, 0.14]);
  kit.box("matte", panel, [x, y - 0.3, z + 0.072], [0.1, 0.5, 0.004]);
  for (const s of [-1, 1]) {
    kit.box(
      "matte",
      color,
      [x + s * 0.24, y - 0.4, z],
      [0.1, 0.55, 0.1],
      [0, 0, s * 0.12],
    );
    kit.box("matte", color, [x + s * 0.09, y - 0.95, z], [0.14, 0.62, 0.11]);
  }
}

/** Everything in the shack and on the sand, merged into one group (a draw per
 * material). The caller owns the group and disposes it. */
export function buildSurf(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(9091);
  const tin = surface("corrugated_iron", {
    scale: 0.8,
    color: "#6fc7cf",
    roughness: 0.6,
  });
  const planks = surface("weathered_plank_siding", {
    scale: 0.6,
    color: "#d8cdb4",
    roughness: 0.85,
  });
  const deck = surface("wood_floor", {
    scale: 0.6,
    color: "#a98a68",
    roughness: 0.8,
  });
  const roof = surface("corrugated_iron", {
    scale: 0.8,
    color: "#ff9ec2",
    roughness: 0.5,
  });
  const rates = rateBoards();
  const sw = SHACK.x1 - SHACK.x0;
  const sd = SHACK.z1 - SHACK.z0;
  const sx = (SHACK.x0 + SHACK.x1) / 2;
  const sz = (SHACK.z0 + SHACK.z1) / 2;
  // y of the deck's top surface, and of the roof's underside
  const TOP = 0.2;
  const ROOF_Y = 3.1;

  // the deck, then tin over planks on the north and east walls
  kit.mat(deck, BOX, [sx - 0.25, 0.1, sz], [sw + 0.5, 0.2, sd + 0.6]);
  kit.mat(tin, BOX, [sx, 1.7, SHACK.z0], [sw, 2.9, 0.12]);
  kit.mat(tin, BOX, [SHACK.x1, 1.7, sz], [0.12, 2.9, sd]);
  kit.mat(planks, BOX, [sx, 0.65, SHACK.z0 + 0.07], [sw, 0.9, 0.04]);
  kit.mat(planks, BOX, [SHACK.x1 - 0.07, 0.65, sz], [0.04, 0.9, sd]);
  // the roof: tin from below (culled from above), pink fascia all round, a net
  kit.mat(roof, DOWN, [sx - 0.2, ROOF_Y, sz], [sw + 1.0, 1, sd + 0.6]);
  for (const dz of [-1, 1])
    kit.box(
      "matte",
      "#ff7fae",
      [sx - 0.2, ROOF_Y + 0.03, sz + (dz * (sd + 0.6)) / 2],
      [sw + 1.0, 0.14, 0.05],
    );
  for (const dx of [-1, 1])
    kit.box(
      "matte",
      "#ff7fae",
      [sx - 0.2 + (dx * (sw + 1.0)) / 2, ROOF_Y + 0.03, sz],
      [0.05, 0.14, sd + 0.6],
    );
  kit.mat(
    netMaterial(),
    DOWN,
    [sx + 0.8, ROOF_Y - 0.08, sz - 0.2],
    [sw - 1.6, 1, sd - 1.2],
  );
  for (const x of [SHACK.x0 + 0.1, SHACK.x1 - 0.1])
    for (const z of [SHACK.z0 + 0.1, SHACK.z1 - 0.1])
      kit.box("matte", "#8a6a48", [x, 1.6, z], [0.12, 3.0, 0.12]);

  // the counter on the west side, a shutter awning propped open above it
  const cx = SHACK.x0 + 0.3;
  kit.mat(planks, BOX, [cx, TOP + 0.55, sz + 0.2], [0.6, 1.1, sd - 0.8]);
  kit.box(
    "gloss",
    "#8a6a48",
    [cx, TOP + 1.12, sz + 0.2],
    [0.74, 0.05, sd - 0.7],
  );
  kit.mat(
    roof,
    BOX,
    [SHACK.x0 - 0.3, 2.65, sz + 0.2],
    [1.1, 0.05, sd - 0.7],
    [0, 0, 0.5],
  );
  for (const z of [SHACK.z0 + 0.5, SHACK.z1 - 0.5])
    kit.piece(
      "matte",
      STICK,
      "#8a6a48",
      [SHACK.x0 - 0.8, 1.3, z],
      [0.05, 2.5, 0.05],
    );
  RATES.forEach((_, i) => {
    kit.mat(
      rates,
      new THREE.PlaneGeometry(0.9, 0.45),
      [SHACK.x0 + 0.005, TOP + 0.62, 2.9 + i * 1.2],
      [1, 1, 1],
      [0, -Math.PI / 2, 0],
    );
  });
  // three wax bins on the counter top, each holding five colored wax bars
  // (the till, shells and trophy are separate models)
  for (let i = 0; i < 3; i++) {
    kit.box(
      "matte",
      "#8a6a48",
      [cx, TOP + 1.2, 5.6 + i * 0.35],
      [0.3, 0.1, 0.3],
    );
    for (let k = 0; k < 5; k++)
      kit.box(
        "gloss",
        ["#ff7fae", "#f4e8a0", "#7fd8ff", "#c8a0ff", "#e8e8e0"][(k + i) % 5] ??
          "#fff",
        [cx + (k - 2) * 0.05, TOP + 1.27, 5.6 + i * 0.35],
        [0.04, 0.05, 0.07],
      );
  }
  kit.mat(
    paperSign("surf-wax", 256, 96, "#fff6c8", "#201a10", ["wax · $1"], {
      font: HAND,
    }),
    FACE,
    [cx, TOP + 1.45, 6.3],
    [0.4, 0.15, 1],
    [0, -Math.PI / 2, 0],
  );

  // the board rack on the east wall: eleven boards leaning on a wooden rail
  kit.box(
    "matte",
    "#8a6a48",
    [SHACK.x1 - 0.2, 0.45, sz],
    [0.18, 0.08, sd - 0.6],
  );
  kit.box(
    "matte",
    "#8a6a48",
    [SHACK.x1 - 0.12, 1.3, sz],
    [0.06, 0.08, sd - 0.6],
  );
  for (let i = 0; i < SHACK_BOARD_COUNT; i++) {
    const len = [1.85, 2.2, 2.7, 1.95, 2.45][i % 5] ?? 2.2;
    board(
      kit,
      BOARD_COLORS[i % BOARD_COLORS.length] ?? "#ff5a9a",
      BOARD_COLORS[(i + 3) % BOARD_COLORS.length] ?? "#fff",
      [SHACK.x1 - 0.3, TOP + 0.05, shackBoardZ(i)],
      len,
      0.5,
      -Math.PI / 2,
      0.06,
    );
  }
  // the wetsuit wall and the flip-flop pegboard on the north wall
  kit.box(
    "metal",
    "#c9ccd0",
    [SHACK.x0 + 2.2, 1.98, SHACK.z0 + 0.2],
    [2.8, 0.03, 0.03],
  );
  ["#1d1d20", "#2f6db0", "#1d1d20", "#d8402f", "#1d1d20", "#3a9d5d"].forEach(
    (c, i) =>
      wetsuit(
        kit,
        SHACK.x0 + 1.0 + i * 0.5,
        SHACK.z0 + 0.2,
        c,
        ["#ff5a9a", "#ffd84f", "#3fd0c8"][i % 3] ?? "#fff",
      ),
  );
  kit.mat(planks, BOX, [SHACK.x1 - 1.6, 1.5, SHACK.z0 + 0.1], [1.7, 1.3, 0.04]);
  for (let r = 0; r < 4; r++)
    for (let k = 0; k < 6; k++) {
      const col =
        ["#ff5a9a", "#3fd0c8", "#ffd84f", "#4fa0e8", "#f4f0e0", "#ff8a3d"][
          (r * 2 + k) % 6
        ] ?? "#fff";
      const px = SHACK.x1 - 2.3 + k * 0.27;
      kit.box(
        "gloss",
        col,
        [px, 1.1 + r * 0.28, SHACK.z0 + 0.15],
        [0.11, 0.26, 0.012],
      );
      kit.piece(
        "matte",
        STICK,
        "#2b2825",
        [px, 1.1 + r * 0.28 + 0.12, SHACK.z0 + 0.15],
        [0.01, 0.06, 0.01],
      );
    }
  kit.mat(
    paperSign(
      "surf-flops",
      256,
      96,
      "#3fd0c8",
      "#fff6e0",
      ["flip-flops · $5"],
      { font: HAND },
    ),
    FACE,
    [SHACK.x1 - 1.6, 2.35, SHACK.z0 + 0.14],
    [0.9, 0.3, 1],
  );
  kit.mat(
    paperSign(
      "surf-feet",
      256,
      128,
      "#fff6c8",
      "#c8261f",
      ["NO BARE FEET", "in the shop, please"],
      { font: HAND, border: true },
    ),
    FACE,
    [SHACK.x0 + 0.5, 2.3, SHACK.z0 + 0.14],
    [0.6, 0.3, 1],
  );
  // photos and a sticker or two on every flat wall
  for (let i = 0; i < 5; i++)
    poster(
      kit.batch,
      { x: SHACK.x0 + 1.0 + i * 0.65, y: 2.45, z: SHACK.z0 + 0.1, ry: 0 },
      i + 1,
      0.4,
      0.3,
    );
  const SK = ["#ff5a9a", "#ffd84f", "#3fd0c8", "#4fa0e8", "#ff8a3d"];
  for (let i = 0; i < 60; i++) {
    const s = 0.07 + rnd() * 0.08;
    const onNorth = i % 2 === 0;
    const p: V3 = onNorth
      ? [
          SHACK.x0 + 0.4 + rnd() * (sw - 0.8),
          0.5 + rnd() * 1.6,
          SHACK.z0 + 0.135,
        ]
      : [
          SHACK.x1 - 0.135,
          0.5 + rnd() * 1.6,
          SHACK.z0 + 0.4 + rnd() * (sd - 0.8),
        ];
    // the east wall is mostly rack, so only every third sticker meant for it
    // is kept (the random draws above still happen, keeping the layout fixed)
    if (!onNorth && i % 3) continue;
    kit.box(
      "gloss",
      SK[i % SK.length] ?? "#ff5a9a",
      p,
      onNorth ? [s, s * 0.8, 0.004] : [0.004, s * 0.8, s],
      [0, 0, (rnd() - 0.5) * 0.4],
    );
  }
  // string lights under the roof: one along the south edge and one running
  // diagonally from the north-west corner to the south-east (the buoys that
  // hang here are models, placed in ../SurfShack.tsx)
  stringLights(
    kit.batch,
    [SHACK.x0 - 0.1, 2.9, SHACK.z1 - 0.2],
    [SHACK.x1 - 0.2, 2.9, SHACK.z1 - 0.2],
    14,
    "#ffd27a",
    0.3,
  );
  stringLights(
    kit.batch,
    [SHACK.x0 - 0.1, 2.9, SHACK.z0 + 0.2],
    [SHACK.x1 - 0.2, 2.9, SHACK.z1 - 0.2],
    12,
    "#ffb1d0",
    0.3,
  );

  // the rental rack on the sand: boards standing on a plank, leashes hanging
  const rx = (RACK.x0 + RACK.x1) / 2;
  const rz = (RACK.z0 + RACK.z1) / 2;
  kit.box("matte", "#8a6a48", [rx, 0.12, rz], [RACK.x1 - RACK.x0, 0.12, 0.5]);
  kit.box(
    "matte",
    "#8a6a48",
    [rx, 0.95, rz - 0.3],
    [RACK.x1 - RACK.x0, 0.06, 0.06],
  );
  for (const x of [RACK.x0 + 0.05, RACK.x1 - 0.05])
    kit.box("matte", "#8a6a48", [x, 0.6, rz - 0.3], [0.08, 1.2, 0.08]);
  for (let i = 0; i < 6; i++)
    board(
      kit,
      BOARD_COLORS[(i + 2) % BOARD_COLORS.length] ?? "#ff5a9a",
      BOARD_COLORS[(i + 5) % BOARD_COLORS.length] ?? "#fff",
      [RACK.x0 + 0.3 + i * 0.55, 0.18, rz - 0.05],
      2.0 + (i % 3) * 0.3,
      0.5,
      0,
      0.08,
    );
  kit.mat(
    chalkboard("surf-report", 384, 512, "surf report", [
      "waves 2 to 3 ft",
      "glassy at dawn",
      "wind: light",
      "tide: rising",
      "go get one",
    ]),
    FACE,
    [RACK.x0 + 0.5, 0.55, RACK.z1 + 0.35],
    [0.6, 0.8, 1],
    [-0.2, 0, 0],
  );
  for (const dz of [-0.15, 0.15])
    kit.box(
      "matte",
      "#6a4a30",
      [RACK.x0 + 0.5, 0.45, RACK.z1 + 0.35 + dz],
      [0.62, 0.9, 0.03],
      [dz * -2, 0, 0],
    );

  // two striped beach chairs under a striped umbrella, a cooler and a towel
  const canvas = [
    striped("#ff5a9a", "#f4f0e0", 6),
    striped("#3fd0c8", "#f4f0e0", 6),
  ];
  CHAIRS.forEach(([x, z], i) => {
    const m = canvas[i % 2];
    if (!m) return;
    kit.mat(m, BOX, [x, 0.32, z + 0.15], [0.6, 0.04, 0.6]);
    kit.mat(m, BOX, [x, 0.62, z + 0.5], [0.6, 0.7, 0.04], [-0.4, 0, 0]);
    for (const dx of [-0.3, 0.3])
      kit.box("metal", "#c9ccd0", [x + dx, 0.17, z + 0.15], [0.03, 0.34, 0.03]);
    for (const dx of [-0.3, 0.3])
      kit.box(
        "metal",
        "#c9ccd0",
        [x + dx, 0.55, z + 0.45],
        [0.03, 0.8, 0.03],
        [-0.4, 0, 0],
      );
  });
  kit.piece("matte", STICK, "#f4f0e8", [-3.65, 1.2, 0.1], [0.05, 2.4, 0.05]);
  kit.mat(
    striped("#ff8a3d", "#f4f0e0", 12),
    new THREE.ConeGeometry(1.3, 0.5, 12, 1, true),
    [-3.65, 2.4, 0.1],
    [1, 1, 1],
  );
  kit.box("gloss", "#2f78d0", [-3.65, 0.22, 0.95], [0.5, 0.32, 0.32]);
  kit.box("gloss", "#f4f0e8", [-3.65, 0.4, 0.95], [0.52, 0.05, 0.34]);
  kit.mat(
    striped("#ffd84f", "#4fa0e8", 8),
    UP,
    [-4.9, 0.012, 0.4],
    [0.7, 1, 1.4],
    [0, 0.3, 0],
  );
  kit.piece("gloss", BLOB, "#f4f0e0", [-2.2, 0.18, 1.4], [0.36, 0.36, 0.36]);
  kit.piece("gloss", CUP, "#ff5a9a", [-2.2, 0.18, 1.4], [0.37, 0.05, 0.37]);
  for (const [x, z, c] of [
    [-5.5, 0.9, "#ff5a9a"],
    [-5.35, 0.85, "#ff5a9a"],
    [1.2, 2.2, "#4fa0e8"],
    [1.4, 2.25, "#4fa0e8"],
  ] as const)
    kit.box("gloss", c, [x, 0.025, z], [0.11, 0.025, 0.28], [0, 0.4, 0]);
  contactShadows(kit, [
    [rx, rz, 3.6, 1.2],
    ...CHAIRS.map(([x, z]): [number, number, number, number] => [
      x,
      z + 0.3,
      1,
      1.1,
    ]),
    [sx, sz, sw + 0.8, sd + 0.8],
  ]);
  return kit.build();
}
