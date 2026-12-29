// Daydaze Motors' fit-out beyond the cars: a 5 m ceiling of white baffles
// with LED troffer strips and a black spot rail over each row, the blue
// brand wall with its slogan and sale banners, a price placard on a stand
// beside every turntable (name, class and price read from the roster), the
// sales desk with its monitor and phone, a key cabinet, a wall screen, a
// coffee station with a water cooler, balloon bunches and a string of
// pennants over the aisle. Built once in `useMemo`; the cars, turntables,
// showpieces and desk slab are drawn by ../Dealership.tsx, the plastic chairs
// by a ShopSet there. Layout (bounds, display rows, desk, coffee corner) comes
// from src/game/venues/dining/dealership.ts. Axes: +x east, +z south (the
// door side), -z north (the blue brand wall).

import * as THREE from "three";
import {
  BOUNDS,
  CHAIRS,
  COFFEE,
  DESK,
  DISPLAY,
  TABLE,
  WAIT_TABLE,
} from "../../../../game/venues/dining/dealership.ts";
import { carById } from "../../../../game/driving/roster.ts";
import {
  contactShadows,
  CYL,
  DOWN,
  FACE,
  HAND,
  Kit,
  PRINT,
  seeded,
  sign,
  SPHERE,
  troffer,
} from "../food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x), depth (z) and the z of its middle, in meters. */
const W = x1 - x0;
const D = z1 - z0;
const ZC = (z0 + z1) / 2;
/** Floor to ceiling, in meters; ../Dealership.tsx hangs its spot discs from it. */
export const H = 5;
/** The one brand-color wall. */
const BRAND = "#1d4fc4";
/** 4500 K LED: neutral white with a touch of warmth. */
const LED = hdr("#fff1de", 2.3);
/** Warm-white emissive lens of each track spot. */
const SPOT_LENS = hdr("#fff6e6", 2.6);
/** Near-black for rails, spot cans, monitors and phones. */
const INK = "#1a1a1e";

/**
 * The price placard painted for one car: header, name, class, price. An id
 * missing from the roster falls back to the raw id and a "TRADE" price.
 */
