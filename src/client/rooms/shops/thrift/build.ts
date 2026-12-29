// Thrift Temple's static fit-out as one merged group plus every garment and
// shoe in it. A Buffalo-Exchange-style secondhand store: cream walls with a
// painted band in the sale-tag colors, beige scuffed linoleum, a stained drop
// ceiling of fluorescent troffers, straight and round racks hung in hue order
// with size dividers, a shoe wall, hats and bags on pegs, housewares shelves,
// a furniture row, a counter with a glass case and a "no returns" sign,
// velvet-curtained fitting rooms, and the find of the day on its pedestal
// under a small stained-glass rose window (the store's nod to its name).
// Built once in `useMemo` by ../ThriftTemple.tsx, which draws the garments,
// hangers, shoes and books as instanced meshes from the returned spine lists.
// Layout (rails, counter, fitting rooms, pedestal) comes from
// src/game/venues/dining/thriftTemple.ts. Axes: +x east (the furniture row),
// +z south (the door), -z north (the back wall and pedestal).

import * as THREE from "three";
import { OUTFIT_COLORS } from "../../../../game/avatar/look.ts";
import {
  BOUNDS,
  COUNTER,
  FITTING,
  PEDESTAL,
  RAILS,
  RAIL_LENGTH,
  ROUND_RACKS,
  WALL_SHELF,
} from "../../../../game/venues/dining/thriftTemple.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  UP,
  contactShadows,
  seeded,
  troffer,
  wearMaterial,
} from "../food/real/kit.ts";
import { canvasTex, GOLD, hdr } from "../../shared/materials.ts";
import {
  GARMENT_COLORS,
  STICK,
  TUBE,
  atlas,
  fillRow,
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
export const H = 2.9;
/** Chrome for rails, posts and hooks. */
const CHROME = "#c9ccd0";
/** The sale-tag colors the wall band is painted in. */
const TAGS = ["#d8402f", "#f2c230", "#3a9d5d", "#2f6db0"];
/** Palette for the shoe wall's instanced pairs (indexed by each spine's `color`). */
const SHOE_COLORS: readonly string[] = [
  "#f1ede2",
  "#1d1d20",
  "#7a4a2a",
  "#b8352f",
  "#3a4a8a",
  "#d8d2c0",
  "#8a8a8a",
  "#e0b84a",
  "#4a7f5a",
  "#c98a6a",
];
/** A chunky 8-sided cylinder for cups, pots and pegs. */
const CUP = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);

/**
 * A stained, speckled drop ceiling, one 0.6 m tile per texture repeat (so
 * every tile carries the same water stain). The caller owns the material and
 * its map (dispose both).
 */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  const rnd = seeded(31);
  const map = canvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = "#d3cfc0";
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 800; i++) {
        ctx.fillStyle = `rgba(70,64,52,${0.04 + rnd() * 0.1})`;
        ctx.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 2, 1);
      }
      // a brown water stain (repeated on every tile)
      ctx.fillStyle = "rgba(140,100,50,0.1)";
      ctx.beginPath();
      ctx.ellipse(44, 52, 26, 16, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e6e3d8";
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, 128, 128);
    },
    [W / 0.6, D / 0.6],
  );
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
}

/** The stained-glass rose behind the pedestal: three rings of colored petals round a gold center, unlit (it reads as backlit glass). */
function roseMaterial(): THREE.MeshBasicMaterial {
  const map = canvasTex(256, 256, (ctx) => {
    const glass = ["#d8402f", "#2f9aa8", "#e0b84a", "#7a4a9a", "#5f9a4a"];
    ctx.fillStyle = "#1a1418";
    ctx.fillRect(0, 0, 256, 256);
    for (let ring = 3; ring > 0; ring--) {
      const n = ring * 6;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = glass[(i + ring) % glass.length] ?? "#d8402f";
        ctx.beginPath();
        ctx.moveTo(128, 128);
        ctx.arc(
          128,
          128,
          ring * 40,
          (i / n) * Math.PI * 2 + 0.03,
          ((i + 1) / n) * Math.PI * 2 - 0.03,
        );
        ctx.fill();
      }
    }
    ctx.fillStyle = "#e8c860";
    ctx.beginPath();
    ctx.arc(128, 128, 18, 0, Math.PI * 2);
    ctx.fill();
  });
  return new THREE.MeshBasicMaterial({
    map,
    color: hdr("#ffffff", 1.2),
    toneMapped: false,
  });
}

