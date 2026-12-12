// The Starlight Galleria's mall fit-out beyond the hall's shell: a skylight
// roof of daylight glass between white steel ribs, downlights under the
// balcony, a backlit sign box, door frames and a lit stockroom behind every
// storefront window, stone trim on the piers, a mall directory on the east
// wall, benches with legs, stainless trash cans, kiosk carts with lit headers
// and wheels, and the fountain's coping and upper bowl. Built once in
// `useMemo`; the hall, balcony, escalators, cinema and food court are drawn by
// Galleria.tsx.

import * as THREE from "three";
import {
  ATRIUM_BENCHES,
  FLOOR_BOUNDS,
  FOUNTAIN,
  FOUNTAIN_R,
  KIOSKS,
  NORTH_Z,
  STORE_WIDTH,
  STORES,
  TRASH_CANS,
} from "../../../game/galleria.ts";
import {
  CYL,
  DOWN,
  FACE,
  Kit,
  PRINT,
  seeded,
  sign,
  UP,
} from "../food/real/kit.ts";
import { hdr } from "../shared/materials.ts";

const { x0, x1, z1 } = FLOOR_BOUNDS;
/** Floor to the skylight. */
export const HEIGHT = 9;
/** The balcony slab's top, over the stores. */
export const BALCONY_Y = 4.2;
const STONE = "#d8d0c2";
const BRONZE = "#2b2622";
/** Daylight through the skylight, 5600 K. */
const DAY = hdr("#eaf2ff", 1.5);
/** 4000 K downlights. */
const DOWNLIGHT = hdr("#fff0dc", 2.4);
const DISC = new THREE.CircleGeometry(0.5, 14).rotateX(Math.PI / 2);
const RING = new THREE.TorusGeometry(FOUNTAIN_R, 0.1, 8, 40).rotateX(
  Math.PI / 2,
);

/** The mall directory: a lit list of the stores, with the other tenants. */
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

/** The sticker a stockroom shelf carries: a few colored boxes, seeded. */
function stock(
  kit: Kit,
  rnd: () => number,
  [x, y, z]: readonly [number, number, number],
  color: string,
) {
  for (let i = 0; i < 4; i++) {
    const h = 0.12 + rnd() * 0.16;
    kit.box(
      "matte",
      i % 3 === 2 ? "#f4f0ea" : color,
      [x - 0.3 + i * 0.2, y + h / 2, z],
      [0.16 + rnd() * 0.04, h, 0.18],
    );
  }
}

/** One storefront: header box, door frame, lit stockroom floor and shelves. */
function storefront(
  kit: Kit,
  rnd: () => number,
  x: number,
  color: string,
  index: number,
) {
  const w = STORE_WIDTH - 0.3;
  const z = NORTH_Z;
  // the backlit sign box, kept low so the balcony slab never hides it, with a colored light line below
  kit.box("matte", "#1c1a24", [x, 3.05, z + 0.06], [w, 0.7, 0.12]);
  kit.box("glow", color, [x, 2.68, z + 0.13], [w, 0.03, 0.02]);
  // the aluminum frame: end posts, a double door, a transom
  const frame = "#3a3a42";
  for (const dx of [-w / 2, -0.9, 0.9, w / 2])
    kit.box("metal", frame, [x + dx, 1.35, z + 0.04], [0.06, 2.7, 0.06]);
  kit.box("metal", frame, [x, 2.3, z + 0.04], [w, 0.05, 0.06]);
  kit.box("metal", frame, [x, 0.04, z + 0.04], [w, 0.08, 0.06]);
  // door pulls
  for (const dx of [-0.12, 0.12])
    kit.box("metal", "#c9ccd0", [x + dx, 1.05, z + 0.09], [0.03, 0.5, 0.03]);
  // a lit stockroom behind the glass: floor, back wall, ceiling strip
  kit.piece("matte", UP, "#9c948a", [x, 0.012, z - 1], [w, 1, 2]);
  kit.box("matte", "#ece4dc", [x, 1.6, z - 1.97], [w, 3.2, 0.04]);
  kit.piece("glow", DOWN, DOWNLIGHT, [x, 2.66, z - 1], [w - 0.6, 1, 0.3]);
  kit.piece("glow", DOWN, DOWNLIGHT, [x, 2.66, z - 1.8], [w - 0.6, 1, 0.3]);
  kit.box("glow", color, [x, 2.5, z - 1.94], [w - 0.4, 0.05, 0.02]);
  // shelves on the back wall with stock, and a low table in the window
  for (const dx of [-1.4, 0, 1.4])
    for (const y of [0.5, 0.95, 1.4]) {
      kit.box("matte", "#f4f0ea", [x + dx, y, z - 1.5], [0.9, 0.025, 0.4]);
      stock(kit, rnd, [x + dx, y + 0.012, z - 1.5], color);
    }
  kit.box("matte", "#f4f0ea", [x, 0.4, z - 0.6], [1.2, 0.8, 0.7]);
  for (let i = 0; i < 3; i++)
    kit.box(
      "matte",
      i === index % 3 ? color : "#f4f0ea",
      [x - 0.4 + i * 0.4, 0.88, z - 0.6],
      [0.24, 0.16, 0.24],
    );
}

/** Everything the mall adds. */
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

  for (const [i, s] of STORES.entries()) storefront(kit, rnd, s.x, s.color, i);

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

  // benches round the fountain: steel legs and a slatted back rail
  for (const [bx, bz] of ATRIUM_BENCHES) {
    for (const dx of [-0.8, 0.8])
      kit.box("metal", "#2f2f36", [bx + dx, 0.2, bz], [0.06, 0.4, 0.4]);
    kit.box("matte", "#a06a4a", [bx, 0.62, bz + 0.22], [1.8, 0.3, 0.04]);
    for (const dx of [-0.8, 0.8])
      kit.box("metal", "#2f2f36", [bx + dx, 0.5, bz + 0.22], [0.05, 0.5, 0.05]);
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
