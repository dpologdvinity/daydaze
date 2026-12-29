// La Noche as a Jackson Heights salsa club, built into one Kit: wine plaster
// over dark wood paneling with mirrored bays, a black ceiling with truss, par
// cans and moving heads in amber and magenta with haze, a polished maple dance
// floor in a black border, a raised stage with a pleated black backdrop, PA
// stacks, monitors, congas and a keyboard, a tiled bar with a lit bar-back and
// a drink-specials board, bottle-service tables, papel picado and the exit.
// The south side stays open for the camera. Models (stools, chairs, pillows,
// chandelier, pendants) and the proscenium are placed by ../LaNoche.tsx and
// ./MeshyDecor.tsx. Note the "especiales" board names cocktails and prices and
// is not tier-aware (unlike the bottle labels), so every age reads it.

import * as THREE from "three";
import { surface } from "../../../city/worldTexture.ts";
import {
  BAR,
  DANCE,
  STAGE,
  TABLES,
} from "../../../../game/venues/nightlife/laNoche.ts";
import {
  BOX,
  DOWN,
  FACE,
  GLASS,
  Kit,
  PRINT,
  UP,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import {
  BRASS,
  boardSign,
  candle,
  exitSign,
  hazeCone,
  ledStrip,
  lightPool,
  movingHead,
  parCan,
  sconce,
  truss,
  tumbler,
  WALL_YAW,
  wallFrame,
} from "../../real/bar.ts";
import { bunting, poster } from "../../shared/details.ts";
import { hdr } from "../../shared/materials.ts";

/**
 * Inner faces of the walls and the ceiling height, in meters: side walls at
 * x = +/-IN_X, back (north) wall at z = IN_Z. ../LaNoche.tsx sizes its floor
 * and neon from these.
 */
export const IN_X = 6.3;
export const IN_Z = -6.2;
export const HEIGHT = 4.4;
/** Height in meters of the black lighting truss under the ceiling. */
const TRUSS_Y = 3.7;
const frame = wallFrame(IN_X, IN_Z);
// wall placement helpers: "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Length of the side walls along z, in meters (a little over the room's depth). */
const SIDE = 13;

// Light colors of the rig (sRGB hex) and `glow`: an HDR version of a color
// (k times as bright) for emissive strips and sconces so they bloom.
const AMBER = "#ff9a3a";
const MAGENTA = "#ff2f8a";
const glow = (hex: string, k = 2.4) => hdr(hex, k);

const PLASTER = surface("painted_plaster_wall", {
  scale: 0.6,
  color: "#6a1f2a",
  roughness: 0.85,
});
const DADO = surface("wood_veneer", {
  scale: 1.2,
  color: "#3a2218",
  roughness: 0.5,
});
const BAR_TOP = surface("wood_veneer", {
  scale: 1.2,
  color: "#5a3420",
  roughness: 0.35,
});
const MAPLE = surface("wood_light_floor", {
  scale: 0.5,
  color: "#8a6c4c",
  roughness: 0.3,
});
const FLOOR_BORDER = surface("dark_wooden_planks", {
  scale: 0.6,
  color: "#2a2018",
  roughness: 0.5,
});
const MIRROR = new THREE.MeshStandardMaterial({
  color: "#7c7480",
  metalness: 0.9,
  roughness: 0.25,
  emissive: "#201018",
  emissiveIntensity: 1,
});
const MIRROR_PLANE = new THREE.PlaneGeometry(1, 1);
// the bar front: a band of geometric tiles in teal, ochre and wine (an 8x4
// grid of diamonds on a checker of cream and wine)
const TILE_FRONT = new THREE.MeshStandardMaterial({
  map: sign("ln-tile", 128, 64, (ctx, w, h) => {
    const cols = ["#1f7a7a", "#c8902a", "#7a1c2a", "#e8dcc0"];
    for (let x = 0; x < 8; x++)
      for (let y = 0; y < 4; y++) {
        ctx.fillStyle = cols[(x + y) % 2 === 0 ? 3 : 2] ?? "#e8dcc0";
        ctx.fillRect(x * 16, y * 16, 16, 16);
        ctx.fillStyle = cols[(x + y) % 2 === 0 ? 0 : 1] ?? "#1f7a7a";
        ctx.beginPath();
        ctx.moveTo(x * 16 + 8, y * 16 + 2);
        ctx.lineTo(x * 16 + 14, y * 16 + 8);
        ctx.lineTo(x * 16 + 8, y * 16 + 14);
        ctx.lineTo(x * 16 + 2, y * 16 + 8);
        ctx.fill();
      }
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    for (let i = 0; i <= 8; i++) ctx.strokeRect(i * 16 - 0.5, 0, 1, h);
    for (let i = 0; i <= 4; i++) ctx.strokeRect(0, i * 16 - 0.5, w, 1);
  }).map,
  roughness: 0.3,
});
/** Papel picado flag colors (sRGB hex). */
const PAPEL = [
  "#b8284a",
  "#c8902a",
  "#228a86",
  "#7a4ab0",
  "#5a9a3a",
  "#b05a90",
];

/**
 * Adds La Noche's shell, rig, stage, bar, tables and signage to `kit`: walls
 * with a dado and brass rail, the pleated backdrop, mirror bays and
 * banquettes on the west wall, the dance floor, the truss with par cans and
 * moving heads, papel picado, the stage with PA, congas and keyboard, the
 * tiled east bar with its bar-back and specials board, bottle-service tables,
 * sconces, signs and the entrance rope.
 */
export function buildNoche(kit: Kit) {
  // ---- shell ----
  kit.piece("matte", DOWN, "#0a0809", [0, HEIGHT, 0], [2 * IN_X, 1, 13]);
  for (const wall of ["W", "E"] as const) {
    kit.mat(
      PLASTER,
      BOX,
      onWall(wall, 0, HEIGHT / 2, -0.1),
      sized(wall, SIDE, HEIGHT, 0.2),
    );
    kit.mat(
      DADO,
      BOX,
      onWall(wall, 0, 0.55, 0.03),
      sized(wall, SIDE, 1.1, 0.06),
    );
    kit.box(
      "metal",
      BRASS,
      onWall(wall, 0, 1.13, 0.05),
      sized(wall, SIDE, 0.03, 0.08),
    );
    kit.box(
      "matte",
      "#1a0f0a",
      onWall(wall, 0, 0.08, 0.05),
      sized(wall, SIDE, 0.16, 0.08),
    );
    kit.box(
      "matte",
      "#2a140e",
      onWall(wall, 0, HEIGHT - 0.1, 0.1),
      sized(wall, SIDE, 0.2, 0.2),
    );
  }
  kit.mat(
    PLASTER,
    BOX,
    [0, HEIGHT / 2, IN_Z - 0.1],
    [2 * IN_X + 0.4, HEIGHT, 0.2],
  );

  // the stage backdrop: a pleated black curtain across the back wall
  kit.mat(
    sign("ln-curtain", 256, 32, (ctx, w, h) => {
      for (let x = 0; x < w; x += 8) {
        const g = ctx.createLinearGradient(x, 0, x + 8, 0);
        g.addColorStop(0, "#050404");
        g.addColorStop(0.5, "#1c1618");
        g.addColorStop(1, "#050404");
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 8, h);
      }
    }),
    FACE,
    [0, 2.1, IN_Z + 0.06],
    [2 * IN_X - 0.4, 4.0, 1],
  );

  // mirrored bays on the west wall, one over each table's banquette (the two
  // z values here match TABLES' z)
  for (const z of [-1.4, 1.6])
    kit.mat(
      MIRROR,
      MIRROR_PLANE,
      onWall("W", z, 2.2, 0.012),
      [2.3, 1.6, 1],
      [0, WALL_YAW.W, 0],
    );
  for (const z of [-1.4, 1.6])
    for (const [dz, dy, w, h] of [
      [0, 0.82, 2.4, 0.06],
      [0, -0.82, 2.4, 0.06],
      [-1.17, 0, 0.06, 1.7],
      [1.17, 0, 0.06, 1.7],
    ] as const)
      kit.box(
        "metal",
        BRASS,
        onWall("W", z + dz, 2.2 + dy, 0.02),
        sized("W", w, h, 0.03),
      );
  // banquettes behind each table: wine velvet against the dado
  for (const [, z] of TABLES) {
    kit.box(
      "matte",
      "#4a0c1a",
      onWall("W", z, 0.3, 0.3),
      sized("W", 2.4, 0.6, 0.5),
    );
    kit.box(
      "matte",
      "#4a0c1a",
      onWall("W", z, 0.9, 0.12),
      sized("W", 2.4, 0.7, 0.16),
    );
    for (let a = -1; a <= 1; a += 0.4)
      kit.box(
        "metal",
        BRASS,
        onWall("W", z + a, 0.9, 0.2),
        sized("W", 0.03, 0.03, 0.016),
      );
  }

  // ---- floor: a maple dance floor in a black border, wear and light pools ----
  kit.mat(FLOOR_BORDER, UP, [DANCE[0], 0.004, DANCE[1]], [6.4, 1, 5.4]);
  kit.mat(MAPLE, UP, [DANCE[0], 0.006, DANCE[1]], [6.0, 1, 5.0]);
  kit.mat(wearMaterial(), UP, [DANCE[0], 0.008, DANCE[1]], [5.6, 1, 4.6]);
  kit.mat(wearMaterial(), UP, [4.4, 0.008, 0], [1.6, 1, 5.4]);
  lightPool(kit, [DANCE[0], DANCE[1]], 6, "#ff9a3a", 0.16);
  lightPool(kit, [DANCE[0] + 1.2, DANCE[1] - 0.6], 4, "#ff2f8a", 0.1);
  lightPool(kit, [4.6, 0], 3.6, "#ff9a3a", 0.18);

  // ---- ceiling rig: trusses over the stage front and the floor ----
  for (const z of [-3.4, 1.4]) truss(kit, [0, TRUSS_Y, z], 12, "x");
  for (const [x, z] of [
    [-5, -3.4],
    [5, -3.4],
    [-5, 1.4],
    [5, 1.4],
  ] as const)
    kit.cyl(
      "metal",
      "#2a2c32",
      [x, (TRUSS_Y + HEIGHT) / 2, z],
      0.02,
      HEIGHT - TRUSS_Y,
    );
  const cans: readonly [number, number, string][] = [
    [-4.2, -3.4, AMBER],
    [-2.1, -3.4, MAGENTA],
    [0, -3.4, AMBER],
    [2.1, -3.4, MAGENTA],
    [4.2, -3.4, AMBER],
  ];
  for (const [x, z, hex] of cans) {
    parCan(kit, [x, TRUSS_Y - 0.3, z], [-x * 0.05, -1, -0.6], hex);
    hazeCone(
      kit,
      [x, TRUSS_Y - 0.3, z],
      [x * 0.7, STAGE.height, z - 2.2],
      0.5,
      hex,
      0.04,
    );
  }
  for (const [x, hex, tx, tz] of [
    [-3.6, MAGENTA, -1.6, 0.4],
    [-1.2, AMBER, -0.6, 1.4],
    [1.2, MAGENTA, 0.4, 0.2],
    [3.6, AMBER, 1.4, 1.2],
  ] as const) {
    movingHead(
      kit,
      [x, TRUSS_Y - 0.14, 1.4],
      [tx - x, -TRUSS_Y, tz - 1.4],
      hex,
    );
    hazeCone(kit, [x, TRUSS_Y - 0.6, 1.4], [tx, 0, tz], 0.6, hex, 0.05);
  }
  // papel picado strung across the room under the rig
  for (const z of [-1.6, 3.4])
    bunting(
      kit.batch,
      [-IN_X + 0.1, 3.3, z],
      [IN_X - 0.1, 3.3, z],
      26,
      PAPEL,
      0.4,
      0.11,
    );

  // ---- the stage: a black deck, a wine-velvet skirt, a brass lip ----
  const sw = STAGE.x1 - STAGE.x0;
  const sd = STAGE.z1 - STAGE.z0;
  const scz = (STAGE.z0 + STAGE.z1) / 2;
  kit.box(
    "matte",
    "#0e0b0c",
    [0, STAGE.height / 2, scz],
    [sw, STAGE.height, sd],
  );
  kit.box(
    "matte",
    "#4a0c1a",
    [0, STAGE.height / 2 - 0.02, STAGE.z1 + 0.006],
    [sw - 0.1, STAGE.height - 0.1, 0.012],
  );
  kit.box(
    "metal",
    BRASS,
    [0, STAGE.height + 0.012, STAGE.z1],
    [sw, 0.025, 0.06],
  );
  // PA tops on poles at each end, and wedge monitors along the front
  for (const sx of [-1, 1]) {
    const x = sx * 3.55;
    kit.box(
      "matte",
      "#0b0a0c",
      [x, STAGE.height + 0.5, STAGE.z0 + 0.7],
      [0.75, 1.0, 0.6],
    );
    kit.box(
      "matte",
      "#17151a",
      [x, STAGE.height + 0.5, STAGE.z0 + 1.0],
      [0.62, 0.86, 0.02],
    );
    kit.cyl(
      "matte",
      "#0a090b",
      [x, STAGE.height + 0.38, STAGE.z0 + 1.012],
      0.4,
      0.02,
      [Math.PI / 2, 0, 0],
    );
    kit.cyl(
      "matte",
      "#0a090b",
      [x, STAGE.height + 0.78, STAGE.z0 + 1.012],
      0.2,
      0.02,
      [Math.PI / 2, 0, 0],
    );
    kit.box(
      "matte",
      "#0e0c0e",
      [sx * 1.7, STAGE.height + 0.16, STAGE.z1 - 0.3],
      [0.5, 0.3, 0.4],
      [-0.5, 0, 0],
    );
  }
  // the congas, stage left: wood shells with steel hoops and heads
  [-0.22, 0.22].forEach((dx, i) => {
    const x = -2.6 + dx;
    const h = 0.76 + i * 0.06;
    kit.cyl("gloss", "#9a5a2a", [x, STAGE.height + h / 2, scz - 0.1], 0.26, h);
    kit.cyl("metal", "#b9bbbf", [x, STAGE.height + h, scz - 0.1], 0.3, 0.025);
    kit.cyl(
      "matte",
      "#d8c8a0",
      [x, STAGE.height + h + 0.012, scz - 0.1],
      0.26,
      0.012,
    );
  });
  // the keyboard on an X stand, stage right
  kit.box(
    "matte",
    "#14101a",
    [2.6, STAGE.height + 0.8, scz - 0.2],
    [1.2, 0.07, 0.34],
  );
  kit.box(
    "matte",
    "#eee8dc",
    [2.6, STAGE.height + 0.845, scz - 0.14],
    [1.1, 0.02, 0.15],
  );
  for (const dx of [-0.5, 0.5])
    kit.box(
      "metal",
      "#2a2430",
      [2.6 + dx, STAGE.height + 0.4, scz - 0.2],
      [0.04, 0.8, 0.3],
    );
  // the singer's mic: a weighted base, a boom pole and a mic head
  kit.cyl(
    "metal",
    "#8a8c94",
    [0, STAGE.height + 0.012, STAGE.z1 - 0.35],
    0.3,
    0.025,
  );
  kit.cyl(
    "metal",
    "#c9c9d4",
    [0, STAGE.height + 0.78, STAGE.z1 - 0.35],
    0.02,
    1.5,
  );
  kit.cyl(
    "matte",
    "#18181c",
    [0, STAGE.height + 1.56, STAGE.z1 - 0.35],
    0.06,
    0.1,
  );
  // a taped setlist on the stage lip
  kit.mat(
    boardSign(
      "ln-setlist",
      "setlist",
      ["1. noche de rumba", "2. bachata sunset", "3. salsa dura", "4. mambo!"],
      {
        bg: "#e8e4d6",
        ink: "#1f1b16",
        w: 160,
        h: 200,
      },
    ),
    FACE,
    [-1.2, STAGE.height + 0.3, STAGE.z1 + 0.03],
    [0.3, 0.38, 1],
  );

  // ---- the bar on the east wall: a tiled front, a wood top, a lit bar-back ----
  const bl = BAR.z1 - BAR.z0;
  const bc = (BAR.z0 + BAR.z1) / 2;
  // the bar body is 0.55 m deep, starting at BAR.front and running east
  const bx = (BAR.front + BAR.front + 0.55) / 2;
  kit.box("matte", "#2a140e", [bx, 0.5, bc], [0.55, 1.0, bl]);
  kit.mat(
    TILE_FRONT,
    FACE,
    [BAR.front - 0.004, 0.5, bc],
    [bl, 0.95, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(BAR_TOP, BOX, [bx - 0.04, 1.045, bc], [0.7, 0.05, bl + 0.1]);
  kit.cyl("metal", BRASS, [BAR.front - 0.12, 0.2, bc], 0.05, bl - 0.2, [
    Math.PI / 2,
    0,
    0,
  ]);
  ledStrip(
    kit,
    [BAR.front - 0.012, 0.98, bc],
    [0.012, 0.02, bl],
    glow(AMBER, 1.5),
  );
  // back bar: a mirror panel, two glass shelves lit from under, a dark cabinet
  kit.box("matte", "#2a140e", [IN_X - 0.2, 0.5, bc], [0.36, 1.0, bl - 0.4]);
  kit.mat(BAR_TOP, BOX, [IN_X - 0.2, 1.02, bc], [0.42, 0.04, bl - 0.34]);
  kit.mat(
    MIRROR,
    MIRROR_PLANE,
    onWall("E", bc, 2.05, 0.012),
    [bl - 0.5, 1.9, 1],
    [0, WALL_YAW.E, 0],
  );
  for (const y of [1.55, 2.15]) {
    kit.mat(GLASS, BOX, [IN_X - 0.14, y - 0.02, bc], [0.24, 0.025, bl - 0.6]);
    ledStrip(
      kit,
      [IN_X - 0.26, y - 0.045, bc],
      [0.012, 0.012, bl - 0.7],
      glow(AMBER, 1.5),
    );
  }
  // on the bar: a candle, limes in a bowl, tumblers, a tip jar
  candle(kit, [bx - 0.04, 1.07, -1.8], "#c8442a");
  candle(kit, [bx - 0.04, 1.07, 1.8], "#c8442a");
  kit.cyl("matte", "#e8e0d0", [bx - 0.1, 1.09, 0.2], 0.2, 0.06);
  for (const dz of [-0.05, 0.05])
    kit.sphere(
      "gloss",
      "#6aa832",
      [bx - 0.1, 1.14, 0.2 + dz],
      [0.06, 0.05, 0.06],
    );
  for (let i = 0; i < 5; i++)
    tumbler(
      kit,
      [bx - 0.2, 1.07, -2.2 + i * 0.9],
      i % 2 ? "#c8e8b0" : undefined,
    );
  kit.mat(GLASS, BOX, [bx - 0.05, 1.14, 2.2], [0.12, 0.12, 0.12]);
  kit.box("matte", "#5a7a4a", [bx - 0.05, 1.11, 2.2], [0.1, 0.07, 0.1]);

  // the drink-specials board, east wall past the bar
  kit.mat(
    boardSign(
      "ln-specials",
      "especiales",
      [
        "Mojito ......... 12",
        "Passion Daiq. .. 13",
        "Paloma .......... 12",
        "Cuba Libre ..... 11",
        "Cerveza ........ 7",
      ],
      { w: 320, h: 400 },
    ),
    FACE,
    onWall("E", 4.2, 1.7, 0.03),
    [0.8, 1.0, 1],
    [0, WALL_YAW.E, 0],
  );
  kit.box(
    "matte",
    "#2a140e",
    onWall("E", 4.2, 2.2, 0.035),
    sized("E", 0.88, 0.05, 0.04),
  );
  kit.box(
    "matte",
    "#2a140e",
    onWall("E", 4.2, 1.2, 0.035),
    sized("E", 0.88, 0.05, 0.04),
  );
  kit.box(
    "matte",
    "#2a140e",
    onWall("E", 3.78, 1.7, 0.035),
    sized("E", 0.05, 1.0, 0.04),
  );
  kit.box(
    "matte",
    "#2a140e",
    onWall("E", 4.62, 1.7, 0.035),
    sized("E", 0.05, 1.0, 0.04),
  );

  // ---- bottle-service tables: black tops, a bottle in ice, glasses ----
  for (const [x, z] of TABLES) {
    kit.cyl("gloss", "#120c0c", [x, 0.74, z], 0.84, 0.04);
    kit.cyl("metal", "#2a2024", [x, 0.37, z], 0.08, 0.72);
    kit.cyl("metal", "#2a2024", [x, 0.015, z], 0.4, 0.03);
    candle(kit, [x, 0.76, z + 0.2], "#c8442a");
    kit.cyl("metal", "#b9bbb8", [x - 0.1, 0.84, z - 0.05], 0.18, 0.16);
    kit.cyl("gloss", "#1c2a1a", [x - 0.1, 1.0, z - 0.05], 0.07, 0.3);
    tumbler(kit, [x + 0.15, 0.76, z - 0.12], "#d8a050");
    tumbler(kit, [x + 0.2, 0.76, z + 0.1]);
  }

  // ---- signs, flyers, sconces, the exit ----
  for (const a of [-5, 4])
    sconce(kit, onWall("W", a, 2.3, 0), WALL_YAW.W, glow(AMBER, 1.8));
  for (const a of [-4.5, 3.5])
    sconce(kit, onWall("E", a, 2.3, 0), WALL_YAW.E, glow(AMBER, 1.8));
  poster(
    kit.batch,
    { x: -IN_X + 0.04, y: 2.2, z: 4.4, ry: WALL_YAW.W },
    0,
    0.7,
    0.95,
  );
  poster(
    kit.batch,
    { x: -IN_X + 0.04, y: 2.2, z: -4.2, ry: WALL_YAW.W },
    1,
    0.7,
    0.95,
  );
  poster(
    kit.batch,
    { x: IN_X - 0.04, y: 2.3, z: 5.0, ry: WALL_YAW.E },
    4,
    0.7,
    0.95,
  );
  exitSign(kit, onWall("W", 5.4, 2.7, 0.04), WALL_YAW.W);
  kit.mat(
    sign("ln-wc", 128, 48, (ctx, w, h) => {
      ctx.fillStyle = "#1a0f0c";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#e8d8b0";
      ctx.textAlign = "center";
      ctx.font = `700 ${h * 0.42}px ${PRINT}`;
      ctx.fillText("BAÑOS →", w / 2, h * 0.66);
    }),
    FACE,
    onWall("W", -5.2, 2.6, 0.04),
    [0.8, 0.3, 1],
    [0, WALL_YAW.W, 0],
  );
  // a doorman's velvet rope by the entrance
  for (const x of [1.0, 3.2]) {
    kit.cyl("metal", BRASS, [x, 0.45, 5.9], 0.05, 0.9);
    kit.cyl("metal", BRASS, [x, 0.01, 5.9], 0.3, 0.02);
    kit.sphere("metal", BRASS, [x, 0.92, 5.9], [0.09, 0.09, 0.09]);
  }
  kit.cyl("matte", "#8a0f2a", [2.1, 0.82, 5.9], 0.04, 2.2, [0, 0, Math.PI / 2]);
}