/**
 * Garment spines for the straight rail centered at (cx, z), hue-sorted along
 * its length with a little noise so neighbors mix. `rack` offsets the starting
 * hue per rail. The garments hang from the rail at 1.55 m.
 */
function railGarments(
  cx: number,
  z: number,
  rack: number,
  rnd: () => number,
): Spine[] {
  const row = fillRow(
    {
      a: [cx - RAIL_LENGTH / 2 + 0.08, z],
      b: [cx + RAIL_LENGTH / 2 - 0.08, z],
      y: 0,
      yaw: 0,
      maxH: 1.15,
      d: 0.42,
    },
    rnd,
    GARMENT_COLORS.length,
    { minH: 0.5, wMin: 0.03, wMax: 0.06 },
  );
  const n = row.length;
  return row.map((s, i) => ({
    ...s,
    y: 1.55 - s.h,
    // hue order down the rail, a little noise so neighbors mix
    color:
      (rack * 4 + Math.floor((i / n) * GARMENT_COLORS.length + rnd() * 1.2)) %
      GARMENT_COLORS.length,
  }));
}

/** A ring of 30 garments hung on a round rack at (cx, cz), each facing outward; `rack` offsets the starting hue. */
function roundGarments(
  cx: number,
  cz: number,
  rack: number,
  rnd: () => number,
): Spine[] {
  const out: Spine[] = [];
  const n = 30;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const h = 0.55 + rnd() * 0.55;
    const r = 0.3;
    out.push({
      x: cx + Math.cos(a) * r,
      y: 1.5 - h,
      z: cz + Math.sin(a) * r,
      yaw: Math.PI / 2 - a,
      w: 0.05,
      h,
      d: 0.42,
      lean: 0,
      color:
        (rack * 5 + Math.floor((i / n) * GARMENT_COLORS.length)) %
        GARMENT_COLORS.length,
    });
  }
  return out;
}

