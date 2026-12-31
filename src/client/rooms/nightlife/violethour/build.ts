// The Violet Hour as a Manhattan hotel cocktail room, built into one Kit:
// violet lacquer walls over dark wainscot with antique-mirror bays between
// pilasters, a pressed-tin ceiling with a cove, a marble bar under a mirrored
// back bar with two lit shelves and a brass nameplate, a plum banquette with a
// candlelit table, a reading nook, a console with a lamp and a vase, flags and
// gig bills pinned like a real bar's, a coat rail and a host stand at the door.
// The south side stays open for the camera. Models (chairs, chandelier,
// plants) are placed by ./Decor.tsx, which also merges this Kit.

import * as THREE from "three";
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
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import {
  BRASS,
  banquette,
  candle,
  coupe,
  exitSign,
  ledStrip,
  lightPool,
  napkin,
  sconce,
  tumbler,
  WALL_YAW,
  wallFrame,
} from "../../real/bar.ts";
import { canvasTex } from "../../shared/materials.ts";
import { poster, rug } from "../../shared/details.ts";
import {
  BACK_Z,
  BAR_CENTER_X,
  BAR_LENGTH,
  BAR_Z,
  CORNER_TABLE,
  DANCE,
  HEIGHT,
  NOOK,
  WALL_X,
} from "./layout.ts";

const frame = wallFrame(WALL_X, BACK_Z);
// wall placement helpers: "N" back wall, "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Room width (x) and, since the room is square, the length of the back wall, the ceiling and the side walls, in meters. */
const L = WALL_X * 2;

// violet lacquer above, near-black plum lacquer below
const LACQUER = surface("painted_plaster_wall", {
  scale: 0.6,
  color: "#47285c",
  roughness: 0.38,
});
const WAINSCOT = surface("painted_plaster_wall", {
  scale: 0.6,
  color: "#2a1636",
  roughness: 0.3,
});
const TOP = surface("marble_01", {
  scale: 0.8,
  color: "#c4bcc0",
  roughness: 0.22,
});
const SIDE_TABLE = surface("marble_01", {
  scale: 1.2,
  color: "#b0a8ac",
  roughness: 0.25,
});
// the antique mirror: warm, a little dark, with a hint of its own light
const MIRROR = new THREE.MeshStandardMaterial({
  color: "#524a5c",
  metalness: 0.9,
  roughness: 0.3,
  emissive: "#150c1c",
  emissiveIntensity: 1,
});
// pressed tin: a square tile with a raised border and a rosette, painted
// pewter violet
const TIN = new THREE.MeshStandardMaterial({
  map: canvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = "#6a5a78";
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = "rgba(20,10,30,0.55)";
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, 120, 120);
      ctx.strokeStyle = "rgba(210,190,230,0.45)";
      ctx.strokeRect(9, 9, 110, 110);
      ctx.strokeStyle = "rgba(20,10,30,0.5)";
      for (const r of [14, 26, 38]) {
        ctx.beginPath();
        ctx.arc(64, 64, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(210,190,230,0.35)";
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(64 + Math.cos(a) * 32, 64 + Math.sin(a) * 32, 3, 0, 7);
        ctx.fill();
      }
    },
    [6, 6],
  ),
  metalness: 0.4,
  roughness: 0.55,
});
const OAK_RUG = surface("fabric_pattern_05", { scale: 1.2, color: "#7a3a52" });

/** Heights (meters) of the two glass shelves; Decor.tsx puts bottle rows at the same y. */
const SHELVES = [1.6, 2.2] as const;
/** Dark plum of the fluted pilasters (sRGB hex). */
const PILASTER = "#1f0f2a";

/**
 * Adds the Violet Hour's shell, bar and furniture to `kit`: tin ceiling,
 * lacquer walls with pilasters, floor wear and the rug, the marble bar and
 * mirrored back bar with its nameplate, the banquette corner and coat rail,
 * the east wall's mirror bays, the nook's table and rug, the host stand,
 * sconces, the restroom door, the console lamp and the two flags.
 */