function placard(id: string) {
  const spec = carById(id);
  const name = spec?.name ?? id;
  const kind = spec?.class ?? "";
  const price = spec?.price ?? 0;
  return sign(`dealer-placard-${id}`, 256, 176, (ctx, w, h) => {
    ctx.fillStyle = "#f7f7f4";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = BRAND;
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold 20px ${PRINT}`;
    ctx.textAlign = "center";
    ctx.fillText("DAYDAZE MOTORS", w / 2, 25);
    ctx.fillStyle = INK;
    ctx.font = `bold 34px ${PRINT}`;
    ctx.fillText(name.toUpperCase(), w / 2, 78);
    ctx.fillStyle = "#6a6a72";
    ctx.font = `20px ${PRINT}`;
    ctx.fillText(kind.toUpperCase(), w / 2, 104);
    ctx.fillStyle = "#c8102e";
    ctx.font = `bold 44px ${PRINT}`;
    ctx.fillText(
      price > 0 ? `$${price.toLocaleString("en-US")}` : "TRADE",
      w / 2,
      152,
    );
  });
}

/** The key cabinet: rows of hooks with colored tags behind a glass door. */
function keyCabinet() {
  return sign("dealer-keys", 256, 192, (ctx, w, h) => {
    ctx.fillStyle = "#3a2a22";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e9e2d2";
    ctx.fillRect(10, 10, w - 20, h - 20);
    const tags = ["#c8102e", "#ffd84f", "#2e7dff", "#f4f4f8", "#3a9a5a"];
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 8; c++) {
        const x = 26 + c * 28;
        const y = 24 + r * 40;
        ctx.fillStyle = "#8a8a90";
        ctx.fillRect(x + 6, y, 3, 14);
        ctx.fillStyle = tags[(r * 3 + c) % tags.length] ?? "#c8102e";
        ctx.fillRect(x, y + 14, 16, 20);
      }
    ctx.fillStyle = "rgba(220,236,255,0.18)";
    ctx.fillRect(10, 10, w - 20, h - 20);
  });
}

/** The wall screen over the coffee station: the day's offers, no brands. */
function offerScreen() {
  return sign(
    "dealer-offers",
    384,
    216,
    (ctx, w, h) => {
      ctx.fillStyle = "#0e1a3a";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ffd84f";
      ctx.textAlign = "left";
      ctx.font = `bold 34px ${PRINT}`;
      ctx.fillText("TODAY AT DAYDAZE", 24, 54);
      ctx.fillStyle = "#ffffff";
      ctx.font = `26px ${PRINT}`;
      ctx.fillText("Trade-ins welcome", 24, 100);
      ctx.fillText("Easy financing in an hour", 24, 136);
      ctx.fillText("Test drives, ask at the desk", 24, 172);
      ctx.fillStyle = "#4fe3ff";
      ctx.fillRect(24, 190, w - 48, 4);
    },
    0.9,
  );
}

/** The slogan across the brand wall. */
function slogan() {
  return sign("dealer-slogan", 640, 80, (ctx, w, h) => {
    ctx.fillStyle = BRAND;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#dfe8ff";
    ctx.font = `italic 44px ${HAND}`;
    ctx.textAlign = "center";
    ctx.fillText("Drive away happy.", w / 2, 56);
  });
}

/** A vinyl sale banner. */
function banner(key: string, top: string, bottom: string, color: string) {
  return sign(key, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = `bold 52px ${PRINT}`;
    ctx.fillText(top, w / 2, 62);
    ctx.font = `bold 30px ${PRINT}`;
    ctx.fillText(bottom, w / 2, 102);
  });
}

/** A bunch of balloons tied to a weight on the floor. */
function balloons(kit: Kit, x: number, z: number, seed: number) {
  const rnd = seeded(seed);
  const colors = ["#c8102e", "#ffd84f", "#2e7dff", "#f4f4f8", "#3a9a5a"];
  kit.box("matte", "#3a3a40", [x, 0.04, z], [0.12, 0.08, 0.12]);
  for (let i = 0; i < 7; i++) {
    const bx = x + (rnd() - 0.5) * 0.7;
    const bz = z + (rnd() - 0.5) * 0.7;
    const by = 2.0 + rnd() * 0.7;
    kit.piece(
      "gloss",
      SPHERE,
      colors[i % colors.length] ?? "#c8102e",
      [bx, by, bz],
      [0.3, 0.36, 0.3],
    );
    // the string, a thin line from the weight to the balloon's knot
    const dy = by - 0.35 - 0.08;
    const len = Math.hypot(bx - x, dy, bz - z);
    kit.piece(
      "matte",
      CYL,
      "#e8e8ec",
      [(x + bx) / 2, 0.08 + dy / 2, (z + bz) / 2],
      [0.004, len, 0.004],
      [Math.atan2(bz - z, dy), 0, -Math.atan2(bx - x, dy)],
    );
  }
}

/**
 * A track spot: a short can on the rail, tilted about x by `lean` radians
 * (the sign flips between the two rows so each row's spots aim at its cars).
 */
function spot(kit: Kit, x: number, y: number, z: number, lean: number) {
  const rot: readonly [number, number, number] = [lean, 0, 0];
  kit.cyl("matte", INK, [x, y - 0.1, z], 0.1, 0.18, rot);
  kit.piece("glow", DOWN, SPOT_LENS, [x, y - 0.2, z], [0.08, 1, 0.08], rot);
  kit.box("matte", INK, [x, y - 0.01, z], [0.05, 0.06, 0.05]);
}

/**
 * Everything the showroom adds beyond the cars, as one merged group. The
 * caller owns it and disposes it (`disposeGroup`).
 */
export function buildDealership(): THREE.Group {
  const kit = new Kit();

  // the ceiling: a gray plane with white baffle strips down its length, LED strips
  // (the baffles are flat strips facing down, so the elevated camera, which
  // looks in from above the ceiling, never sees a canopy of slats)
  kit.piece("matte", DOWN, "#cfd0d6", [0, H - 0.002, ZC], [W, 1, D]);
  for (let x = x0 + 0.4; x < x1; x += 0.8)
    kit.piece("matte", DOWN, "#fbfbfc", [x, H - 0.012, ZC], [0.5, 1, D]);
  for (const x of [-9.2, -6, -2.8, 0.4, 3.6, 6.8, 10])
    for (const z of [-7.4, -4.1, -0.8, 2.5, 5.8])
      troffer(kit, [x, H - 0.03, z], [0.3, 2.9], LED);

  // a spot rail over each row of cars, spots aimed down at the paint
  for (const [z, lean] of [
    [-6, 0.35],
    [1.5, -0.35],
  ] as const) {
    kit.box("matte", INK, [0, H - 0.5, z - lean * 0.3], [W - 1, 0.04, 0.04]);
    for (let x = x0 + 1.4; x < x1 - 1; x += 1.8)
      spot(kit, x, H - 0.5, z - lean * 0.3, lean);
  }

  // base trim round the three walls, and the blue brand wall at the back
  kit.box("matte", "#2b2d33", [0, 0.07, z0 + 0.02], [W, 0.14, 0.04]);
  for (const x of [x0 + 0.02, x1 - 0.02])
    kit.box("matte", "#2b2d33", [x, 0.07, ZC], [0.04, 0.14, D]);
  kit.box("matte", BRAND, [0, H / 2, z0 + 0.012], [W, H, 0.024]);
  kit.box("glow", "#ffffff", [0, 2.75, z0 + 0.03], [10, 0.025, 0.01]);
  kit.mat(slogan(), FACE, [0, 2.4, z0 + 0.03], [5.2, 0.65, 1]);
  kit.mat(
    banner(
      "dealer-banner-a",
      "YEAR-END EVENT",
      "Prices cut on every car",
      "#c8102e",
    ),
    FACE,
    [-8.2, 3.5, z0 + 0.03],
    [3.6, 0.9, 1],
  );
  kit.mat(
    banner(
      "dealer-banner-b",
      "TRADE-INS WELCOME",
      "Ask for Gia at the desk",
      "#e0a500",
    ),
    FACE,
    [8.2, 3.5, z0 + 0.03],
    [3.6, 0.9, 1],
  );

  // a price placard on a stand at the aisle end of every turntable; back-row
  // placards face south (yaw 0), front-row ones face north (yaw PI)
  for (const { id, at } of DISPLAY) {
    const toAisle = at[1] < -3 ? 1 : -1;
    const px = at[0] + 1.0;
    const pz = at[1] + toAisle * (TABLE[1] - 0.2);
    kit.cyl("metal", "#9aa0a8", [px, 0.55, pz], 0.025, 0.86);
    kit.box("matte", "#2b2d33", [px, 0.13, pz], [0.24, 0.02, 0.24]);
    kit.mat(
      placard(id),
      FACE,
      [px, 1.05, pz + toAisle * 0.02],
      [0.56, 0.385, 1],
      [-0.22 * toAisle, toAisle > 0 ? 0 : Math.PI, 0],
    );
  }

  // the sales desk: a blue front panel, monitor, keyboard, phone, brochures
  const dx = (DESK.x0 + DESK.x1) / 2;
  const dz = (DESK.z0 + DESK.z1) / 2;
  const dw = DESK.x1 - DESK.x0;
  kit.box("matte", BRAND, [dx, 0.5, DESK.z1 + 0.012], [dw - 0.1, 0.8, 0.024]);
  kit.mat(
    sign("dealer-desk", 256, 64, (ctx, w, h) => {
      ctx.fillStyle = BRAND;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold 34px ${PRINT}`;
      ctx.textAlign = "center";
      ctx.fillText("SALES", w / 2, 44);
    }),
    FACE,
    [dx, 0.55, DESK.z1 + 0.03],
    [1.1, 0.28, 1],
    [0, 0, 0],
  );
  kit.box(
    "matte",
    INK,
    [dx - 0.7, 1.28, dz - 0.1],
    [0.5, 0.3, 0.025],
    [0.1, Math.PI, 0],
  );
  kit.box("matte", INK, [dx - 0.7, 1.12, dz - 0.1], [0.06, 0.12, 0.06]);
  kit.box("matte", "#d8d8dc", [dx - 0.7, 1.07, dz + 0.1], [0.4, 0.015, 0.14]);
  kit.box("matte", INK, [dx + 0.4, 1.09, dz + 0.1], [0.18, 0.06, 0.22]);
  kit.box("gloss", "#e9eef8", [dx + 0.85, 1.12, dz + 0.3], [0.16, 0.12, 0.05]);
  kit.cyl("gloss", "#2b2d33", [dx + 0.1, 1.11, dz + 0.3], 0.07, 0.1);

  // a key cabinet on the east wall behind the desk, and the wall screen
  kit.mat(
    keyCabinet(),
    FACE,
    [x1 - 0.04, 1.65, 3.4],
    [1.0, 0.75, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    offerScreen(),
    FACE,
    [x0 + 0.046, 2.3, 6.2],
    [1.5, 0.84, 1],
    [0, Math.PI / 2, 0],
  );
  kit.box("matte", INK, [x0 + 0.02, 2.3, 6.2], [0.04, 0.88, 1.54]);

  // the coffee station: a counter, an urn, stacked cups, a water cooler
  const cz = (COFFEE.z0 + COFFEE.z1) / 2;
  const cd = COFFEE.z1 - COFFEE.z0;
  const cx = (COFFEE.x0 + COFFEE.x1) / 2;
  kit.box("matte", "#5a4636", [cx, 0.45, cz], [COFFEE.x1 - COFFEE.x0, 0.9, cd]);
  kit.box(
    "matte",
    "#e8e6e0",
    [cx, 0.92, cz],
    [COFFEE.x1 - COFFEE.x0 + 0.04, 0.04, cd + 0.04],
  );
  kit.cyl("metal", "#b8bcc2", [cx, 1.12, cz - 0.4], 0.24, 0.36);
  kit.box("glow", "#7dff9a", [cx + 0.12, 1.2, cz - 0.4], [0.012, 0.04, 0.04]);
  for (let i = 0; i < 3; i++)
    kit.cyl("matte", "#f4f2ee", [cx, 0.99 + i * 0.05, cz + 0.2], 0.07, 0.05);
  kit.box("matte", "#c9c2b0", [cx, 0.97, cz + 0.6], [0.2, 0.05, 0.2]);
  kit.cyl("gloss", "#cfe3f4", [cx, 1.18, cz + 0.62], 0.22, 0.5);
  kit.mat(
    sign("dealer-coffee", 256, 64, (ctx, w, h) => {
      ctx.fillStyle = "#2b2d33";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ffffff";
      ctx.font = `30px ${HAND}`;
      ctx.textAlign = "center";
      ctx.fillText("Coffee on us", w / 2, 42);
    }),
    FACE,
    [x0 + 0.04, 1.55, cz],
    [0.8, 0.2, 1],
    [0, Math.PI / 2, 0],
  );
  // the waiting table between its two chairs
  kit.cyl("matte", "#e8e6e0", [WAIT_TABLE[0], 0.7, WAIT_TABLE[1]], 0.7, 0.04);
  kit.cyl("metal", "#7a7e84", [WAIT_TABLE[0], 0.35, WAIT_TABLE[1]], 0.06, 0.7);
  kit.box(
    "matte",
    "#2e7dff",
    [WAIT_TABLE[0] - 0.1, 0.725, WAIT_TABLE[1]],
    [0.22, 0.012, 0.3],
    [0, 0.3, 0],
  );

  // pennants over the aisle between the rows (z = -2.25), hung on a straight
  // cord with a sine sag in their heights, one flag per 0.45 m
  const flag = ["#c8102e", "#f4f4f8", "#2e7dff", "#ffd84f"];
  kit.cyl("matte", "#e8e8ec", [0, H - 0.9, -2.25], 0.008, W, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (let i = 0; i < 52; i++) {
    const x = x0 + 0.5 + i * 0.45;
    const sag = Math.sin(((x - x0) / W) * Math.PI) * 0.35;
    const color = flag[i % flag.length] ?? "#c8102e";
    for (const yaw of [0, Math.PI])
      kit.piece(
        "matte",
        FACE,
        color,
        [x, H - 1.05 - sag, -2.25],
        [0.3, 0.36, 1],
        [0, yaw, 0],
      );
  }

  balloons(kit, 11.2, 7.2, 71);
  balloons(kit, -7.6, 7.3, 72);

  contactShadows(kit, [
    [dx, dz, dw + 0.8, 1.9],
    ...CHAIRS.map(({ at: [x, z] }) => [x, z, 0.8, 0.8] as const),
    [WAIT_TABLE[0], WAIT_TABLE[1], 1.2, 1.2],
    [cx, cz, 1.2, cd + 0.4],
  ]);
  return kit.build();
}
