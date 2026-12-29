// The Starlight Galleria's mall fit-out beyond the hall's shell: a skylight
// roof of daylight glass between white steel ribs, downlights under the
// balcony, a backlit sign box, door frames and a lit stockroom behind every
// storefront window, stone trim on the piers, a mall directory on the east
// wall, benches with legs, stainless trash cans, kiosk carts with lit headers
// and wheels, a seating-island planter, a glass mezzanine railing, roof
// trusses and the fountain's coping and upper bowl. Built once in `useMemo`;
// the hall, balcony, escalators, cinema and food court are drawn by
// Galleria.tsx. Room meters; +x east, +z south, so the stores and their
// balcony are along the north wall (NORTH_Z).

import * as THREE from "three";
import {
  FLOOR_BOUNDS,
  FOUNTAIN,
  FOUNTAIN_R,
  KIOSKS,
  SEATING_ISLAND,
  NORTH_Z,
  STORE_WIDTH,
  STORES,
  TRASH_CANS,
} from "../../../../game/venues/outdoors/galleria.ts";
import {
  BOX,
  CYL,
  DOWN,
  FACE,
  GLASS,
  Kit,
  PRINT,
  seeded,
  sign,
} from "../../shops/food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";
import { dressWindow, fascia } from "./windows.ts";

/** The hall's west and east walls and south edge (the north edge is NORTH_Z). */
const { x0, x1, z1 } = FLOOR_BOUNDS;
/** Floor to the skylight. */
export const HEIGHT = 9;
/** The balcony slab's top, over the stores. */
export const BALCONY_Y = 4.2;
/** Pier and planter stone. */
const STONE = "#d8d0c2";
/** The directory frame's dark bronze. */
const BRONZE = "#2b2622";
/** Daylight through the skylight, 5600 K. */
const DAY = hdr("#eaf2ff", 1.5);
/** 4000 K downlights. */
const DOWNLIGHT = hdr("#fff0dc", 2.4);
/** One downlight disc (facing down) and the fountain's coping ring (flat), shared geometry. */
const DISC = new THREE.CircleGeometry(0.5, 14).rotateX(Math.PI / 2);
const RING = new THREE.TorusGeometry(FOUNTAIN_R, 0.1, 8, 40).rotateX(
  Math.PI / 2,
);

