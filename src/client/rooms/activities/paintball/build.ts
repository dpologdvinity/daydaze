// Splat City's field fit-out beyond the inflatable bunkers: a 5 m safety net
// on steel posts all round the field, sand underfoot with old splats on it
// and a grass apron beyond, corner stacks of tires and barrels, team flags at
// the back, the banner sign, a woodland edge of pines, and the staging area
// outside the east net: a canopy, a table of markers, a gear rack, a pair of
// air tanks on a compressor and the rules board (Paintball.tsx adds crates
// and benches there as models). The bunkers, rivals and beams are
// Paintball.tsx's. Built once in `useMemo`. Room meters; +x east, +z south
// (the back net, flags and banner are north, at z0).

import * as THREE from "three";
import { BUNKERS, PAINT_ARENA } from "../../../../game/minigames/paintball.ts";
import {
  CONE,
  CYL,
  FACE,
  HAND,
  Kit,
  PRINT,
  UP,
  seeded,
  sign,
} from "../../shops/food/real/kit.ts";
import { canvasTex } from "../../shared/materials.ts";
import { wireGeometry, wireMaterial } from "../../real/outdoor.ts";
import { drawSplat } from "./splat.ts";

const { x0, x1, z0, z1 } = PAINT_ARENA;
/** Height of the safety net and its posts, meters. */
const NET_H = 5;
/** The net posts: dull, matte galvanized steel. */
const POST = "#5d6168";
/** Marker barrel colors on the staging table. */
const PAINT = ["#e63946", "#2e7dff", "#ffd84f", "#ff4fb3", "#2fbf71"] as const;
/** Real paintball marks on sand: mostly pale orange, yellow and green. */
const MARKS = ["#f3b27a", "#efd966", "#8fcf78"] as const;
/** The odd pink and blue marks (one in five). */
const OTHER = ["#f29bb5", "#8fb8f0"] as const;

/** Splat materials by color and shape, shared across builds (never disposed). */
const splats = new Map<string, THREE.MeshStandardMaterial>();
/** One old splat in `color` (a white drawing tinted by the material color), transparent around it, in one of three shapes (0 to 2; the shape
 * seeds the random blob and sets its radius). Cached by color and shape. */
function splatMaterial(color: string, shape: number) {
  const key = `${color}${shape}`;
  const cached = splats.get(key);
  if (cached) return cached;
  const rnd = seeded(913 + shape * 71 + color.charCodeAt(2));
  const m = new THREE.MeshStandardMaterial({
    color,
    map: canvasTex(128, 128, (ctx) => {
      ctx.clearRect(0, 0, 128, 128);
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#ffffff";
      drawSplat(ctx, 64, 64, 16 + shape * 2, rnd);
    }),
    transparent: true,
    depthWrite: false,
    roughness: 0.6,
    metalness: 0,
  });
  splats.set(key, m);
  return m;
}

/** The field rules, on a board. */
function rules() {
  return sign("paint-rules", 256, 352, (ctx, w, h) => {
    ctx.fillStyle = "#f6f3ea";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#c8302e";
    ctx.fillRect(0, 0, w, 62);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = `bold 30px ${PRINT}`;
    ctx.fillText("FIELD RULES", w / 2, 44);
    ctx.fillStyle = "#26262c";
    ctx.font = `24px ${HAND}`;
    [
      "Masks on, always",
      "Barrel covers on off the field",
      "No blind shooting",
      "Call 'hit' and walk off",
      "Surrender inside 3 m",
    ].forEach((l, i) => ctx.fillText(l, w / 2, 106 + i * 44));
  });
}

/** The banner over the back net. */
function banner() {
  return sign("paint-banner", 512, 112, (ctx, w, h) => {
    ctx.fillStyle = "#14122a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#ff8a3d";
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = "#ff8a3d";
    ctx.textAlign = "center";
    ctx.font = `bold 54px ${PRINT}`;
    ctx.fillText("SPLAT CITY", w / 2, 72);
  });
}

/** A stack of `n` tires at (x, z), each 0.22 m high, every other one nudged 3 cm. */
function tires(kit: Kit, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) {
    kit.cyl(
      "matte",
      "#17171a",
      [x + (i % 2) * 0.03, 0.12 + i * 0.22, z],
      0.72,
      0.22,
    );
    kit.cyl(
      "matte",
      "#08080a",
      [x + (i % 2) * 0.03, 0.12 + i * 0.22, z],
      0.36,
      0.23,
    );
  }
}

