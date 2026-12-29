// The Blowout Bar's static fit-out as one merged group: a Flatiron blow-dry
// bar in pale yellow and white, gray tile under 4000 K recessed panels, a long
// white counter along the back wall with an LED-framed mirror over each
// styling chair, a dryer on a hook, round brushes in cups, towel stacks and
// product at every station, a product wall, a price menu, a reception desk.
// Built once in `useMemo` by ../Salon.tsx; the chairs are a downloaded model
// and the stylist and the two seated clients are dolls. Layout (bounds,
// chairs, desk, fixtures) comes from src/game/venues/dining/salon.ts. Axes:
// +x east, +z south (the door), -z north (the mirror wall).

import * as THREE from "three";
import { SALON, SALON_FIXTURES } from "../../../../game/venues/dining/salon.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  FACE,
  HAND,
  Kit,
  UP,
  contactShadows,
  seeded,
  troffer,
  wearMaterial,
} from "../food/real/kit.ts";
import { poster } from "../../shared/details.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import { TUBE, atlas, fit, paperSign, STICK } from "../../real/shop.ts";

const { bounds, desk } = SALON;
const W = bounds.x1 - bounds.x0;
const D = bounds.z1 - bounds.z0;
const { x0, x1, z0 } = bounds;
/** Floor to ceiling, in meters. */
export const H = 3.0;
/** The salon's hot pink: brush barrels, trim, the sign text. */
const PINK = "#ff4fb3";
/** The 4000 K white of the LED frames round each mirror. */
const LED = hdr("#fff6e6", 2);
/** A chunky 8-sided unit cylinder (scaled per use) for cups, bottles, brushes and wheels. */
const CUP = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
/** The mirror: a cool silvered glass with a soft diagonal sheen, bright enough
 * to read at any angle (the room's lights are not in it). */
export const MIRROR = new THREE.MeshStandardMaterial({
  map: canvasTex(64, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 64, 128);
    g.addColorStop(0, "#dfe8f2");
    g.addColorStop(0.45, "#f4f8fc");
    g.addColorStop(0.55, "#c4d0de");
    g.addColorStop(1, "#aebccb");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
  }),
  emissive: "#7a8ea4",
  emissiveIntensity: 0.25,
  metalness: 0.35,
  roughness: 0.12,
});

/**
 * White paint for the ceiling plane the room adds at height `H`; paired with
 * a downward-facing plane, so it is culled when seen from above.
 */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#ece8e0", roughness: 0.95 });
}

/**
 * A hair dryer on a wall hook at (x, y, z) on the mirror's edge: a barrel, a
 * nozzle, a handle and a cord hanging 0.35 m below; `color` tints the body.
 */
function dryer(kit: Kit, x: number, y: number, z: number, color: string) {
  kit.box("metal", "#c9ccd0", [x, y + 0.14, z - 0.01], [0.03, 0.06, 0.03]);
  kit.piece(
    "gloss",
    CUP,
    color,
    [x, y, z + 0.06],
    [0.1, 0.2, 0.1],
    [Math.PI / 2, 0, 0],
  );
  kit.piece(
    "matte",
    CUP,
    "#2a2a2e",
    [x, y, z + 0.2],
    [0.11, 0.05, 0.11],
    [Math.PI / 2, 0, 0],
  );
  kit.box(
    "gloss",
    color,
    [x, y - 0.1, z + 0.03],
    [0.04, 0.12, 0.05],
    [0.2, 0, 0],
  );
  kit.piece(
    "matte",
    STICK,
    "#2a2a2e",
    [x, y - 0.35, z + 0.01],
    [0.012, 0.4, 0.012],
  );
}

/** A cup of round brushes, bristles up, in assorted barrel colors. */
function brushes(kit: Kit, rnd: () => number, x: number, y: number, z: number) {
  kit.piece("gloss", CUP, "#f4f0ea", [x, y + 0.08, z], [0.12, 0.16, 0.12]);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    const bx = x + Math.cos(a) * 0.025;
    const bz = z + Math.sin(a) * 0.025;
    kit.piece(
      "matte",
      STICK,
      "#d9a46a",
      [bx, y + 0.18, bz],
      [0.014, 0.18, 0.014],
    );
    kit.piece(
      "matte",
      CUP,
      ["#ff4fb3", "#2a2a2e", "#f1c453", "#7fd8ff", "#f4f0ea"][i] ?? PINK,
      [bx, y + 0.31, bz],
      [0.045 + rnd() * 0.01, 0.08, 0.045],
    );
  }
}

