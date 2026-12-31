// City Jail, Block C as a real county jail day room, built into one Kit:
// painted cinderblock walls over a slate wainscot, a drop-tile ceiling with
// caged-looking fluorescent fixtures, three barred cells along the back wall
// (steel bunk, toilet, slit window, number over the door), bolted steel
// tables with fixed stools, a caged wall TV, a rules board, a painted half
// court with a hoop and the officer's desk gear by the gate. The south side
// stays open for the camera. Bunks, toilets, the desk, the payphone, cameras
// and the lamp are models placed in ../Jail.tsx; nothing here is collidable or
// gameplay. Coordinates are room meters: the floor spans x -6 to 6 and z -4
// (the back, north wall) to 4; y is up. Wall helpers come from
// `../../real/civic.ts` and `../../real/bar.ts` (`wallFrame`).

import * as THREE from "three";
import {
  DOWN,
  FACE,
  Kit,
  PRINT,
  UP,
  contactShadows,
  sign,
  wallClock,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import { WALL_YAW, wallFrame } from "../../real/bar.ts";
import {
  blockCourses,
  dropCeiling,
  placard,
  textSign,
  wallBox,
  wallShell,
  type Dims,
} from "../../real/civic.ts";
import { TUBE } from "../../real/shop.ts";

/** The ceiling height in meters. */
export const HEIGHT = 3.2;
/** The room's floor and height (see `Dims` in `real/civic.ts`). */
export const DIMS: Dims = { halfX: 6, backZ: -4, frontZ: 4, height: HEIGHT };
/** Wall placement for this room: side walls at x = +-6, back wall at z = -4. */
const frame = wallFrame(6, -4);
const { onWall } = frame;

/** The cell fronts stand on this z; cells run from the back wall to it (1.4 m
 * deep). */
export const CELL_FRONT = -2.6;
/** Cell centers along x, each 3 m wide (read by `Jail.tsx` to place bunks,
 * toilets and sconces). */
export const CELLS = [-3, 0, 3] as const;

// Steel, its darker rails, the wall paint, and a unit torus for the hoop rim
// (radius 0.5 m, lying flat in the XZ plane).
const STEEL = "#8d979e";
const DARK_STEEL = "#4d555b";
const PAINT = "#d6d3c4";
const TORUS = new THREE.TorusGeometry(0.5, 0.04, 6, 20).rotateX(Math.PI / 2);

/** The half court painted on the floor, in the jail's faded rec-yard colors:
 * the key at the west end (where the hoop is), a free-throw arc and a
 * three-point arc, then chips in the paint. */
const COURT = sign("jail-court", 256, 218, (ctx, w, h) => {
  ctx.fillStyle = "#58708a";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#7a4a46";
  ctx.fillRect(w * 0.0, h * 0.28, w * 0.34, h * 0.44);
  ctx.strokeStyle = "#e9e6da";
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.strokeRect(w * 0.0, h * 0.28, w * 0.34, h * 0.44);
  ctx.beginPath();
  ctx.arc(w * 0.34, h * 0.5, h * 0.2, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w * 0.08, h * 0.5, h * 0.44, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();
  // chips and scuffs in the paint
  ctx.fillStyle = "rgba(20,24,30,0.18)";
  for (let i = 0; i < 40; i++)
    ctx.fillRect((i * 97) % w, (i * 61) % h, 6 + (i % 4) * 3, 3);
});

/** Each cell's center x and its number plate. */
const CELL_SIGNS = CELLS.map(
  (cx, i) =>
    [
      cx,
      textSign(`jail-cell-${i + 1}`, 96, 40, "#2f4658", "#f1efe4", [
        `C-${i + 1}`,
      ]),
    ] as const,
);
const BLOCK_C = textSign(
  "jail-block",
  256,
  48,
  "#d6d3c4",
  "#2a3a48",
  ["BLOCK C"],
  { font: "800" },
);
const RULES = sign("jail-rules", 160, 200, (ctx, w, h) => {
  ctx.fillStyle = "#f1eee2";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#2a3a48";
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = "#2a3a48";
  ctx.textAlign = "center";
  ctx.font = `800 ${h * 0.1}px ${PRINT}`;
  ctx.fillText("BLOCK C RULES", w / 2, h * 0.14);
  ctx.textAlign = "left";
  ctx.font = `500 ${h * 0.068}px ${PRINT}`;
  [
    "1. Count is at 6 am and 9 pm.",
    "2. Phone time is 15 minutes.",
    "3. Keep the yard clean.",
    "4. Lights out at 10 pm.",
    "5. Be nice to Officer Dee.",
  ].forEach((l, i) => ctx.fillText(l, w * 0.08, h * 0.28 + i * h * 0.12));
});
const PHONE_PLATE = textSign(
  "jail-phone",
  112,
  48,
  "#e6e2d2",
  "#2a3a48",
  ["INMATE PHONE", "15 MIN LIMIT"],
  { frame: "#2a3a48" },
);
const TV = sign(
  "jail-tv",
  128,
  72,
  (ctx, w, h) => {
    ctx.fillStyle = "#3f7d4a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e9e6da";
    ctx.fillRect(w * 0.1, h * 0.12, w * 0.8, 2);
    ctx.fillRect(w * 0.5 - 1, h * 0.12, 2, h * 0.76);
    ctx.fillStyle = "#101418";
    ctx.fillRect(0, h * 0.84, w, h * 0.16);
  },
  0.8,
);

/** Barred cell fronts: floor-to-lintel bars every 12 cm, rails, a door frame and a lock. */
function cellFronts(kit: Kit) {
  for (const [cx, plate] of CELL_SIGNS) {
    const top = 2.45;
    for (let k = -12; k <= 12; k++) {
      const x = cx + k * 0.12;
      if (Math.abs(k) <= 4) continue;
      kit.cyl(
        "metal",
        STEEL,
        [x, top / 2 + 0.05, CELL_FRONT],
        0.028,
        top - 0.1,
      );
    }
    for (const y of [0.1, 0.95, top])
      kit.box("metal", DARK_STEEL, [cx, y, CELL_FRONT], [3, 0.05, 0.06]);
    // the barred door: a frame in the middle, hinged on one side, locked on the other
    for (const dx of [-0.5, 0.5])
      kit.box(
        "metal",
        DARK_STEEL,
        [cx + dx, top / 2, CELL_FRONT + 0.01],
        [0.06, top, 0.08],
      );
    kit.box(
      "metal",
      DARK_STEEL,
      [cx, 2.1, CELL_FRONT + 0.01],
      [1.0, 0.05, 0.08],
    );
    for (let k = -3; k <= 3; k++)
      kit.cyl(
        "metal",
        STEEL,
        [cx + k * 0.12, 1.05, CELL_FRONT + 0.01],
        0.026,
        2.0,
      );
    kit.box(
      "matte",
      "#22282c",
      [cx + 0.5, 1.05, CELL_FRONT + 0.07],
      [0.1, 0.22, 0.08],
    );
    // the header beam over the bars carries the cell number
    kit.box("matte", "#33495a", [cx, 2.72, CELL_FRONT], [3, 0.42, 0.14]);
    kit.mat(plate, FACE, [cx, 2.72, CELL_FRONT + 0.075], [0.8, 0.33, 1]);
  }
}

/** Cinderblock dividers between cells, and in each cell a slit window, a steel
 * mirror plate and a floor drain. */
function cellShells(kit: Kit) {
  const depth = CELL_FRONT - DIMS.backZ;
  for (const x of [-4.5, -1.5, 1.5, 4.5])
    kit.box(
      "matte",
      PAINT,
      [x, 1.4, DIMS.backZ + depth / 2],
      [0.15, 2.8, depth],
    );
  for (const cx of CELLS) {
    // a frosted slit window high in the back wall
    kit.piece(
      "glow",
      FACE,
      new THREE.Color("#cfe2ee").multiplyScalar(1.1),
      onWall("N", cx + 1.0, 2.05, 0.02),
      [0.16, 0.9, 1],
      [0, WALL_YAW.N, 0],
    );
    kit.box(
      "matte",
      DARK_STEEL,
      onWall("N", cx + 1.0, 2.05, 0.012),
      [0.22, 0.96, 0.02],
    );
    // polished steel mirror plate over the steel sink-toilet
    kit.box(
      "metal",
      "#b9c3c9",
      onWall("N", cx - 1.1, 1.5, 0.01),
      [0.34, 0.42, 0.015],
    );
    // a floor drain
    kit.cyl("metal", DARK_STEEL, [cx, 0.007, -3.2], 0.18, 0.012);
  }
}

/** A bolted-down steel table (1.7 m by 0.7 m) centered at `(x, z)` with four
 * fixed round stools, a paper cup and a deck of cards. */
function boltedTable(kit: Kit, x: number, z: number) {
  kit.box("metal", STEEL, [x, 0.75, z], [1.7, 0.05, 0.7]);
  for (const dx of [-0.6, 0.6]) {
    kit.box("metal", DARK_STEEL, [x + dx, 0.375, z], [0.1, 0.75, 0.55]);
    for (const s of [-1, 1]) {
      kit.box(
        "metal",
        DARK_STEEL,
        [x + dx, 0.42, z + s * 0.45],
        [0.05, 0.05, 0.55],
      );
      kit.cyl("metal", STEEL, [x + dx, 0.45, z + s * 0.7], 0.32, 0.05);
    }
  }
  // a paper cup and a deck of cards
  kit.cyl("matte", "#f1f1ec", [x - 0.3, 0.82, z + 0.1], 0.07, 0.1);
  kit.box(
    "matte",
    "#f4f2ea",
    [x + 0.25, 0.785, z - 0.1],
    [0.07, 0.025, 0.1],
    [0, 0.4, 0],
  );
}

/** A TV caged in a steel box high on the west wall, showing a ballgame (a
 * green field with chalk lines), behind eight vertical and three horizontal
 * bars. */
function cagedTv(kit: Kit) {
  const z = -0.6;
  const y = 2.3;
  wallBox(kit, frame, "W", "matte", "#15181b", z, y, 0.95, 0.58, 0.16);
  placard(kit, frame, "W", z, y, [0.84, 0.47], TV, 0.165);
  for (let i = 0; i <= 8; i++)
    kit.box(
      "metal",
      DARK_STEEL,
      onWall("W", z - 0.47 + i * 0.1175, y, 0.2),
      frame.sized("W", 0.02, 0.62, 0.02),
    );
  for (const dy of [-0.3, 0, 0.3])
    kit.box(
      "metal",
      DARK_STEEL,
      onWall("W", z, y + dy, 0.2),
      frame.sized("W", 1.0, 0.02, 0.02),
    );
}

/** The basketball hoop on the west wall over the court: backboard, target
 * square and a rim at 2.3 m (lower than a regulation hoop, to fit the room). */
function hoop(kit: Kit) {
  const z = 2;
  kit.box(
    "matte",
    "#e9ece9",
    onWall("W", z, 2.55, 0.05),
    frame.sized("W", 0.95, 0.62, 0.05),
  );
  kit.box(
    "matte",
    "#c9442b",
    onWall("W", z, 2.45, 0.08),
    frame.sized("W", 0.32, 0.22, 0.01),
  );
  kit.piece(
    "metal",
    TORUS,
    "#e0542b",
    onWall("W", z, 2.3, 0.35),
    [0.46, 0.46, 0.46],
  );
  kit.box(
    "metal",
    DARK_STEEL,
    onWall("W", z, 2.3, 0.14),
    frame.sized("W", 0.04, 0.04, 0.2),
  );
}

/** The officer's desk gear on a desk whose top is at `top` and whose center is
 * `(x, z)`: a monitor on camera feeds, a radio, a binder and a mug. */
function deskGear(kit: Kit, x: number, z: number, top: number) {
  kit.box(
    "matte",
    "#1c2024",
    [x, top + 0.2, z - 0.25],
    [0.04, 0.3, 0.5],
    [0, 0, 0],
  );
  kit.piece(
    "glow",
    FACE,
    "#9ad0a8",
    [x - 0.025, top + 0.2, z - 0.25],
    [0.26, 0.42, 1],
    [0, -Math.PI / 2, 0], // faces west, toward Officer Dee at x 3.4
  );
  kit.box(
    "matte",
    "#262b30",
    [x - 0.05, top + 0.09, z + 0.35],
    [0.12, 0.16, 0.06],
  );
  kit.box(
    "matte",
    "#2a4a8a",
    [x + 0.1, top + 0.03, z + 0.1],
    [0.3, 0.05, 0.26],
    [0, 0.2, 0],
  );
  kit.cyl("matte", "#d7d3c4", [x - 0.05, top + 0.05, z - 0.55], 0.08, 0.1);
}

/** The scuffs, contact shadows and the yellow no-cross line before the cells. */
function floorDetail(kit: Kit) {
  kit.mat(COURT, UP, [-3.6, 0.012, 2], [4, 1, 3.4]);
  kit.mat(wearMaterial(), UP, [0, 0.006, 0.4], [5, 1, 6]);
  kit.piece("matte", UP, "#d9b43a", [0, 0.008, CELL_FRONT + 0.5], [9, 1, 0.1]);
  kit.piece("matte", UP, "#d9b43a", [0, 0.008, CELL_FRONT + 0.8], [9, 1, 0.04]);
  contactShadows(kit, [
    [-1.2, -0.9, 3, 2.4],
    [1.8, -0.9, 3, 2.4],
    [4.6, 1.6, 1.6, 1.3],
  ]);
}

/** Adds the jail's shell, cells and fittings to `kit` (the models are added
 * by `Jail.tsx`). */
export function buildJail(kit: Kit) {
  wallShell(kit, frame, DIMS, {
    wall: PAINT,
    wainscot: "#56707f",
    rail: "#2a3a48",
    base: "#2a3a48",
    band: 1.15,
  });
  for (const [wall, a, len] of [
    ["N", 0, 12],
    ["W", 0, 8],
    ["E", 0, 8],
  ] as const)
    blockCourses(kit, frame, wall, a, len, [1.2, HEIGHT - 0.1]);
  dropCeiling(kit, DIMS, "#c3c4bd", "#9a9c96");
  // fluorescent fixtures: a steel pan with a lit panel in it (no guard is
  // modeled), three along the cell fronts, two mid-room and one by the gate
  for (const [x, z] of [
    [-3, -3.3],
    [0, -3.3],
    [3, -3.3],
    [-3, 0],
    [3, 0],
    [0, 2.8],
  ] as const) {
    kit.piece("matte", DOWN, "#7d827f", [x, HEIGHT - 0.01, z], [1.3, 1, 0.3]);
    kit.piece("glow", DOWN, TUBE, [x, HEIGHT - 0.02, z], [1.18, 1, 0.16]);
  }
  cellFronts(kit);
  cellShells(kit);
  boltedTable(kit, -1.2, -0.9);
  boltedTable(kit, 1.8, -0.9);
  cagedTv(kit);
  hoop(kit);
  deskGear(kit, 4.6, 1.6, 0.95);
  // signs: the block name over the cells, rules and phone plate on the west wall
  kit.mat(BLOCK_C, FACE, onWall("N", 0, 2.95, 0.03), [3.4, 0.5, 1]);
  placard(kit, frame, "W", -2.9, 1.9, [0.5, 0.64], RULES);
  placard(kit, frame, "W", -1.6, 1.45, [0.5, 0.21], PHONE_PLATE, 0.03);
  wallClock(kit, onWall("N", 5.2, 2.5, 0), 0.38);
  floorDetail(kit);
}