export function buildViolet(kit: Kit) {
  // ceiling: tin tiles, with a deep cove and a brass picture rail round it
  kit.mat(TIN, DOWN, [0, HEIGHT, 0], [L, 1, L]);

  for (const wall of ["N", "W", "E"] as const) {
    kit.mat(
      LACQUER,
      BOX,
      onWall(wall, 0, HEIGHT / 2, -0.1),
      sized(wall, L, HEIGHT, 0.2),
    );
    // lacquer wainscot with a molded rail, baseboard and a deep crown cove
    kit.mat(
      WAINSCOT,
      BOX,
      onWall(wall, 0, 0.5, 0.03),
      sized(wall, L, 1.0, 0.06),
    );
    kit.box(
      "matte",
      "#170a20",
      onWall(wall, 0, 1.03, 0.06),
      sized(wall, L, 0.07, 0.1),
    );
    kit.box(
      "metal",
      BRASS,
      onWall(wall, 0, 1.075, 0.06),
      sized(wall, L, 0.012, 0.105),
    );
    kit.box(
      "matte",
      "#120818",
      onWall(wall, 0, 0.08, 0.05),
      sized(wall, L, 0.16, 0.08),
    );
    kit.box(
      "matte",
      "#2a1636",
      onWall(wall, 0, HEIGHT - 0.12, 0.12),
      sized(wall, L, 0.24, 0.24),
    );
    kit.box(
      "metal",
      BRASS,
      onWall(wall, 0, HEIGHT - 0.27, 0.08),
      sized(wall, L, 0.012, 0.012),
    );
    // fluted pilasters every two meters, brass caps and bases
    for (let a = -5; a <= 5; a += 2) {
      if (wall === "N" && a < 1) continue; // the back bar's mirrors run there
      kit.box(
        "matte",
        PILASTER,
        onWall(wall, a, HEIGHT / 2, 0.05),
        sized(wall, 0.2, HEIGHT - 0.3, 0.1),
      );
      kit.box(
        "metal",
        BRASS,
        onWall(wall, a, 1.15, 0.06),
        sized(wall, 0.24, 0.04, 0.12),
      );
      kit.box(
        "metal",
        BRASS,
        onWall(wall, a, HEIGHT - 0.4, 0.06),
        sized(wall, 0.24, 0.05, 0.12),
      );
    }
  }

  // floor: warm pools under the chandelier and the corner, wear along the bar
  kit.mat(
    wearMaterial(),
    UP,
    [BAR_CENTER_X, 0.008, BAR_Z + 1.1],
    [BAR_LENGTH + 0.6, 1, 1.7],
  );
  kit.mat(wearMaterial(), UP, [DANCE.x, 0.008, DANCE.y], [3.6, 1, 3.4]);
  kit.mat(wearMaterial(), UP, [1.4, 0.008, 4.2], [4.2, 1, 2.4]);
  lightPool(kit, [DANCE.x, DANCE.y], 4.6, "#ffb070", 0.16);
  lightPool(kit, [BAR_CENTER_X, BAR_Z + 1.3], 6, "#ff9a56", 0.15);
  lightPool(kit, [CORNER_TABLE.x, CORNER_TABLE.z], 3.2, "#ff9050", 0.16);
  rug(
    kit.batch,
    { x: CORNER_TABLE.x + 0.3, z: CORNER_TABLE.z },
    2.6,
    3.0,
    "#7a3a52",
  );

  // ---- the bar, along the back wall ----
  const L2 = BAR_LENGTH;
  kit.box("gloss", "#1b0f24", [BAR_CENTER_X, 0.5, BAR_Z], [L2, 1, 0.7]);
  // brass inlay lines and raised panels on the counter front
  const f = BAR_Z + 0.35;
  for (
    let x = BAR_CENTER_X - L2 / 2 + 0.5;
    x < BAR_CENTER_X + L2 / 2 - 0.3;
    x += 1.0
  ) {
    kit.box("matte", "#241432", [x, 0.52, f + 0.006], [0.84, 0.68, 0.014]);
    kit.box("metal", BRASS, [x, 0.52, f + 0.016], [0.86, 0.01, 0.006]);
  }
  kit.box("matte", "#0e0614", [BAR_CENTER_X, 0.05, f - 0.03], [L2, 0.1, 0.1]);
  kit.mat(
    TOP,
    BOX,
    [BAR_CENTER_X, 1.045, BAR_Z + 0.04],
    [L2 + 0.14, 0.05, 0.84],
  );
  kit.cyl("metal", BRASS, [BAR_CENTER_X, 0.2, f + 0.2], 0.05, L2 - 0.2, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (let i = 0; i <= 4; i++) {
    const x = BAR_CENTER_X - L2 / 2 + 0.4 + (i * (L2 - 0.8)) / 4;
    kit.cyl("metal", BRASS, [x, 0.1, f + 0.2], 0.03, 0.2);
    kit.box("metal", BRASS, [x, 0.01, f + 0.2], [0.1, 0.01, 0.1]);
  }
  // back bar: a low lacquer cabinet and three antique-mirror panels
  const bx0 = BAR_CENTER_X - L2 / 2;
  kit.box(
    "gloss",
    "#1b0f24",
    [BAR_CENTER_X, 0.5, BACK_Z + 0.22],
    [L2, 1, 0.36],
  );
  kit.mat(
    TOP,
    BOX,
    [BAR_CENTER_X, 1.025, BACK_Z + 0.22],
    [L2 + 0.1, 0.05, 0.42],
  );
  const MIRROR_PLANE = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 3; i++)
    kit.mat(
      MIRROR,
      MIRROR_PLANE,
      [bx0 + (i + 0.5) * (L2 / 3), 2.1, BACK_Z + 0.012],
      [L2 / 3 - 0.04, 2.1, 1],
    );
  for (let i = 0; i <= 3; i++)
    kit.box(
      "metal",
      BRASS,
      [bx0 + (i * L2) / 3, 2.1, BACK_Z + 0.02],
      [0.05, 2.1, 0.03],
    );
  for (const y of SHELVES) {
    kit.mat(
      GLASS,
      BOX,
      [BAR_CENTER_X, y - 0.02, BACK_Z + 0.3],
      [L2, 0.025, 0.28],
    );
    ledStrip(
      kit,
      [BAR_CENTER_X, y - 0.045, BACK_Z + 0.4],
      [L2 - 0.1, 0.012, 0.012],
    );
  }
  for (let i = 0; i <= 3; i++)
    kit.box(
      "matte",
      "#170a20",
      [bx0 + 0.03 + (i * (L2 - 0.06)) / 3, 2.05, BACK_Z + 0.3],
      [0.05, 2.1, 0.28],
    );
  // the brass nameplate on the cornice over the mirror
  kit.box(
    "matte",
    "#170a20",
    [BAR_CENTER_X, 3.2, BACK_Z + 0.16],
    [L2 + 0.3, 0.32, 0.3],
  );
  kit.mat(
    sign("vh-plaque", 256, 40, (ctx, w, h) => {
      ctx.fillStyle = "#9a7a3c";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#6a4f20";
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.fillStyle = "#3a2a10";
      ctx.textAlign = "center";
      ctx.font = `700 ${h * 0.58}px ${PRINT}`;
      ctx.fillText("THE VIOLET HOUR", w / 2, h * 0.7);
    }),
    FACE,
    [BAR_CENTER_X, 3.2, BACK_Z + 0.32],
    [1.5, 0.23, 1],
  );

  // on the bar: a candle between every pair of stools, coupes and rocks
  // glasses, leather menus, napkins, a clear block of ice in a bucket
  for (let i = 0; i < 6; i++) {
    const x = BAR_CENTER_X - 2.5 + i;
    candle(kit, [x + 0.45, 1.07, BAR_Z + 0.05], "#9a7ac0");
    napkin(kit, [x, 1.07, BAR_Z + 0.22], i * 0.4);
  }
  coupe(kit, [-4.6, 1.07, BAR_Z + 0.2], "#e8d3a0");
  coupe(kit, [-3.5, 1.07, BAR_Z + 0.26]);
  tumbler(kit, [-2.4, 1.07, BAR_Z + 0.22], "#9a5a1c");
  coupe(kit, [-1.3, 1.07, BAR_Z + 0.2], "#c46a8a");
  tumbler(kit, [-0.2, 1.07, BAR_Z + 0.24]);
  for (const x of [-4.1, -1.9, 0.0]) {
    kit.box(
      "matte",
      "#2a1410",
      [x, 1.075, BAR_Z + 0.28],
      [0.16, 0.01, 0.22],
      [0, 0.2, 0],
    );
    kit.box(
      "metal",
      BRASS,
      [x - 0.07, 1.08, BAR_Z + 0.28],
      [0.012, 0.012, 0.22],
      [0, 0.2, 0],
    );
  }
  kit.cyl("metal", "#b9bbb8", [-3.0, 1.15, BAR_Z - 0.12], 0.22, 0.18);
  kit.mat(GLASS, BOX, [-3.0, 1.27, BAR_Z - 0.12], [0.12, 0.12, 0.12]);
  // pendants: two small glass globes over the bar's ends
  for (const x of [-4.4, -0.2]) {
    kit.cyl("matte", "#141211", [x, HEIGHT - 0.55, BAR_Z + 0.1], 0.012, 1.1);
    kit.sphere(
      "glow",
      new THREE.Color("#ffb86a").multiplyScalar(2.2),
      [x, HEIGHT - 1.2, BAR_Z + 0.1],
      [0.2, 0.2, 0.2],
    );
    kit.cyl("metal", BRASS, [x, HEIGHT - 1.08, BAR_Z + 0.1], 0.05, 0.05);
  }

  // ---- west wall: the banquette corner and the coat rail ----
  banquette(kit, "W", WALL_X, 2.2, 5.0, "#2e1038");
  // the round corner table: a marble top on a brass pedestal, candles
  const [tx, tz] = [CORNER_TABLE.x, CORNER_TABLE.z];
  kit.mat(
    SIDE_TABLE,
    new THREE.CylinderGeometry(0.5, 0.5, 1, 24),
    [tx, 0.74, tz],
    [0.62, 0.035, 0.62],
  );
  kit.cyl("metal", BRASS, [tx, 0.37, tz], 0.06, 0.72);
  kit.cyl("metal", BRASS, [tx, 0.015, tz], 0.38, 0.03);
  candle(kit, [tx, 0.76, tz], "#9a7ac0");
  coupe(kit, [tx + 0.14, 0.76, tz + 0.06], "#e8d3a0");
  tumbler(kit, [tx - 0.15, 0.76, tz - 0.07], "#9a5a1c");
  // a rail of brass hooks with six coats hung on it
  const rz = [-0.6, 1.4] as const;
  kit.box(
    "matte",
    "#170a20",
    onWall("W", (rz[0] + rz[1]) / 2, 1.78, 0.05),
    sized("W", 2.0, 0.08, 0.04),
  );
  kit.box(
    "metal",
    BRASS,
    onWall("W", (rz[0] + rz[1]) / 2, 1.74, 0.08),
    sized("W", 2.0, 0.02, 0.05),
  );
  const coats = [
    "#2a2a34",
    "#4a3a2a",
    "#1c1c20",
    "#5a2a34",
    "#2a3a3a",
    "#38322c",
  ];
  coats.forEach((c, i) => {
    const a = rz[0] + 0.2 + i * 0.32;
    kit.box(
      "matte",
      c,
      onWall("W", a, 1.25, 0.13),
      sized("W", 0.34, 0.95, 0.16),
    );
  });
  // gig bills pinned here; the one neon (the pun) is placed in Decor.tsx
  poster(
    kit.batch,
    { x: -WALL_X + 0.06, y: 2.0, z: -2.6, ry: WALL_YAW.W },
    4,
    0.6,
    0.85,
  );
  poster(
    kit.batch,
    { x: -WALL_X + 0.06, y: 1.9, z: -1.7, ry: WALL_YAW.W },
    6,
    0.5,
    0.7,
  );

  // ---- east wall: mirrored bays, the console and its lamp, the nook ----
  for (const a of [-4, -2, 2])
    kit.mat(
      MIRROR,
      MIRROR_PLANE,
      onWall("E", a, 1.95, 0.012),
      [1.4, 1.9, 1],
      [0, WALL_YAW.E, 0],
    );
  for (const a of [-4, -2, 2])
    for (const [da, dy, w, h] of [
      [0, 0.97, 1.5, 0.06],
      [0, -0.97, 1.5, 0.06],
      [-0.72, 0, 0.06, 1.9],
      [0.72, 0, 0.06, 1.9],
    ] as const)
      kit.box(
        "metal",
        BRASS,
        onWall("E", a + da, 1.95 + dy, 0.02),
        sized("E", w, h, 0.03),
      );
  // a rug under the nook and a low round table
  kit.mat(OAK_RUG, BOX, [NOOK.x - 0.3, 0.007, NOOK.z], [3.2, 0.012, 3.0]);
  kit.cyl("gloss", "#1b0f24", [NOOK.x, 0.42, NOOK.z], 0.62, 0.04);
  kit.cyl("metal", BRASS, [NOOK.x, 0.2, NOOK.z], 0.05, 0.4);
  kit.cyl("metal", BRASS, [NOOK.x, 0.012, NOOK.z], 0.34, 0.025);
  candle(kit, [NOOK.x, 0.44, NOOK.z], "#9a7ac0");
  coupe(kit, [NOOK.x + 0.13, 0.44, NOOK.z + 0.08], "#c46a8a");
  coupe(kit, [NOOK.x - 0.12, 0.44, NOOK.z - 0.1], "#e8d3a0");
  // the host stand by the door: a lacquer lectern with a brass top and a lamp
  kit.box("gloss", "#1b0f24", [1.4, 0.55, 5.45], [0.5, 1.1, 0.4]);
  kit.box("metal", BRASS, [1.4, 1.115, 5.45], [0.54, 0.03, 0.44]);
  kit.cyl("metal", BRASS, [1.4, 1.17, 5.4], 0.06, 0.1);
  kit.cyl(
    "glow",
    new THREE.Color("#ffb86a").multiplyScalar(1.8),
    [1.4, 1.28, 5.4],
    0.13,
    0.14,
  );
  kit.mat(
    sign("vh-rules", 128, 96, (ctx, w, h) => {
      ctx.fillStyle = "#e9e1cc";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#2a2018";
      ctx.textAlign = "center";
      ctx.font = `700 ${h * 0.2}px ${HAND}`;
      ctx.fillText("house rules", w / 2, h * 0.22);
      ctx.font = `500 ${h * 0.15}px ${HAND}`;
      [
        "be kind",
        "no photos",
        "ask before you flirt",
        "tip your bartender",
      ].forEach((l, i) => ctx.fillText(l, w / 2, h * 0.43 + i * h * 0.19));
    }),
    FACE,
    [1.4, 0.78, 5.66],
    [0.34, 0.26, 1],
    [0, 0, 0], // faces +z, toward arrivals (PI faced into the lectern)
  );

  // sconces on the pilasters, a lit exit over the restroom door
  const bulb = new THREE.Color("#ffb06a").multiplyScalar(2.2);
  for (const a of [1, 3]) sconce(kit, onWall("N", a, 2.0, 0.1), 0, bulb);
  for (const a of [-3, 3])
    sconce(kit, onWall("W", a, 2.0, 0.1), WALL_YAW.W, bulb);
  for (const a of [-3, -1, 1, 3])
    sconce(kit, onWall("E", a, 2.0, 0.1), WALL_YAW.E, bulb);
  exitSign(kit, onWall("N", 4.0, 2.75, 0.06), 0);
  // the restroom door, north wall at the east end
  kit.box(
    "matte",
    "#120818",
    onWall("N", 4.0, 1.04, 0.05),
    sized("N", 1.0, 2.1, 0.1),
  );
  kit.mat(
    WAINSCOT,
    BOX,
    onWall("N", 4.0, 1.04, 0.08),
    sized("N", 0.86, 2.0, 0.04),
  );
  kit.box(
    "metal",
    BRASS,
    onWall("N", 3.7, 1.0, 0.11),
    sized("N", 0.03, 0.18, 0.03),
  );
  kit.mat(
    sign("vh-restroom", 128, 48, (ctx, w, h) => {
      ctx.fillStyle = "#9a7a3c";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#2a1c08";
      ctx.textAlign = "center";
      ctx.font = `700 ${h * 0.5}px ${PRINT}`;
      ctx.fillText("restrooms", w / 2, h * 0.68);
    }),
    FACE,
    onWall("N", 4.0, 2.35, 0.08),
    [0.5, 0.19, 1],
  );

  // a table lamp on the console, and the two flags pinned over the nook
  kit.cyl("metal", BRASS, [WALL_X - 0.3, 0.9, -1.55], 0.1, 0.12);
  kit.cyl(
    "glow",
    new THREE.Color("#ffb06a").multiplyScalar(1.8),
    [WALL_X - 0.3, 1.05, -1.55],
    0.2,
    0.2,
  );
  flag(kit, "vh-pride", PRIDE, -0.45);
  flag(kit, "vh-sunset", SUNSET, 0.45);
}

/** Flag stripe colors, top to bottom (sRGB hex): the rainbow pride flag and the lesbian pride flag. */
const PRIDE = [
  "#e40303",
  "#ff8c00",
  "#ffed00",
  "#008026",
  "#24408e",
  "#732982",
];
const SUNSET = [
  "#d52d00",
  "#ef7627",
  "#ff9a56",
  "#e8e0e8",
  "#d162a4",
  "#b55690",
  "#a30262",
];

/** A cloth flag pinned flat to the east wall at `a` (z, meters; 0.7 x 1.0 m, centered 2.3 m up), in horizontal stripes. */
function flag(kit: Kit, key: string, stripes: readonly string[], a: number) {
  kit.mat(
    sign(key, 64, 96, (ctx, w, h) => {
      const band = h / stripes.length;
      stripes.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(0, i * band, w, band + 1);
      });
    }),
    FACE,
    onWall("E", a, 2.3, 0.03),
    [0.7, 1.0, 1],
    [0, WALL_YAW.E, 0],
  );
}