/** A plastic barrel (0.9 m tall) with two molded rings, at (x, z). */
function barrel(kit: Kit, x: number, z: number, color: string) {
  kit.cyl("gloss", color, [x, 0.45, z], 0.58, 0.9);
  for (const y of [0.25, 0.65]) kit.cyl("gloss", color, [x, y, z], 0.62, 0.05);
}

/** A pine at (x, z): a trunk and three stacked cones, all scaled by `s`. */
function pine(kit: Kit, x: number, z: number, s: number) {
  kit.cyl("matte", "#4a3322", [x, 0.8 * s, z], 0.3 * s, 1.6 * s);
  for (let i = 0; i < 3; i++)
    kit.piece(
      "matte",
      CONE,
      "#2d5a34",
      [x, (2.1 + i * 1.5) * s, z],
      [(3.2 - i * 0.8) * s, 2.2 * s, (3.2 - i * 0.8) * s],
    );
}

/** Everything the field adds, as one merged group in room coordinates (meters). */
export function buildPaintball(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(7717);
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const net = wireMaterial("#26262c", 0.1);

  // the grass apron round the sand
  kit.piece("matte", UP, "#6c8748", [0, -0.012, 0], [200, 1, 200]);

  // old marks on the sand, small and clustered round the bunkers they were
  // shot at
  for (const c of BUNKERS) {
    const bx = (c.x0 + c.x1) / 2;
    const bz = (c.z0 + c.z1) / 2;
    const near = Math.max(c.x1 - c.x0, c.z1 - c.z0) / 2;
    for (let k = 0, n = 3 + Math.floor(rnd() * 2); k < n; k++) {
      const a = rnd() * Math.PI * 2;
      const d = near + 0.25 + rnd() * 1.3;
      const pool = rnd() < 0.8 ? MARKS : OTHER;
      const color = pool[Math.floor(rnd() * pool.length)] ?? MARKS[0];
      const s = 0.5 + rnd() * 0.4;
      kit.mat(
        splatMaterial(color, Math.floor(rnd() * 3)),
        UP,
        [
          Math.min(x1 - 0.6, Math.max(x0 + 0.6, bx + Math.cos(a) * d)),
          0.006,
          Math.min(z1 - 0.6, Math.max(z0 + 0.6, bz + Math.sin(a) * d)),
        ],
        [s, 1, s],
        [0, rnd() * 6, 0],
      );
    }
  }

  // the net: 5 m, dark, posts every 3 m with a cable along the top. Each side
  // is [center x, center z, length, yaw]; a yaw of PI/2 runs it along z.
  const sides: readonly (readonly [number, number, number, number])[] = [
    [cx, z0 - 0.1, x1 - x0 + 0.4, 0],
    [cx, z1 + 0.1, x1 - x0 + 0.4, 0],
    [x0 - 0.1, cz, z1 - z0 + 0.4, Math.PI / 2],
    [x1 + 0.1, cz, z1 - z0 + 0.4, Math.PI / 2],
  ];
  for (const [x, z, len, yaw] of sides) {
    kit.mat(
      net,
      wireGeometry(len, NET_H, 0.15),
      [x, NET_H / 2, z],
      [1, 1, 1],
      [0, yaw, 0],
    );
    kit.box(
      "matte",
      "#2a2d33",
      [x, NET_H, z],
      yaw ? [0.05, 0.05, len] : [len, 0.05, 0.05],
    );
  }
  for (let x = x0; x <= x1 + 0.01; x += 3)
    for (const z of [z0 - 0.1, z1 + 0.1])
      kit.piece(
        "matte",
        CYL,
        POST,
        [x, NET_H / 2 + 0.3, z],
        [0.1, NET_H + 0.6, 0.1],
      );
  for (let z = z0 + 3; z < z1; z += 3)
    for (const x of [x0 - 0.1, x1 + 0.1])
      kit.piece(
        "matte",
        CYL,
        POST,
        [x, NET_H / 2 + 0.3, z],
        [0.1, NET_H + 0.6, 0.1],
      );

  // corner stacks of tires and barrels at the near end, off the lanes
  for (const sx of [-1, 1]) {
    tires(kit, sx * 11.3, 7.0, 3);
    tires(kit, sx * 10.6, 7.4, 2);
    barrel(kit, sx * 11.5, 6.2, sx > 0 ? "#2e7dff" : "#e63946");
    barrel(kit, sx * 10.7, 6.6, "#ffd84f");
  }

  // team flags at the back corners and the banner on two posts
  for (const [fx, color] of [
    [x0 + 0.5, "#e63946"],
    [x1 - 0.5, "#2e7dff"],
  ] as const) {
    kit.piece("metal", CYL, "#d8dce0", [fx, 2.2, z0 + 0.4], [0.05, 4.4, 0.05]);
    kit.box(
      "matte",
      color,
      [fx + Math.sign(fx) * -0.5, 4.0, z0 + 0.4],
      [1.0, 0.6, 0.02],
    );
  }
  for (const bx of [-3.4, 3.4])
    kit.piece("metal", CYL, "#6a6f78", [bx, 2.6, z0 - 0.5], [0.1, 5.2, 0.1]);
  kit.mat(banner(), FACE, [0, 4.4, z0 - 0.45], [6.4, 1.4, 1]);

  // a woodland edge of pines round the field
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    pine(
      kit,
      side * (16 + rnd() * 6),
      -16 + Math.floor(i / 2) * 3.2 + rnd(),
      0.9 + rnd() * 0.5,
    );
  }
  for (let i = 0; i < 8; i++)
    pine(kit, -14 + i * 4 + rnd(), z0 - 5 - rnd() * 3, 0.9 + rnd() * 0.5);

  // the staging area outside the east net: a canopy, a table, a gear rack,
  // two air tanks on a compressor, and the rules board
  const sxs = x1 + 3;
  for (const dx of [-1.6, 1.6])
    for (const dz of [-1.6, 1.6])
      kit.box("matte", "#d8dce0", [sxs + dx, 1.2, -1 + dz], [0.06, 2.4, 0.06]);
  kit.box("matte", "#ff8a3d", [sxs, 2.45, -1], [3.6, 0.12, 3.6]);
  for (let i = 0; i < 6; i++)
    kit.box(
      "matte",
      i % 2 ? "#f6f3ea" : "#ff8a3d",
      [sxs - 1.5 + i * 0.6, 2.2, 0.82],
      [0.6, 0.3, 0.03],
    );
  kit.box("matte", "#7a5a3a", [sxs, 0.8, -1.9], [2.8, 0.06, 0.8]);
  for (const dx of [-1.3, 1.3])
    kit.box("metal", "#8a8e94", [sxs + dx, 0.4, -1.9], [0.06, 0.8, 0.7]);
  for (let i = 0; i < 6; i++) {
    kit.box(
      "matte",
      "#17171a",
      [sxs - 1 + i * 0.4, 0.9, -1.9 + ((i % 2) - 0.5) * 0.3],
      [0.28, 0.1, 0.1],
    );
    kit.cyl(
      "matte",
      PAINT[i % PAINT.length] ?? "#e63946",
      [sxs - 1 + i * 0.4 + 0.18, 0.97, -1.9 + ((i % 2) - 0.5) * 0.3],
      0.1,
      0.08,
    );
  }
  kit.box("metal", "#8a8e94", [sxs, 1.6, 0.3], [2.6, 0.05, 0.05]);
  for (const dx of [-1.3, 1.3])
    kit.box("metal", "#8a8e94", [sxs + dx, 0.8, 0.3], [0.05, 1.6, 0.05]);
  for (let i = 0; i < 6; i++)
    kit.box(
      "matte",
      "#17171a",
      [sxs - 1.0 + i * 0.4, 1.3, 0.3],
      [0.1, 0.5, 0.1],
      [0, 0, 0.08],
    );
  kit.box("matte", "#c8302e", [sxs + 3.4, 0.35, -2.2], [1.0, 0.7, 0.6]);
  for (const dz of [-0.2, 0.2]) {
    kit.cyl("matte", "#2a2d33", [sxs + 3.4, 1.0, -2.2 + dz], 0.26, 0.8);
    kit.cyl("matte", "#ffd84f", [sxs + 3.4, 1.45, -2.2 + dz], 0.18, 0.1);
  }
  for (const x of [sxs + 3.5, sxs + 4.3])
    kit.box("matte", "#4a3a2a", [x, 0.7, 2.6], [0.07, 1.4, 0.07]);
  kit.mat(
    rules(),
    FACE,
    [sxs + 3.9, 1.5, 2.64],
    [0.8, 1.1, 1],
    [0, -Math.PI / 4, 0],
  );
  return kit.build();
}