/** The mall directory: a lit list of the five stores (numbered in `STORES` order) plus the cinema as 6 and the food court as 7, and a small floor plan with a "you are here" dot. The plan assumes five stores. */
function directory() {
  return sign(
    "galleria-directory",
    256,
    448,
    (ctx, w, h) => {
      ctx.fillStyle = "#1b2a4a";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.font = `bold 26px ${PRINT}`;
      ctx.fillText("MALL DIRECTORY", 18, 44);
      ctx.fillStyle = "#4fe3ff";
      ctx.fillRect(18, 56, w - 36, 3);
      ctx.font = `20px ${PRINT}`;
      const rows = [
        ...STORES.map((s, i) => [`${i + 1}`, s.name, s.color] as const),
        ["6", "Cinema 6", "#ffd84f"],
        ["7", "Food Court", "#7dff6b"],
      ];
      rows.forEach(([n, name, color], i) => {
        const y = 96 + i * 34;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(32, y - 7, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#14182a";
        ctx.textAlign = "center";
        ctx.fillText(n, 32, y);
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "left";
        ctx.fillText(name, 56, y);
      });
      // the floor plan: the hall, the stores along the top, a red dot
      ctx.strokeStyle = "#8fa2c8";
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 350, w - 56, 62);
      ctx.fillStyle = "#8fa2c8";
      for (let i = 0; i < 5; i++) ctx.fillRect(34 + i * 38, 354, 32, 10);
      ctx.fillStyle = "#ff4f4f";
      ctx.beginPath();
      ctx.arc(w - 60, 396, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `14px ${PRINT}`;
      ctx.fillText("YOU ARE HERE", w - 130, 428);
    },
    0.85,
  );
}

/** One storefront (store `index` in `STORES`): the fascia, the door frame and a dressed window. */
function storefront(
  kit: Kit,
  rnd: () => number,
  store: (typeof STORES)[number],
  index: number,
) {
  const x = store.x;
  const w = STORE_WIDTH - 0.3;
  const z = NORTH_Z;
  // the backlit fascia, kept low so the balcony slab never hides it, with a
  // line of the store's color under it
  fascia(kit, store, index);
  kit.box("glow", store.color, [x, 2.68, z + 0.13], [w, 0.03, 0.02]);
  // the aluminum frame: end posts, a double door, a transom
  const frame = "#3a3a42";
  for (const dx of [-w / 2, -0.9, 0.9, w / 2])
    kit.box("metal", frame, [x + dx, 1.35, z + 0.04], [0.06, 2.7, 0.06]);
  kit.box("metal", frame, [x, 2.3, z + 0.04], [w, 0.05, 0.06]);
  kit.box("metal", frame, [x, 0.04, z + 0.04], [w, 0.08, 0.06]);
  for (const dx of [-0.12, 0.12])
    kit.box("metal", "#c9ccd0", [x + dx, 1.05, z + 0.09], [0.03, 0.5, 0.03]);
  dressWindow(kit, store, index, rnd);
}

/** Everything the mall adds, as one merged group in room coordinates (meters). */
export function buildGalleriaShop(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(5521);

  // the skylight: daylight panels between white steel ribs, flat strips
  // facing down so the elevated camera sees straight through the roof
  const z0 = NORTH_Z - 2;
  const zc = (z0 + z1 + 1) / 2;
  const zd = z1 + 1 - z0;
  kit.piece("glow", DOWN, DAY, [0, HEIGHT - 0.01, zc], [x1 - x0, 1, zd]);
  for (const x of [-12, -8, -4, 0, 4, 8, 12])
    kit.box("matte", "#f4f4f6", [x, HEIGHT - 0.12, zc], [0.16, 0.24, zd]);
  for (let z = z0 + 2; z < z1 + 1; z += 3.7)
    kit.box("matte", "#e4e4e8", [0, HEIGHT - 0.1, z], [x1 - x0, 0.14, 0.1]);

  // downlights under the balcony slab, and a darker soffit line
  for (let x = x0 + 1.2; x < x1 - 1; x += 1.25)
    kit.piece(
      "glow",
      DISC,
      DOWNLIGHT,
      [x, BALCONY_Y - 0.16, NORTH_Z + 1.9],
      [0.22, 1, 0.22],
    );

  for (const [i, s] of STORES.entries()) storefront(kit, rnd, s, i);

  // the piers between the stores: a stone base and a capital
  for (const s of STORES.slice(1)) {
    const px = s.x - STORE_WIDTH / 2;
    kit.box("matte", STONE, [px, 0.12, NORTH_Z], [0.55, 0.24, 0.55]);
    kit.box("matte", STONE, [px, BALCONY_Y - 0.4, NORTH_Z], [0.55, 0.18, 0.55]);
  }

  // the mall directory, backlit, on the east wall by the kiosk
  kit.box("matte", BRONZE, [x1 - 0.05, 1.45, 5.6], [0.08, 1.84, 1.04]);
  kit.mat(
    directory(),
    FACE,
    [x1 - 0.1, 1.45, 5.6],
    [0.96, 1.68, 1],
    [0, -Math.PI / 2, 0],
  );

  // the seating island: a stone planter between its benches, a shrub in it
  const ix = (SEATING_ISLAND.x0 + SEATING_ISLAND.x1) / 2;
  const iz = (SEATING_ISLAND.z0 + SEATING_ISLAND.z1) / 2;
  kit.box("matte", "#d8d0c2", [ix, 0.3, iz], [2.2, 0.6, 0.7]);
  kit.box("matte", "#3a2a1e", [ix, 0.61, iz], [2.0, 0.02, 0.5]);
  for (let i = 0; i < 4; i++)
    kit.sphere(
      "matte",
      ["#3f8f3a", "#2f7a34", "#4f9f44"][i % 3] ?? "#3f8f3a",
      [ix - 0.75 + i * 0.5, 0.95 + (i % 2) * 0.12, iz],
      [0.55, 0.5, 0.5],
    );
  kit.cyl("matte", "#4a3322", [ix, 1.2, iz], 0.08, 1.2);
  kit.sphere("matte", "#3f8f3a", [ix, 1.85, iz], [0.9, 0.7, 0.9]);

  // a steel-and-glass mezzanine railing along the balcony's front edge
  const ry = BALCONY_Y + 0.15;
  const rz = NORTH_Z + 2.4;
  // (open at the west end, where the escalators step off)
  const rx0 = -11.2;
  const rlen = x1 - rx0;
  for (let x = rx0; x <= x1 - 0.1; x += 1.4) {
    kit.piece("metal", CYL, "#c9ccd0", [x, ry + 0.52, rz], [0.05, 1.05, 0.05]);
    if (x + 1.4 <= x1 + 0.1)
      kit.mat(GLASS, BOX, [x + 0.7, ry + 0.52, rz], [1.34, 0.9, 0.02]);
  }
  kit.piece(
    "metal",
    CYL,
    "#d8dce0",
    [(rx0 + x1) / 2, ry + 1.05, rz],
    [0.06, rlen, 0.06],
    [0, 0, Math.PI / 2],
  );
  kit.piece(
    "metal",
    CYL,
    "#c9ccd0",
    [(rx0 + x1) / 2, ry + 0.06, rz],
    [0.04, rlen, 0.04],
    [0, 0, Math.PI / 2],
  );

  // steel trusses under the skylight: two chords, posts and diagonals (each
  // diagonal spans 2 m between two posts)
  for (const tx of [-8, 0, 8]) {
    const top = HEIGHT - 0.2;
    const bot = HEIGHT - 1.1;
    kit.box("matte", "#e8e8ec", [tx, top, zc], [0.1, 0.1, zd]);
    kit.box("matte", "#e8e8ec", [tx, bot, zc], [0.1, 0.1, zd]);
    for (let z = z0 + 1; z < z1 + 1; z += 2) {
      kit.box(
        "matte",
        "#dcdce2",
        [tx, (top + bot) / 2, z],
        [0.05, top - bot, 0.05],
      );
      kit.box(
        "matte",
        "#dcdce2",
        [tx, (top + bot) / 2, z + 1],
        [0.04, 0.04, Math.hypot(2, top - bot)],
        [
          Math.atan2(top - bot, 2) *
            (Math.floor((z - (z0 + 1)) / 2) % 2 === 0 ? 1 : -1),
          0,
          0,
        ],
      );
    }
  }

  // stainless trash cans at the wall
  for (const [tx, tz] of TRASH_CANS) {
    kit.cyl("metal", "#b8bcc2", [tx, 0.42, tz], 0.44, 0.84);
    kit.cyl("matte", "#2b2d33", [tx, 0.87, tz], 0.46, 0.06);
    kit.box("matte", "#14141a", [tx, 0.6, tz + 0.23], [0.22, 0.12, 0.02]);
  }

  // the kiosk carts: wheels, a lit header, a glass case on top
  for (const [i, [kx, kz]] of KIOSKS.entries()) {
    const color = i ? "#4fe3ff" : "#ff4fb3";
    for (const dx of [-0.5, 0.5])
      for (const dz of [-0.3, 0.3])
        kit.piece(
          "matte",
          CYL,
          "#1a1a1e",
          [kx + dx, 0.07, kz + dz],
          [0.14, 0.05, 0.14],
          [0, 0, Math.PI / 2],
        );
    kit.box("glow", color, [kx, 1.98, kz + 0.56], [1.5, 0.12, 0.02]);
    kit.box("matte", "#e8e4dc", [kx, 1.02, kz], [1.26, 0.04, 0.86]);
    kit.box("gloss", "#dff0f8", [kx, 1.2, kz], [1.0, 0.32, 0.6]);
    for (let k = 0; k < 5; k++)
      kit.box(
        "matte",
        k % 2 ? color : "#ffffff",
        [kx - 0.4 + k * 0.2, 1.1, kz + (rnd() - 0.5) * 0.3],
        [0.12, 0.12, 0.12],
      );
  }

  // the fountain: a stone coping on the rim and an upper bowl on a stem
  kit.piece(
    "matte",
    RING,
    "#efe9e0",
    [FOUNTAIN[0], 0.6, FOUNTAIN[1]],
    [1, 1, 1],
  );
  kit.cyl("matte", "#efe9e0", [FOUNTAIN[0], 0.8, FOUNTAIN[1]], 0.5, 0.4);
  kit.cyl("matte", "#efe9e0", [FOUNTAIN[0], 1.05, FOUNTAIN[1]], 1.3, 0.12);
  return kit.build();
}