/** Chrome posts, a rail and a size divider or two for one straight rack. */
function straightRack(kit: Kit, cx: number, z: number, rnd: () => number) {
  kit.cyl("metal", CHROME, [cx, 1.57, z], 0.025, RAIL_LENGTH, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (const dx of [-RAIL_LENGTH / 2 + 0.03, RAIL_LENGTH / 2 - 0.03]) {
    kit.piece("metal", STICK, CHROME, [cx + dx, 0.8, z], [0.03, 1.6, 0.03]);
    kit.box("metal", CHROME, [cx + dx, 0.015, z], [0.05, 0.03, 0.62]);
  }
  // round plastic size dividers standing proud of the garments
  const sizes = ["XS", "S", "M", "L", "XL"];
  sizes.forEach((_, i) => {
    kit.piece(
      "matte",
      CUP,
      i % 2 ? "#f1ede2" : (TAGS[i % TAGS.length] ?? "#d8402f"),
      [cx - RAIL_LENGTH / 2 + 0.3 + i * 0.45 + rnd() * 0.05, 1.5, z],
      [0.13, 0.012, 0.13],
      [Math.PI / 2, 0, Math.PI / 2],
    );
  });
}

/**
 * Everything in the shop as one merged group (no ceiling; see
 * `ceilingMaterial`) plus the spine lists the room draws as instanced meshes:
 * shirts (`garments`, each with a matching entry in `hangers`), folded
 * `pants`, `shoes` and paperback `books`. The caller owns and disposes it all.
 */
export function buildThrift(): {
  group: THREE.Group;
  garments: Spine[];
  pants: Spine[];
  hangers: Spine[];
  shoes: Spine[];
  books: Spine[];
} {
  const kit = new Kit();
  const rnd = seeded(1717);
  const wall = surface("painted_plaster_wall", {
    scale: 0.5,
    color: "#e9dfc8",
    roughness: 0.92,
  });
  const wood = surface("wood_veneer", {
    scale: 1.2,
    color: "#8a6446",
    roughness: 0.6,
  });
  const back = surface("wood_veneer", {
    scale: 1.2,
    color: "#4a3626",
    roughness: 0.8,
  });
  const velvet = surface("velour_velvet", {
    scale: 1,
    color: "#8a1a3a",
    roughness: 0.9,
  });
  const garments: Spine[] = [];
  const shoes: Spine[] = [];
  const books: Spine[] = [];

  // shell: cream plaster, a painted band in the four sale colors, a vinyl base
  kit.mat(wall, BOX, [0, H / 2, z0 - 0.15], [W + 0.4, H, 0.3]);
  for (const x of [x0 - 0.15, x1 + 0.15])
    kit.mat(wall, BOX, [x, H / 2, (z0 + z1) / 2], [0.3, H, D]);
  for (let i = 0; i < 16; i++)
    kit.box(
      "matte",
      TAGS[i % 4] ?? "#d8402f",
      [x0 + 0.5 + i, 2.35, z0 + 0.02],
      [1, 0.16, 0.03],
    );
  for (let i = 0; i < 15; i++) {
    kit.box(
      "matte",
      TAGS[i % 4] ?? "#d8402f",
      [x0 + 0.02, 2.35, z0 + 0.5 + i],
      [0.03, 0.16, 1],
    );
    kit.box(
      "matte",
      TAGS[(i + 2) % 4] ?? "#d8402f",
      [x1 - 0.02, 2.35, z0 + 0.5 + i],
      [0.03, 0.16, 1],
    );
  }
  kit.box("matte", "#4a4640", [0, 0.06, z0 + 0.04], [W, 0.12, 0.04]);
  for (const x of [x0 + 0.04, x1 - 0.04])
    kit.box("matte", "#4a4640", [x, 0.06, 0], [0.04, 0.12, D]);

  kit.mat(wearMaterial(), UP, [0, 0.004, 0], [W - 0.2, 1, D - 0.2]);
  contactShadows(kit, [
    ...ROUND_RACKS.map((r): [number, number, number, number] => [
      r.x,
      r.z,
      1.6,
      1.6,
    ]),
    ...RAILS.map((r): [number, number, number, number] => [
      r.x,
      r.z,
      RAIL_LENGTH + 0.4,
      1,
    ]),
    [PEDESTAL[0], PEDESTAL[1], 1.8, 1.8],
  ]);

  // straight racks and round racks, hung in hue order
  RAILS.forEach(({ x, z }, i) => {
    straightRack(kit, x, z, rnd);
    garments.push(...railGarments(x, z, i, rnd));
  });
  ROUND_RACKS.forEach(({ x, z }, i) => {
    kit.piece("metal", STICK, CHROME, [x, 0.8, z], [0.04, 1.6, 0.04]);
    kit.box("metal", CHROME, [x, 0.015, z], [1.0, 0.03, 0.05]);
    kit.box("metal", CHROME, [x, 0.015, z], [0.05, 0.03, 1.0]);
    kit.piece(
      "metal",
      new THREE.TorusGeometry(0.5, 0.012, 5, 28),
      CHROME,
      [x, 1.56, z],
      [1, 1, 1],
      [Math.PI / 2, 0, 0],
    );
    kit.piece(
      "matte",
      CUP,
      TAGS[i % 4] ?? "#d8402f",
      [x, 1.66, z],
      [0.18, 0.012, 0.18],
    );
    garments.push(...roundGarments(x, z, i, rnd));
  });

  // west wall: shoes, hats and bags, housewares and paperbacks
  const shoeBoards = [0.25, 0.55, 0.85, 1.15, 1.45];
  const shoeUnit: Unit = {
    cx: x0,
    cz: -2.7,
    yaw: Math.PI / 2,
    len: 3.4,
    depth: WALL_SHELF - 0.05,
    height: 1.7,
    boards: shoeBoards,
  };
  shelfUnit(kit, wood, back, shoeUnit);
  shoes.push(
    ...unitBooks(shoeUnit, rnd, SHOE_COLORS.length, {
      minH: 0.09,
      wMin: 0.2,
      wMax: 0.3,
    }),
  );
  kit.mat(
    paperSign(
      "thrift-shoes",
      256,
      96,
      "#f2c230",
      "#201a10",
      ["shoes · $6 to $12"],
      { font: PRINT },
    ),
    FACE,
    [x0 + WALL_SHELF + 0.01, 1.95, -2.7],
    [0.9, 0.34, 1],
    [0, Math.PI / 2, 0],
  );
  // hats on pegs and bags on hooks (z -0.8 to 2.5)
  kit.mat(wood, BOX, [x0 + 0.1, 1.5, 0.85], [0.2, 1.8, 3.4]);
  for (let i = 0; i < 9; i++) {
    const z = -0.6 + i * 0.36;
    const hatY = 1.95 - (i % 2) * 0.35;
    kit.box("metal", CHROME, [x0 + 0.22, hatY, z], [0.1, 0.02, 0.02]);
    kit.piece(
      "matte",
      CUP,
      ["#7a6a4a", "#2a2a2e", "#b8352f", "#e4d4a8", "#3a4a8a"][i % 5] ??
        "#7a6a4a",
      [x0 + 0.3, hatY + 0.03, z],
      [0.2, 0.1, 0.2],
    );
    kit.piece(
      "matte",
      CUP,
      ["#7a6a4a", "#2a2a2e", "#b8352f", "#e4d4a8", "#3a4a8a"][i % 5] ??
        "#7a6a4a",
      [x0 + 0.3, hatY - 0.01, z],
      [0.3, 0.015, 0.3],
    );
    const bagY = 1.05 - (i % 3) * 0.3;
    kit.box(
      "metal",
      CHROME,
      [x0 + 0.22, bagY + 0.2, z + 0.18],
      [0.1, 0.02, 0.02],
    );
    kit.box(
      "matte",
      ["#7a4a2a", "#1d1d20", "#b8352f", "#d8d2c0", "#4a7f5a"][(i + 2) % 5] ??
        "#7a4a2a",
      [x0 + 0.3, bagY, z + 0.18],
      [0.14, 0.28, 0.3],
    );
  }
  kit.mat(
    paperSign(
      "thrift-bags",
      256,
      96,
      "#d8402f",
      "#fff6e0",
      ["hats & bags · $4"],
      { font: PRINT },
    ),
    FACE,
    [x0 + 0.205, 2.25, 0.85],
    [0.9, 0.3, 1],
    [0, Math.PI / 2, 0],
  );
  // housewares: mugs, vases, frames, a lamp, and a row of paperbacks
  const homeUnit: Unit = {
    cx: x0,
    cz: 4.75,
    yaw: Math.PI / 2,
    len: 3.3,
    depth: WALL_SHELF - 0.05,
    height: 1.9,
    boards: [0.2, 0.6, 1.0, 1.4],
  };
  shelfUnit(kit, wood, back, homeUnit);
  books.push(...unitBooks({ ...homeUnit, boards: [0.2] }, rnd));
  for (const y of [0.6, 1.0, 1.4])
    for (let k = 0; k < 11; k++) {
      const z = 6.3 - k * 0.3 - rnd() * 0.08;
      const x = x0 + 0.2;
      const pick = (k + Math.round(y * 10)) % 4;
      const col =
        ["#d8d2c0", "#3a4a8a", "#b8352f", "#4a7f5a", "#e0b84a", "#7a4a8a"][
          Math.floor(rnd() * 6)
        ] ?? "#d8d2c0";
      if (pick === 0)
        kit.piece("gloss", CUP, col, [x, y + 0.05, z], [0.09, 0.1, 0.09]);
      else if (pick === 1) {
        kit.piece("gloss", CUP, col, [x, y + 0.11, z], [0.14, 0.22, 0.14]);
        kit.piece("gloss", CUP, col, [x, y + 0.26, z], [0.06, 0.1, 0.06]);
      } else if (pick === 2) {
        kit.box(
          "metal",
          "#a98443",
          [x + 0.08, y + 0.15, z],
          [0.03, 0.3, 0.24],
          [0, 0, -0.12],
        );
      } else
        kit.piece("matte", CUP, "#c9b894", [x, y + 0.07, z], [0.2, 0.14, 0.2]);
    }
  kit.mat(
    paperSign(
      "thrift-home",
      256,
      96,
      "#3a9d5d",
      "#fff6e0",
      ["housewares · mugs $2"],
      { font: PRINT },
    ),
    FACE,
    [x0 + WALL_SHELF + 0.01, 2.15, 4.75],
    [0.9, 0.3, 1],
    [0, Math.PI / 2, 0],
  );

  // the counter apse: a wood counter, a glass case, signs, a pegboard behind
  const cw = COUNTER.x1 - COUNTER.x0;
  const cd = COUNTER.z1 - COUNTER.z0;
  const ccx = (COUNTER.x0 + COUNTER.x1) / 2;
  const ccz = (COUNTER.z0 + COUNTER.z1) / 2;
  kit.mat(wood, BOX, [ccx, 0.5, ccz], [cw, 1.0, cd]);
  kit.box("gloss", "#2a2420", [ccx, 1.02, ccz], [cw + 0.08, 0.04, cd + 0.08]);
  kit.mat(GLASS, BOX, [ccx + 0.05, 1.2, ccz + 0.7], [0.5, 0.3, 1.0]);
  for (let i = 0; i < 8; i++)
    kit.piece(
      "metal",
      CUP,
      ["#e0b84a", "#c9ccd0", "#d889a4", "#4a7fb0"][i % 4] ?? "#e0b84a",
      [ccx + 0.05, 1.07, ccz + 0.3 + i * 0.12],
      [0.07, 0.02, 0.07],
    );
  kit.mat(
    paperSign(
      "thrift-noreturns",
      256,
      192,
      "#f6f0d8",
      "#c8261f",
      ["NO RETURNS", "all sales final", "cash or card"],
      { border: true },
    ),
    FACE,
    [COUNTER.x1 + 0.006, 0.6, ccz - 0.4],
    [0.55, 0.41, 1],
    [0, Math.PI / 2, 0],
  );
  kit.mat(
    atlas("thrift-sale", 1, 1, 320, 240, (ctx, _i, x, y, w, h) => {
      ctx.fillStyle = "#f6f0d8";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#201a10";
      ctx.textAlign = "center";
      ctx.font = `bold 30px ${HAND}`;
      ctx.fillText("this week's tag", x + w / 2, y + 38);
      TAGS.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(x + 40, y + 78 + i * 38, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#201a10";
        ctx.textAlign = "left";
        ctx.font = `bold 26px ${HAND}`;
        ctx.fillText(
          ["red: $3", "yellow: half off!", "green: $8", "blue: $5"][i] ?? "",
          x + 66,
          y + 88 + i * 38,
        );
      });
    }),
    FACE,
    [-3.2, 1.7, z0 + 0.03],
    [1.2, 0.9, 1],
  );
  // dye jars along the counter: the vintage colors the clerk dyes with
  OUTFIT_COLORS.slice(-6).forEach((c, i) => {
    kit.piece(
      "gloss",
      CUP,
      c.id,
      [ccx - 0.2, 1.13, COUNTER.z0 + 1.1 + i * 0.22],
      [0.14, 0.22, 0.14],
    );
  });
  // peg board behind the clerk with belts and scarves
  kit.mat(back, BOX, [x0 + 0.03, 1.6, -6.3], [0.04, 1.2, 2.4]);
  for (let i = 0; i < 10; i++) {
    kit.piece(
      "matte",
      CUP,
      TAGS[i % 4] ?? "#d8402f",
      [x0 + 0.12, 1.5 + (i % 2) * 0.3, -7.3 + i * 0.22],
      [0.04, 0.04, 0.04],
    );
    kit.box(
      "matte",
      ["#7a4a2a", "#e0b84a", "#d889a4", "#3a4a8a"][i % 4] ?? "#7a4a2a",
      [x0 + 0.1, 1.35 + (i % 2) * 0.3, -7.3 + i * 0.22],
      [0.02, 0.5, 0.06],
    );
  }

  // fitting rooms: wood partitions, a velvet curtain on a rod, a bench, a mirror
  const fx = (FITTING.x0 + FITTING.x1) / 2;
  for (const z of [FITTING.z0, (FITTING.z0 + FITTING.z1) / 2, FITTING.z1])
    kit.mat(wood, BOX, [fx, 1.05, z], [FITTING.x1 - FITTING.x0, 2.1, 0.05]);
  const mid = (FITTING.z0 + FITTING.z1) / 2;
  kit.box(
    "metal",
    CHROME,
    [FITTING.x0, 2.18, mid],
    [0.03, 0.03, FITTING.z1 - FITTING.z0],
  );
  for (const [z, open] of [
    [(FITTING.z0 + mid) / 2, false],
    [(mid + FITTING.z1) / 2, true],
  ] as const) {
    const wdt = 1.55;
    if (!open) {
      for (let k = 0; k < 6; k++)
        kit.mat(
          velvet,
          BOX,
          [FITTING.x0, 1.1, z - wdt / 2 + (k + 0.5) * (wdt / 6)],
          [0.07, 2.0, wdt / 6 - 0.005],
        );
    } else {
      for (const s of [-1, 1])
        for (let k = 0; k < 2; k++)
          kit.mat(
            velvet,
            BOX,
            [FITTING.x0, 1.1, z + s * (wdt / 2 - 0.1 - k * 0.09)],
            [0.07, 2.0, 0.085],
          );
    }
    kit.box("matte", "#c9a46a", [fx + 0.4, 0.45, z], [0.6, 0.06, 1.2]);
  }
  kit.mat(
    paperSign(
      "thrift-fitting",
      256,
      96,
      "#f6f0d8",
      "#1c1c20",
      ["fitting room · 5 items"],
      { font: HAND },
    ),
    FACE,
    [FITTING.x0 - 0.01, 2.4, mid],
    [1.1, 0.3, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.piece(
    "metal",
    BOX,
    "#c8d0e0",
    [FITTING.x1 - 0.04, 1.1, (mid + FITTING.z1) / 2],
    [0.03, 1.8, 0.7],
  );

  // the pedestal and the find of the day, the rose window above it, a spot
  kit.piece(
    "matte",
    CUP,
    "#e8e0d2",
    [PEDESTAL[0], 0.225, PEDESTAL[1]],
    [1.3, 0.45, 1.3],
  );
  kit.piece(
    "metal",
    new THREE.TorusGeometry(0.64, 0.03, 6, 28),
    GOLD.color,
    [PEDESTAL[0], 0.45, PEDESTAL[1]],
    [1, 1, 1],
    [Math.PI / 2, 0, 0],
  );
  kit.mat(
    roseMaterial(),
    new THREE.CircleGeometry(0.62, 28),
    [0, 1.9, z0 + 0.02],
    [1, 1, 1],
  );
  kit.piece(
    "matte",
    new THREE.TorusGeometry(0.66, 0.05, 6, 28),
    "#d8d0be",
    [0, 1.9, z0 + 0.03],
    [1, 1, 1],
  );
  kit.mat(
    paperSign(
      "thrift-find",
      320,
      128,
      "#f6f0d8",
      "#c8261f",
      ["FIND OF THE DAY"],
      { font: PRINT, border: true },
    ),
    FACE,
    [0, 1.1, z0 + 0.03],
    [0.9, 0.36, 1],
  );

  // lights: fluorescent troffers in the drop ceiling, a spot on the pedestal
  for (const x of [-6, -3, 0, 3, 6])
    for (const z of [-6.2, -3.2, -0.2, 2.8, 5.6])
      troffer(kit, [x, H, z], [0.6, 1.2], TUBE);
  kit.cyl(
    "matte",
    "#1a1917",
    [PEDESTAL[0], H - 0.15, PEDESTAL[1] + 0.8],
    0.12,
    0.2,
  );
  kit.piece(
    "glow",
    DOWN,
    hdr("#fff0d0", 2.4),
    [PEDESTAL[0], H - 0.26, PEDESTAL[1] + 0.8],
    [0.1, 1, 0.1],
  );

  // every seventh piece is a pair of trousers folded over the bar, no hanger
  const pants: Spine[] = [];
  const shirts: Spine[] = [];
  garments.forEach((g, i) => {
    if (i % 7 === 3) {
      const h = 0.5 + (i % 5) * 0.04;
      pants.push({ ...g, y: 1.6 - h, h, w: 0.06, d: 0.34, lean: 0 });
    } else shirts.push(g);
  });
  // a wire hanger over each shirt, 12 cm tall, the same width
  const hangers = shirts.map((g) => ({
    ...g,
    y: g.y + g.h * 0.88,
    h: 0.12,
    w: 0.012,
    lean: 0,
  }));
  return { group: kit.build(), garments: shirts, pants, hangers, shoes, books };
}

/** The garments' color list as the instanced mesh's palette. */
export const GARMENT_PALETTE = GARMENT_COLORS;
/** The shoes' color list as their instanced mesh's palette. */
export const SHOE_PALETTE = SHOE_COLORS;