/**
 * Everything in the shop as one merged group (no ceiling; see
 * `ceilingMaterial`). The caller owns it and disposes it (`disposeGroup`).
 * Deterministic: seeded random, so every visit looks the same.
 */
export function buildSalon(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(3131);
  const wall = surface("painted_plaster_wall", {
    scale: 0.5,
    color: "#f8efc0",
    roughness: 0.9,
  });
  const tile = surface("subway_tiles", {
    scale: 1.2,
    color: "#f4f2ee",
    roughness: 0.3,
  });
  const quartz = surface("marble_01", {
    scale: 0.8,
    color: "#f6f4f0",
    roughness: 0.3,
  });

  // shell: pale yellow plaster, white subway tile to 1.2 m on the side walls
  kit.mat(wall, BOX, [0, H / 2, z0 - 0.15], [W + 0.4, H, 0.3]);
  for (const x of [x0 - 0.15, x1 + 0.15])
    kit.mat(wall, BOX, [x, H / 2, 0], [0.3, H, D]);
  for (const x of [x0 + 0.02, x1 - 0.02]) {
    kit.mat(tile, BOX, [x, 0.6, 0], [0.04, 1.2, D]);
    kit.box("matte", "#ffffff", [x, 1.22, 0], [0.06, 0.04, D]);
  }
  kit.box("matte", "#e8e2d2", [0, 0.06, z0 + 0.03], [W, 0.12, 0.06]);
  kit.mat(wearMaterial(), UP, [0, 0.004, 0], [W - 0.2, 1, D - 0.2]);

  // the styling counter along the back wall, one station per chair, 1.2 m
  // apart under one run of mirrors
  const first = SALON.chairs[0]?.[0] ?? 0;
  const last = SALON.chairs[SALON.chairs.length - 1]?.[0] ?? 0;
  const span = last - first + 1.2;
  kit.mat(quartz, BOX, [0, 0.9, z0 + 0.4], [W, 0.06, 0.8]);
  kit.box("matte", "#e9e4d8", [0, 0.45, z0 + 0.38], [W - 0.04, 0.9, 0.76]);
  kit.box("matte", "#cfc8b8", [0, 0.05, z0 + 0.8], [W, 0.1, 0.02]);
  // the mirror's dark backing, and an LED post at every station boundary
  kit.box(
    "matte",
    "#2a2a2e",
    [(first + last) / 2, 1.85, z0 + 0.025],
    [span + 0.05, 1.45, 0.02],
  );
  kit.box("glow", LED, [first - 0.6, 1.85, z0 + 0.05], [0.05, 1.42, 0.03]);
  SALON.chairs.forEach(([cx, cz], i) => {
    // a mirror 1.1 by 1.3, edge to edge with its neighbors, LED above and below
    kit.mat(MIRROR, FACE, [cx, 1.85, z0 + 0.04], [1.12, 1.3, 1]);
    kit.box("glow", LED, [cx + 0.6, 1.85, z0 + 0.05], [0.05, 1.42, 0.03]);
    kit.box("glow", LED, [cx, 2.54, z0 + 0.05], [1.2, 0.05, 0.03]);
    kit.box("glow", LED, [cx, 1.16, z0 + 0.05], [1.2, 0.05, 0.03]);
    // a dryer holstered on the mirror's edge, a cup of brushes, three bottles
    // and a towel stack at every station, and an anti-fatigue mat underfoot
    dryer(
      kit,
      cx + 0.4,
      1.62,
      z0 + 0.02,
      [PINK, "#2a2a2e", "#f4f0ea"][i % 3] ?? PINK,
    );
    brushes(kit, rnd, cx - 0.38, 0.93, z0 + 0.35);
    for (let k = 0; k < 4; k++)
      kit.box(
        "matte",
        "#fbfaf6",
        [cx + 0.38, 0.96 + k * 0.045, z0 + 0.45],
        [0.28, 0.04, 0.2],
        [0, (rnd() - 0.5) * 0.15, 0],
      );
    for (let k = 0; k < 3; k++) {
      kit.piece(
        "gloss",
        CUP,
        ["#f4a8c8", "#fff1d8", "#9ad8ff"][(k + i) % 3] ?? PINK,
        [cx - 0.1 + k * 0.1, 1.02, z0 + 0.55],
        [0.05, 0.22, 0.05],
      );
      kit.piece(
        "metal",
        CUP,
        "#e8e8ea",
        [cx - 0.1 + k * 0.1, 1.15, z0 + 0.55],
        [0.03, 0.04, 0.03],
      );
    }
    kit.box(
      "metal",
      "#2a2a2e",
      [cx - 0.05, 0.96, z0 + 0.3],
      [0.2, 0.02, 0.05],
      [0, 0.3, 0],
    );
    kit.box("matte", "#2c2c30", [cx, 0.012, cz + 0.1], [1.0, 0.024, 0.85]);
    // a few hair clippings on the tile under the chair
    for (let k = 0; k < 5; k++) {
      const sz = 0.03 + rnd() * 0.05;
      kit.piece(
        "matte",
        UP,
        ["#3a2418", "#d8b86a", "#1b1014", "#ff4fb3"][k % 4] ?? "#3a2418",
        [cx + (rnd() - 0.5) * 0.9, 0.027, cz + (rnd() - 0.4) * 0.8],
        [sz * 1.8, 1, sz * 0.4],
        [0, rnd() * 3, 0],
      );
    }
  });
  contactShadows(
    kit,
    SALON.chairs.map(([x, z]): [number, number, number, number] => [
      x,
      z,
      1.0,
      1.0,
    ]),
  );

  // the shampoo bowl pair on the west wall: a basin, a swan-neck tap and a
  // reclined chair each, heads toward the wall
  for (const z of [-1.1, -0.1]) {
    kit.box("gloss", "#f6f4f0", [-5.72, 0.8, z], [0.5, 0.18, 0.56]);
    kit.box("matte", "#2a2a2e", [-5.72, 0.74, z], [0.36, 0.06, 0.4]);
    kit.piece("metal", CUP, "#c9ccd0", [-5.9, 1.0, z], [0.03, 0.3, 0.03]);
    kit.box("metal", "#c9ccd0", [-5.84, 1.15, z], [0.14, 0.03, 0.03]);
    kit.box("matte", "#e9e4d8", [-5.72, 0.35, z], [0.4, 0.7, 0.4]);
    kit.piece("matte", CUP, "#2a2a2e", [-5.2, 0.25, z], [0.14, 0.5, 0.14]);
    kit.box("matte", "#3a3a40", [-5.2, 0.52, z], [0.6, 0.12, 0.56]);
    kit.box(
      "matte",
      "#3a3a40",
      [-5.45, 0.66, z],
      [0.4, 0.1, 0.5],
      [0, 0, -0.35],
    );
    kit.box(
      "matte",
      "#3a3a40",
      [-4.95, 0.4, z],
      [0.16, 0.05, 0.4],
      [0, 0, 0.5],
    );
  }
  kit.box("matte", "#2c2c30", [-5.35, 0.012, -0.6], [1.3, 0.024, 1.7]);

  // a waiting corner: a coffee table of magazines (the sofa is a model)
  {
    const tx = (SALON_FIXTURES.table.x0 + SALON_FIXTURES.table.x1) / 2;
    const tz = (SALON_FIXTURES.table.z0 + SALON_FIXTURES.table.z1) / 2;
    kit.box("matte", "#a9753f", [tx, 0.4, tz], [0.56, 0.04, 0.56]);
    for (const [lx, lz] of [
      [-0.24, -0.24],
      [0.24, -0.24],
      [-0.24, 0.24],
      [0.24, 0.24],
    ] as const)
      kit.box("metal", "#2a2a2e", [tx + lx, 0.19, tz + lz], [0.03, 0.38, 0.03]);
    for (let i = 0; i < 6; i++)
      kit.box(
        "matte",
        ["#ff8ac8", "#f1c453", "#7fd8ff", "#f4f0ea", "#c8a8e8", "#ff4fb3"][i] ??
          PINK,
        [
          tx - 0.12 + (i % 3) * 0.12,
          0.425 + Math.floor(i / 3) * 0.012,
          tz - 0.08 + Math.floor(i / 3) * 0.16,
        ],
        [0.2, 0.012, 0.27],
        [0, (rnd() - 0.5) * 0.7, 0],
      );
  }

  // the drinks cart: a steel two-tier cart on wheels with cups and a tea urn
  // (glasses are plain cylinders; no bottles or brands)
  {
    const cx = (SALON_FIXTURES.cart.x0 + SALON_FIXTURES.cart.x1) / 2;
    const cz = (SALON_FIXTURES.cart.z0 + SALON_FIXTURES.cart.z1) / 2;
    for (const y of [0.3, 0.85])
      kit.box("metal", "#c9ccd0", [cx, y, cz], [0.84, 0.03, 0.44]);
    for (const [lx, lz] of [
      [-0.4, -0.2],
      [0.4, -0.2],
      [-0.4, 0.2],
      [0.4, 0.2],
    ] as const) {
      kit.box(
        "metal",
        "#c9ccd0",
        [cx + lx, 0.5, cz + lz],
        [0.025, 0.85, 0.025],
      );
      kit.piece(
        "matte",
        CUP,
        "#2a2a2e",
        [cx + lx, 0.05, cz + lz],
        [0.08, 0.04, 0.08],
        [0, 0, Math.PI / 2],
      );
    }
    kit.piece("metal", CUP, "#d8dce0", [cx - 0.25, 1.0, cz], [0.2, 0.26, 0.2]);
    for (let i = 0; i < 5; i++) {
      kit.piece(
        "gloss",
        CUP,
        ["#fff1d8", "#9ad8ff", "#f4a8c8"][i % 3] ?? PINK,
        [cx + 0.02 + i * 0.07, 0.95, cz - 0.1],
        [0.05, 0.2, 0.05],
      );
      kit.piece(
        "gloss",
        CUP,
        "#f4f8fc",
        [cx + 0.05 + i * 0.07, 0.9, cz + 0.12],
        [0.05, 0.1, 0.05],
      );
    }
    for (let i = 0; i < 6; i++)
      kit.piece(
        "gloss",
        CUP,
        ["#f4f8fc", "#ffd8ec"][i % 2] ?? PINK,
        [cx - 0.3 + i * 0.12, 0.38, cz],
        [0.07, 0.14, 0.07],
      );
  }

  // the product wall on the east side: white shelves of bottles
  for (const y of [1.3, 1.7, 2.1, 2.5]) {
    kit.box("matte", "#f6f4f0", [x1 - 0.14, y, 0], [0.26, 0.03, 3.5]);
    for (let k = 0; k < 14; k++) {
      const z = -1.55 + k * 0.24;
      const col =
        ["#f4a8c8", "#fff1d8", "#9ad8ff", "#f1c453", "#c8a8e8", "#f4f0ea"][
          (k + Math.round(y * 10)) % 6
        ] ?? PINK;
      const tall = k % 3 === 0;
      kit.piece(
        "gloss",
        CUP,
        col,
        [x1 - 0.14, y + (tall ? 0.13 : 0.1), z],
        [0.09, tall ? 0.24 : 0.18, 0.09],
      );
      kit.piece(
        "metal",
        CUP,
        "#e8e8ea",
        [x1 - 0.14, y + (tall ? 0.27 : 0.2), z],
        [0.05, 0.05, 0.05],
      );
    }
  }
  // a retail cabinet under it: open shelves of boxed product, bottles on top
  {
    const r = SALON_FIXTURES.retail;
    const rz = (r.z0 + r.z1) / 2;
    const rl = r.z1 - r.z0;
    kit.box(
      "matte",
      "#f6f4f0",
      [(r.x0 + r.x1) / 2, 0.45, rz],
      [r.x1 - r.x0, 0.9, rl],
    );
    for (let k = 0; k < 14; k++) {
      const z = r.z0 + 0.15 + k * ((rl - 0.3) / 13);
      const col =
        ["#f4a8c8", "#fff1d8", "#9ad8ff", "#f1c453", "#c8a8e8"][k % 5] ?? PINK;
      kit.box(
        "matte",
        col,
        [(r.x0 + r.x1) / 2 - 0.04, 0.95, z],
        [0.12, 0.1, 0.12],
      );
      kit.piece(
        "gloss",
        CUP,
        col,
        [(r.x0 + r.x1) / 2 + 0.06, 1.0, z],
        [0.07, 0.2, 0.07],
      );
    }
  }
  kit.mat(
    paperSign("salon-retail", 256, 96, "#ffffff", PINK, ["take it home"], {
      font: HAND,
    }),
    FACE,
    [x1 - 0.03, 2.85, 0],
    [1.4, 0.4, 1],
    [0, -Math.PI / 2, 0],
  );

  // the price menu on the west wall, set in script
  kit.mat(
    atlas("salon-menu", 1, 1, 320, 480, (ctx, _i, x, y, w, h) => {
      ctx.fillStyle = "#fbfaf6";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = PINK;
      ctx.lineWidth = 6;
      ctx.strokeRect(x + 10, y + 10, w - 20, h - 20);
      ctx.fillStyle = PINK;
      ctx.textAlign = "center";
      ctx.font = `bold 46px ${HAND}`;
      ctx.fillText("blowouts", x + w / 2, y + 80);
      ctx.fillStyle = "#2a2a2e";
      const lines = [
        "straight & sleek",
        "big waves",
        "loose curls",
        "braids & updos",
        "color & gloss",
        "scalp massage",
        "ask Dani for the works",
      ];
      lines.forEach((l, i) => {
        fit(ctx, l, HAND, 32, w - 60);
        ctx.fillText(l, x + w / 2, y + 150 + i * 44);
      });
    }),
    FACE,
    [x0 + 0.03, 1.9, 1.2],
    [1.0, 1.5, 1],
    [0, Math.PI / 2, 0],
  );
  poster(
    kit.batch,
    { x: x0 + 0.03, y: 2.2, z: -2.6, ry: Math.PI / 2 },
    6,
    0.7,
    0.9,
  );
  poster(
    kit.batch,
    { x: x0 + 0.03, y: 2.2, z: 3.6, ry: Math.PI / 2 },
    3,
    0.7,
    0.9,
  );

  // reception: a white desk with a laptop, a card reader, flowers and a bell
  const dw = desk.x1 - desk.x0;
  const dd = desk.z1 - desk.z0;
  const dx = (desk.x0 + desk.x1) / 2;
  const dz = (desk.z0 + desk.z1) / 2;
  kit.box("matte", "#efeae0", [dx, 0.55, dz], [dw, 1.1, dd]);
  kit.mat(quartz, BOX, [dx, 1.12, dz], [dw + 0.1, 0.05, dd + 0.1]);
  kit.box("matte", PINK, [dx, 0.04, desk.z1 + 0.005], [dw, 0.08, 0.01]);
  kit.box("metal", "#c9ccd0", [dx - 0.5, 1.16, dz], [0.34, 0.015, 0.24]);
  kit.box(
    "metal",
    "#c9ccd0",
    [dx - 0.5, 1.27, dz - 0.12],
    [0.34, 0.22, 0.012],
    [-0.25, 0, 0],
  );
  kit.box(
    "gloss",
    "#1a1a1e",
    [dx + 0.3, 1.16, dz + 0.05],
    [0.1, 0.06, 0.14],
    [0.3, 0, 0],
  );
  kit.piece("gloss", CUP, "#fff1d8", [dx + 0.8, 1.26, dz], [0.12, 0.22, 0.12]);
  for (let i = 0; i < 6; i++)
    kit.piece(
      "matte",
      CUP,
      ["#ff8ac8", "#f4f0ea", "#c8a8e8"][i % 3] ?? PINK,
      [
        dx + 0.8 + (rnd() - 0.5) * 0.1,
        1.42 + (i % 2) * 0.04,
        dz + (rnd() - 0.5) * 0.1,
      ],
      [0.07, 0.07, 0.07],
    );
  kit.piece(
    "metal",
    CUP,
    "#c9a24a",
    [dx + 0.1, 1.16, dz + 0.2],
    [0.09, 0.03, 0.09],
  );
  kit.mat(
    paperSign(
      "salon-hours",
      256,
      160,
      "#fbfaf6",
      "#2a2a2e",
      ["walk-ins welcome", "tue to sun", "10 till 8"],
      { font: HAND, border: true },
    ),
    FACE,
    [dx, 1.5, desk.z0 - 0.02],
    [0.5, 0.31, 1],
  );

  // practical light: 4000 K recessed panels, shadowless over the stations
  for (const x of [-4.5, -1.5, 1.5, 4.5])
    for (const z of [-2.6, 0.4, 3.2]) troffer(kit, [x, H, z], [0.6, 0.6], TUBE);
  return kit.build();
}
