// Lune Tasting Room on Park Avenue, built after a Greenwich Village chef's
// tasting room: a dim 3.4 m room of warm-gray plaster over oak paneling on a
// herringbone floor, bare oak tables for two set with charger plates, linen,
// stemware, a candle and one flower under recessed spots, a baby grand under
// a brass chandelier and a crescent moon, a glass wine wall down the west
// side, and the chef's pass at the back: a long oak counter under heat lamps
// with the open kitchen lit beyond its window. The wine wall's bottles exist
// only behind ADULT_OK (src/client/adult.ts); the all-ages room shows
// glassware, ceramics and preserves in their place. Margot at the pass brings
// the courses: each tap hands over the next one. Throws at render if the venue
// is missing from FOOD_VENUES.

import { type JSX, Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FOOD_VENUES } from "../../../game/food/venues.ts";
import type { Look } from "../../../game/avatar/look.ts";
import {
  BOUNDS,
  CHAIR_HEIGHT,
  CHAIRS,
  DATE_TABLE,
  PASS,
  PIANIST,
  PIANO,
  SERVER,
  TABLE_HALF,
  TABLES,
} from "../../../game/venues/nightlife/lune.ts";
import { Doll } from "../../avatar/Doll.tsx";
import { ADULT_OK } from "../../adult.ts";
import { surface } from "../../city/worldTexture.ts";
import { holdItem } from "../../food/store.ts";
import { FoodSet } from "../shops/food/real/FoodSet.tsx";
import {
  BOX,
  CONE,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  SPHERE,
  contactShadows,
  disposeGroup,
  seeded,
  sign,
} from "../shops/food/real/kit.ts";
import { drawExit } from "../shops/food/wave2/signs.ts";
import { DISC_DOWN } from "../shops/food/wave2/fixtures.ts";
import { Hall, type HallSpec } from "../shops/food/wave3/Hall.tsx";
import { ModelSet } from "../shops/food/wave3/ModelSet.tsx";
import type { PickHandler } from "../shared/Floor.tsx";
import { GOLD, canvasTex } from "../shared/materials.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { ImagePiece } from "../shared/ImagePiece.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { settingOffsets } from "./lune/placeSetting.ts";

// The venue's menu (the courses Margot hands over); looked up once at module
// load and checked when the room renders.
const VENUE = FOOD_VENUES.find((v) => v.id === "tasting-room-lune");
// Walkable bounds in meters: x0/x1 west/east, z0 north (back wall, kitchen
// side), z1 south (the open front toward the camera and the door).
const { x0, x1, z0, z1 } = BOUNDS;
/** Ceiling height in meters. */
const H = 3.4;
/** The pass counter's top, and the kitchen window's sill and head. */
const PASS_TOP = 1.02;
const SILL = 1.05;
const HEAD = 2.45;
/** The kitchen behind the pass (north of the back wall): z of its far wall, meters. */
const KITCHEN_Z = -8.2;

// The shared <Hall> shell: floor, walls, ceiling, fill light and two point
// lights (the table spots and the pass heat lamps). `open.north` skips Hall's
// own back wall because buildKit builds that wall in pieces around the kitchen
// window.
const SHELL: HallSpec = {
  room: "lune",
  bounds: BOUNDS,
  height: H,
  // herringbone oak, dark and waxed
  floor: {
    id: "herringbone_parquet",
    scale: 0.6,
    color: "#7a5a42",
    roughness: 0.65,
  },
  // warm-gray plaster over oak paneling with a cap rail
  wall: { id: "white_stucco", scale: 0.5, color: "#968b7e" },
  wainscot: {
    id: "oak_wood_planks",
    scale: 1,
    color: "#6a4630",
    height: 1.0,
  },
  base: "#1c1612",
  ceiling: { kind: "plaster", color: "#5a544c" },
  // a low amber bounce, nearly dark overhead
  fill: { sky: "#e8c9a0", ground: "#4a3828", intensity: 0.3 },
  lights: [
    // the spots on the tables and the candles, about 2400 K
    { position: [0, 2.8, -0.4], color: "#ffa95c", intensity: 7, distance: 11 },
    // the heat lamps at the pass
    { position: [4.2, 2.1, -3.8], color: "#ffd2a0", intensity: 3, distance: 5 },
  ],
  background: "#07060a",
  hdri: 0.1,
  portal: "#fff2c8",
  open: { north: true },
};

const OAK = surface("oak_wood_planks", {
  scale: 1.2,
  color: "#a9794e",
  roughness: 0.45,
});
const WALL = surface("white_stucco", {
  scale: 0.5,
  color: "#968b7e",
  roughness: 0.92,
});
const PANEL = surface("oak_wood_planks", {
  scale: 1,
  color: "#6a4630",
  roughness: 0.45,
});
const STEEL_TILE = surface("subway_tiles", {
  scale: 2.4,
  color: "#d8d6d0",
  roughness: 0.3,
});
const KITCHEN_FLOOR = surface("slate_floor", {
  scale: 0.8,
  color: "#8a8a8a",
  roughness: 0.6,
});

/** The crescent moon over the piano: a pale disc with a bite taken out,
 * drawn on transparent canvas and unlit (HDR color) so it glows in the dark
 * room. Built lazily on first call and shared by every Lune mount. */
const MOON = (() => {
  let m: THREE.MeshBasicMaterial | undefined;
  return () =>
    (m ??= new THREE.MeshBasicMaterial({
      map: canvasTex(256, 256, (ctx) => {
        ctx.clearRect(0, 0, 256, 256);
        ctx.fillStyle = "#fff0c8";
        ctx.beginPath();
        ctx.arc(128, 128, 110, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "destination-out";
        ctx.beginPath();
        ctx.arc(170, 112, 98, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
      }),
      color: new THREE.Color(1.5, 1.4, 1.1),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }));
})();

/** The brass door plaque: engraved dark letters on a brushed-brass plate. */
function drawPlaque(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#c9a24a");
  g.addColorStop(0.5, "#e0c070");
  g.addColorStop(1, "#b8923c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(60,40,10,0.6)";
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.fillStyle = "#3a2810";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `italic 700 ${h * 0.34}px Georgia, 'Times New Roman', serif`;
  ctx.fillText("Lune", w / 2, h * 0.3);
  ctx.font = `600 ${h * 0.11}px ${PRINT}`;
  ctx.fillText("TASTING MENU", w / 2, h * 0.58);
  ctx.font = `500 ${h * 0.09}px ${PRINT}`;
  ctx.fillText("Seatings by reservation", w / 2, h * 0.76);
}

/** The reservation book's open page, in a host's handwriting. */
function drawBook(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f2ecdc";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(80,60,40,0.5)";
  ctx.fillRect(w / 2 - 1, 0, 2, h);
  ctx.fillStyle = "#2a2a3a";
  ctx.font = `600 ${h * 0.08}px ${HAND}`;
  ctx.textAlign = "left";
  [
    "6:30  Okafor, 2",
    "6:45  Vance, 4",
    "7:00  Moreau, 2",
    "7:15  Ito, 2",
    "8:00  Brandt, 3",
  ].forEach((t, i) => ctx.fillText(t, 8, h * (0.16 + i * 0.16), w / 2 - 14));
  [
    "8:15  Hart, 2",
    "8:30  Quinn, 2",
    "8:45  Reyes, 6",
    "9:00  Lund, 2",
  ].forEach((t, i) =>
    ctx.fillText(t, w / 2 + 8, h * (0.16 + i * 0.16), w / 2 - 14),
  );
}

/** The baby grand's case outline in plan: x across the keyboard, `u` from the
 * keyboard front toward the tail; straight on the left, bowed on the right. */
function pianoShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-0.72, 0);
  s.lineTo(0.72, 0);
  s.lineTo(0.72, 0.4);
  s.bezierCurveTo(0.72, 0.85, 0.5, 1.28, -0.1, 1.34);
  s.lineTo(-0.72, 1.34);
  s.closePath();
  return s;
}

/** A solid of the piano outline, `h` thick, its base at y 0 and its keyboard
 * edge at z 0, the tail running toward -z. */
function pianoSolid(h: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(pianoShape(), {
    depth: h,
    bevelEnabled: false,
  });
  // shape y becomes -z, the extrusion becomes +y
  g.rotateX(-Math.PI / 2);
  return g;
}

/**
 * The static room, merged per material: back wall around the kitchen window,
 * recessed spots, sconces, tables with place settings, the baby grand, the
 * pass, the open kitchen, the wine wall, the host's console and the door
 * signs. `adult` swaps the wine wall's bottles for plates, stemware and jars
 * of preserves, so the all-ages room never shows alcohol. Everything is
 * non-pickable (raycast disabled), so clicks fall through to the floor.
 */
function buildKit(adult: boolean): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(17);
  const W = x1 - x0;
  const CX = 0; // the room's center line

  // the back wall in pieces around the kitchen window: plaster and oak panel
  // left of it and at its right end, a sill under it and a head over it
  const wallZ = z0 - 0.1;
  const winA = PASS.x0 + 0.2;
  const winB = PASS.x1 - 0.2;
  const seg = (a: number, b: number) => [(a + b) / 2, b - a] as const;
  for (const [a, b] of [
    [x0 - 0.2, winA],
    [winB, x1 + 0.2],
  ] as const) {
    const [mx, wd] = seg(a, b);
    kit.mat(WALL, BOX, [mx, H / 2, wallZ], [wd, H, 0.2]);
    kit.mat(PANEL, BOX, [mx, 0.5, z0 - 0.02], [wd, 1.0, 0.04]);
    kit.box("gloss", "#1c1612", [mx, 1.02, z0 - 0.02], [wd, 0.04, 0.07]);
  }
  const [wx, ww] = seg(winA, winB);
  kit.mat(PANEL, BOX, [wx, SILL / 2, wallZ], [ww, SILL, 0.2]);
  kit.mat(WALL, BOX, [wx, (HEAD + H) / 2, wallZ], [ww, H - HEAD, 0.2]);
  kit.box("gloss", "#c9a24a", [wx, SILL + 0.01, z0 - 0.04], [ww, 0.03, 0.16]);
  kit.box("matte", "#1c1612", [CX, 0.06, z0 - 0.015], [W, 0.12, 0.03]);

  // recessed spots over every table, the piano and the pass: a brass ring and
  // a lit disc, down-facing so the standalone camera does not see them
  const spots: [number, number][] = [
    ...TABLES.map(([tx, tz]): [number, number] => [tx, tz]),
    [0, -4.3],
    [3, -4.4],
    [5, -4.4],
  ];
  for (const [sx, sz] of spots) {
    kit.piece(
      "metal",
      DISC_DOWN,
      "#c9a24a",
      [sx, H - 0.004, sz],
      [0.22, 1, 0.22],
    );
    kit.piece(
      "glow",
      DISC_DOWN,
      "#ffd29a",
      [sx, H - 0.01, sz],
      [0.16, 1, 0.16],
    );
  }
  // brass sconces down both side walls
  for (const [sx, face] of [
    [x0 + 0.04, 1],
    [x1 - 0.04, -1],
  ] as const) {
    for (const sz of [-3, -0.4, 2.2, 4.6]) {
      if (sx < 0 && sz < 3.4 && sz > -3.2) continue; // the wine wall stands there
      kit.box("metal", "#c9a24a", [sx, 1.95, sz], [0.03, 0.2, 0.08]);
      kit.piece(
        "gloss",
        CONE,
        "#e8dcc0",
        [sx + face * 0.1, 2.02, sz],
        [0.16, 0.16, 0.16],
      );
      kit.sphere(
        "glow",
        "#ffbe7a",
        [sx + face * 0.1, 1.97, sz],
        [0.07, 0.07, 0.07],
      );
    }
  }

  // tables for two: bare oak on a brass column, two places each, a candle and
  // one flower in a bud vase
  for (const [tx, tz] of TABLES) {
    kit.mat(OAK, BOX, [tx, 0.74, tz], [TABLE_HALF * 2, 0.04, TABLE_HALF * 2]);
    kit.cyl("metal", "#c9a24a", [tx, 0.36, tz], 0.07, 0.72);
    kit.cyl("metal", "#c9a24a", [tx, 0.015, tz], 0.4, 0.03);
    for (const side of [-1, 1] as const) {
      const pz = tz + side * 0.24;
      const off = settingOffsets(side);
      // charger, plate, folded napkin, fork and knife, two glasses
      kit.cyl("matte", "#3e3a36", [tx, 0.762, pz], 0.3, 0.012);
      kit.cyl("gloss", "#efe9dc", [tx, 0.776, pz], 0.23, 0.016);
      kit.box(
        "matte",
        "#f3eee2",
        [tx + off.napkin, 0.765, pz],
        [0.1, 0.012, 0.18],
        [0, 0.06 * side, 0],
      );
      kit.box(
        "metal",
        "#cfd2d6",
        [tx + off.fork, 0.764, pz],
        [0.012, 0.004, 0.16],
      );
      kit.box(
        "metal",
        "#cfd2d6",
        [tx + off.knife, 0.764, pz],
        [0.012, 0.004, 0.17],
      );
      for (const gx of off.glasses) {
        kit.cyl(
          "gloss",
          "#dfeaec",
          [tx + gx, 0.762, pz - side * 0.13],
          0.06,
          0.006,
        );
        kit.cyl(
          "gloss",
          "#dfeaec",
          [tx + gx, 0.8, pz - side * 0.13],
          0.008,
          0.08,
        );
        kit.mat(
          GLASS,
          SPHERE,
          [tx + gx, 0.865, pz - side * 0.13],
          [0.07, 0.09, 0.07],
        );
      }
    }
    // a brass candle holder and a candle, the flame glowing
    kit.cyl("metal", "#c9a24a", [tx + 0.02, 0.77, tz], 0.07, 0.03);
    kit.cyl("matte", "#f4ecd8", [tx + 0.02, 0.83, tz], 0.04, 0.1);
    kit.piece(
      "glow",
      CONE,
      "#ffb24a",
      [tx + 0.02, 0.9, tz],
      [0.026, 0.05, 0.026],
    );
    // one flower: a ceramic bud vase, a stem and a bloom
    kit.cyl("gloss", "#ddd3c2", [tx - 0.08, 0.805, tz + 0.02], 0.045, 0.1);
    kit.cyl(
      "matte",
      "#4a6a3a",
      [tx - 0.08, 0.9, tz + 0.02],
      0.004,
      0.2,
      [0.1, 0, 0.1],
    );
    kit.sphere(
      "matte",
      "#f0d8d8",
      [tx - 0.07, 0.99, tz + 0.03],
      [0.06, 0.05, 0.06],
    );
  }
  contactShadows(kit, [
    ...TABLES.map(([tx, tz]) => [tx, tz, 2.2, 2.6] as const),
    [(PASS.x0 + PASS.x1) / 2, -4.4, PASS.x1 - PASS.x0 + 0.6, 1.8],
    [0, -4.3, 2.6, 2.2],
  ]);

  // the baby grand: a lacquered case, its lid propped open, a keyboard and
  // fallboard, music desk, three legs and the lyre
  const pz = PIANO.z1 - 0.1;
  const lacquer = "#0c0a0e";
  kit.piece("gloss", pianoSolid(0.26), lacquer, [0, 0.7, pz], [1, 1, 1]);
  const lid = pianoSolid(0.03);
  lid.translate(0.72, 0, 0);
  lid.rotateZ(0.78);
  kit.piece("gloss", lid, lacquer, [-0.72, 0.97, pz], [1, 1, 1]);
  kit.cyl("metal", "#c9a24a", [0.0, 1.1, pz - 0.7], 0.012, 0.5, [0, 0, 0.5]);
  kit.box("matte", "#f4efe2", [0, 0.725, pz - 0.07], [1.1, 0.025, 0.14]);
  kit.box("matte", "#17151a", [0, 0.742, pz - 0.1], [1.1, 0.012, 0.07]);
  kit.box("gloss", lacquer, [0, 0.78, pz - 0.18], [1.2, 0.1, 0.03]);
  kit.box("gloss", lacquer, [0, 1.0, pz - 0.2], [0.8, 0.3, 0.02], [-0.3, 0, 0]);
  for (const [lx, lz] of [
    [-0.62, pz - 0.15],
    [0.62, pz - 0.15],
    [0.05, pz - 1.15],
  ] as const) {
    kit.cyl("gloss", lacquer, [lx, 0.35, lz], 0.1, 0.7);
    kit.cyl("metal", "#c9a24a", [lx, 0.02, lz], 0.07, 0.04);
  }
  kit.box("metal", "#c9a24a", [0, 0.2, pz - 0.5], [0.3, 0.02, 0.1]);
  // the bench
  kit.box(
    "gloss",
    lacquer,
    [PIANIST[0], 0.46, PIANIST[1] + 0.1],
    [0.9, 0.1, 0.34],
  );
  for (const bx of [-0.38, 0.38])
    kit.cyl(
      "gloss",
      lacquer,
      [PIANIST[0] + bx, 0.22, PIANIST[1] + 0.1],
      0.04,
      0.44,
    );
  // the crescent moon over the piano
  kit.mat(MOON(), FACE, [0, 2.45, z0 + 0.03], [1.3, 1.3, 1]);

  // the pass: an oak counter under a brass rail of heat lamps, tickets and a
  // bell, with plated courses waiting on it
  const px = (PASS.x0 + PASS.x1) / 2;
  const pw = PASS.x1 - PASS.x0;
  kit.mat(
    PANEL,
    BOX,
    [px, 0.5, (PASS.z0 + PASS.z1) / 2],
    [pw, 1.0, PASS.z1 - PASS.z0],
  );
  kit.mat(
    OAK,
    BOX,
    [px, PASS_TOP - 0.03, (PASS.z0 + PASS.z1) / 2 + 0.06],
    [pw + 0.1, 0.06, PASS.z1 - PASS.z0 + 0.2],
  );
  kit.box("metal", "#c9a24a", [px, 0.05, PASS.z1 + 0.005], [pw, 0.1, 0.02]);
  kit.cyl("metal", "#c9a24a", [px, 2.3, -4.55], 0.03, pw - 0.2, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (const hx of [PASS.x0 + 0.5, px, PASS.x1 - 0.5]) {
    kit.cyl("metal", "#c9a24a", [hx, 2.4, -4.55], 0.012, 0.2);
    kit.piece("gloss", CONE, "#6a3a22", [hx, 2.2, -4.55], [0.26, 0.14, 0.26]);
    kit.piece("glow", DISC_DOWN, "#ff9a4a", [hx, 2.13, -4.55], [0.2, 1, 0.2]);
  }
  for (let i = 0; i < 4; i++)
    kit.box(
      "matte",
      "#f4efe0",
      [PASS.x0 + 0.5 + i * 0.2, 2.18, -4.48],
      [0.08, 0.14, 0.004],
    );
  kit.cyl(
    "metal",
    "#c9a24a",
    [PASS.x1 - 0.5, PASS_TOP + 0.015, -4.2],
    0.08,
    0.03,
  );
  kit.sphere(
    "metal",
    "#c9a24a",
    [PASS.x1 - 0.5, PASS_TOP + 0.04, -4.2],
    [0.07, 0.04, 0.07],
  );
  for (const ax of [3.2, 3.9]) {
    kit.cyl("gloss", "#efe9dc", [ax, PASS_TOP + 0.01, -4.3], 0.26, 0.02);
    kit.cyl("matte", "#c8873a", [ax, PASS_TOP + 0.03, -4.3], 0.07, 0.03);
    kit.cyl(
      "matte",
      "#4a6a3a",
      [ax + 0.05, PASS_TOP + 0.05, -4.28],
      0.03,
      0.02,
    );
  }

  // the open kitchen beyond the window: slate floor, stainless walls and a
  // lit ceiling, steel shelves of plates, hanging pans, a range under a hood
  // and the prep table where the chef plates
  const kx0 = PASS.x0 - 0.1;
  const kx1 = PASS.x1 + 0.1;
  const kd = z0 - KITCHEN_Z - 0.2;
  const kz = (z0 - 0.2 + KITCHEN_Z) / 2;
  kit.mat(
    KITCHEN_FLOOR,
    BOX,
    [(kx0 + kx1) / 2, -0.02, kz],
    [kx1 - kx0, 0.04, kd],
  );
  kit.mat(
    STEEL_TILE,
    BOX,
    [(kx0 + kx1) / 2, 1.5, KITCHEN_Z],
    [kx1 - kx0, 3.0, 0.1],
  );
  kit.box("metal", "#b8bcc0", [kx0, 1.5, kz], [0.1, 3.0, kd]);
  kit.box("metal", "#b8bcc0", [kx1, 1.5, kz], [0.1, 3.0, kd]);
  kit.piece(
    "metal",
    DOWN,
    "#dcdfe2",
    [(kx0 + kx1) / 2, 3.0, kz],
    [kx1 - kx0, 1, kd],
  );
  kit.piece(
    "glow",
    DOWN,
    "#eef3ff",
    [(kx0 + kx1) / 2, 2.995, kz + 0.2],
    [kx1 - kx0 - 0.6, 1, 0.3],
  );
  // shelves along the back wall with stacks of plates and bowls
  for (const sy of [1.3, 1.8]) {
    kit.box(
      "metal",
      "#cfd2d6",
      [px, sy, KITCHEN_Z + 0.2],
      [pw - 0.4, 0.03, 0.34],
    );
    for (let x = kx0 + 0.6; x < kx1 - 0.5; x += 0.34)
      for (let i = 0; i < 5; i++)
        kit.cyl(
          "gloss",
          "#efe9dc",
          [x, sy + 0.03 + i * 0.025, KITCHEN_Z + 0.2],
          0.24,
          0.02,
        );
  }
  // range and hood on the east side, a steel prep table in the kitchen just behind the pass
  kit.box("metal", "#a8adb2", [5.2, 0.45, KITCHEN_Z + 0.6], [1.4, 0.9, 0.8]);
  for (const bx of [4.8, 5.2, 5.6])
    kit.cyl("glow", "#5aa8ff", [bx, 0.91, KITCHEN_Z + 0.6], 0.14, 0.01);
  kit.box("metal", "#b8bcc0", [5.2, 2.2, KITCHEN_Z + 0.5], [1.5, 0.5, 0.7]);
  kit.box("metal", "#b8bcc0", [5.2, 2.85, KITCHEN_Z + 0.4], [0.5, 0.8, 0.4]);
  kit.box("metal", "#c4c8cc", [4.2, 0.46, -6.1], [2.6, 0.04, 0.8]);
  kit.box("metal", "#a8adb2", [4.2, 0.22, -6.1], [2.5, 0.44, 0.7]);
  for (let i = 0; i < 6; i++)
    kit.cyl("gloss", "#efe9dc", [3.2 + i * 0.4, 0.49, -6.0], 0.24, 0.02);

  // the wine wall down the west side: an oak frame, a glass front, lit
  // shelves; bottles lying in the racks (adult), else glassware and ceramics
  const wxp = x0 + 0.17;
  kit.mat(PANEL, BOX, [x0 + 0.03, 1.45, 0.1], [0.06, 2.9, 6.9]);
  kit.mat(PANEL, BOX, [x0 + 0.17, 2.95, 0.1], [0.34, 0.1, 6.9]);
  for (let i = 0; i < 7; i++) {
    const sy = 0.35 + i * 0.4;
    kit.mat(PANEL, BOX, [wxp, sy, 0.1], [0.32, 0.03, 6.8]);
    kit.box(
      "glow",
      "#ffb86a",
      [wxp + 0.1, sy + 0.025, 0.1],
      [0.02, 0.008, 6.7],
    );
    for (let z = -3.1; z < 3.3; z += adult ? 0.3 : 0.5) {
      if (adult) {
        const col =
          ["#1f3a24", "#2a1d14", "#2b4a30", "#17261a", "#d8d4b0"][
            Math.floor(rnd() * 5)
          ] ?? "#1f3a24";
        kit.cyl("gloss", col, [wxp, sy + 0.05, z], 0.075, 0.3, [
          0,
          0,
          Math.PI / 2,
        ]);
        kit.cyl("gloss", "#c8b878", [wxp + 0.15, sy + 0.05, z], 0.05, 0.01, [
          0,
          0,
          Math.PI / 2,
        ]);
      } else if (rnd() < 0.4) {
        // a stack of plates
        for (let k = 0; k < 4; k++)
          kit.cyl(
            "gloss",
            "#e6dfd0",
            [wxp, sy + 0.025 + k * 0.025, z],
            0.2,
            0.02,
          );
      } else if (rnd() < 0.7) {
        // stemware in a row
        for (const dz of [-0.1, 0.1]) {
          kit.cyl("gloss", "#dfeaec", [wxp, sy + 0.035, z + dz], 0.05, 0.004);
          kit.cyl("gloss", "#dfeaec", [wxp, sy + 0.08, z + dz], 0.008, 0.08);
          kit.mat(GLASS, SPHERE, [wxp, sy + 0.14, z + dz], [0.06, 0.08, 0.06]);
        }
      } else {
        // a jar of preserves with a paper label
        kit.cyl(
          "gloss",
          ["#9a3a2a", "#c8873a", "#6a8a3a"][Math.floor(rnd() * 3)] ?? "#9a3a2a",
          [wxp, sy + 0.09, z],
          0.1,
          0.16,
        );
        kit.cyl("metal", "#c9a24a", [wxp, sy + 0.18, z], 0.105, 0.02);
        kit.box(
          "matte",
          "#f0ead8",
          [wxp + 0.052, sy + 0.09, z],
          [0.002, 0.07, 0.07],
        );
      }
    }
  }
  kit.mat(GLASS, BOX, [x0 + 0.36, 1.5, 0.1], [0.01, 2.8, 6.8]);

  // the host's console by the door: a reservation book, a lamp and flowers
  kit.mat(PANEL, BOX, [x0 + 0.25, 0.45, 4.55], [0.4, 0.9, 1.3]);
  kit.mat(OAK, BOX, [x0 + 0.25, 0.92, 4.55], [0.46, 0.04, 1.36]);
  kit.box(
    "matte",
    "#3a2418",
    [x0 + 0.27, 0.96, 4.3],
    [0.34, 0.03, 0.46],
    [0, 0.1, 0],
  );
  kit.mat(
    sign("lune-book", 128, 96, drawBook),
    FACE,
    [x0 + 0.27, 0.978, 4.3],
    [0.3, 0.2, 1],
    [-Math.PI / 2, 0, 0],
  );
  kit.cyl("metal", "#c9a24a", [x0 + 0.2, 1.1, 4.95], 0.02, 0.3);
  kit.piece("gloss", CONE, "#e8dcc0", [x0 + 0.2, 1.3, 4.95], [0.2, 0.16, 0.2]);

  // plaque by the door, the exit light
  kit.mat(
    sign("lune-plaque", 192, 112, drawPlaque),
    FACE,
    [x1 - 0.012, 1.45, 4.4],
    [0.3, 0.18, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("lune-exit", 96, 48, drawExit, 1.2),
    FACE,
    [x1 - 0.02, 2.75, 5.0],
    [0.36, 0.18, 1],
    [0, -Math.PI / 2, 0],
  );

  const group = kit.build();
  // decor only: never block floor picks
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

// Margot's look; the pianist, chef and date reuse it with their own overrides.
const SERVER_LOOK: Look = {
  skin: "#633c29",
  hairStyle: "sleek-bob",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#141018",
  shadow: "#8a5a3c",
};
const PIANIST_LOOK: Look = {
  ...SERVER_LOOK,
  skin: "#f3d4c4",
  hairStyle: "waves",
  hairColor: "#b77a3e",
  outfit: "sequin-slip",
  outfitColor: "#e8e2ff",
};
/** The chef at the pass, in whites, plating. */
const CHEF_LOOK: Look = {
  ...SERVER_LOOK,
  skin: "#c48d68",
  hairStyle: "top-knot",
  outfit: "blouse",
  outfitColor: "#f4f1ea",
};
/** The date already under way at one table: two women leaning in. */
const DATE_LOOKS: readonly Look[] = [
  {
    ...SERVER_LOOK,
    skin: "#c48d68",
    hairStyle: "coils",
    outfit: "corset-maxi",
    outfitColor: "#6a1a2a",
  },
  {
    ...SERVER_LOOK,
    skin: "#e6b48e",
    hairStyle: "waves",
    hairColor: "#1b1014",
    outfit: "sundress",
    outfitColor: "#f2e6c8",
  },
];

/**
 * Lune Tasting Room on Park Avenue: warm-gray plaster over oak, bare oak
 * tables for two set by candlelight, a baby grand under a crescent moon, a
 * glass wine wall and the chef's pass with the kitchen lit behind it. Take
 * any free chair; one table is already on a date. Margot brings the courses.
 */
export function Lune({ onPick }: { onPick: PickHandler }): JSX.Element {
  const group = useMemo(() => buildKit(ADULT_OK), []);
  useEffect(() => () => disposeGroup(group), [group]);
  if (!VENUE) throw new Error("Lune is missing from the venues");
  const venue = VENUE;
  // each tap brings the next course
  const course = useRef(0);
  const chairs = useMemo(
    () =>
      CHAIRS.map(
        ({ at, facing }) =>
          [at[0], 0, at[1], at[1] < facing[1] ? 0 : Math.PI] as const,
      ),
    [],
  );
  return (
    <Hall spec={SHELL} onPick={onPick}>
      <primitive object={group} />
      <FoodSet
        model="painted_wooden_chair_01"
        width={0.46}
        depth={0.46}
        height={0.88}
        paint="#2a1a12"
        at={chairs}
      />
      <ModelSet
        folder="nightlife"
        model="Chandelier_02"
        width={1.1}
        depth={1.1}
        height={0.9}
        at={[[0, H - 1.0, -0.6, 0]]}
      />
      <ModelSet
        model="brass_pan_01"
        width={0.2}
        depth={0.05}
        height={0.45}
        at={[3.4, 3.9, 4.4, 5.0].map(
          (x) => [x, 1.95, KITCHEN_Z + 0.1, 0] as const,
        )}
      />
      <ModelSet
        folder="shops"
        model="ceramic_vase_01"
        width={0.2}
        depth={0.2}
        height={0.34}
        at={[
          [x0 + 0.3, 0.94, 4.1, 0],
          [4.9, PASS_TOP, -4.3, 0],
        ]}
      />
      <FoodSet
        model="potted_plant_04"
        width={0.5}
        depth={0.5}
        height={1.1}
        at={[
          [x1 - 0.5, 0, z1 - 0.5, 0],
          [-1.6, 0, -4.5, 0.5],
        ]}
      />
      <AssetBoundary>
        <Suspense fallback={null}>
          <ImagePiece
            art="sap-jazz-duet"
            at={[-4.9, 1.95, z0 + 0.04]}
            ry={0}
            maxW={1.0}
            maxH={1.3}
            frame={GOLD}
          />
          <ImagePiece
            art="sap-rainy-window"
            at={[-3.3, 1.95, z0 + 0.04]}
            ry={0}
            maxW={1.0}
            maxH={1.3}
            frame={GOLD}
          />
          <ImagePiece
            art="sap-cafe"
            at={[x1 - 0.04, 1.95, -1.0]}
            ry={-Math.PI / 2}
            maxW={1.0}
            maxH={1.3}
            frame={GOLD}
          />
        </Suspense>
      </AssetBoundary>
      <TalkingNpc
        name="Margot"
        role="server"
        look={SERVER_LOOK}
        mood="idle"
        at={[SERVER[0], 0, SERVER[1]]}
        rot={-0.4}
        seed={621}
        greet
        situation="action-ordering"
        context={{ venue: "lune", neighborhood: "uptown" }}
        // each tap hands over the next course from the venue's menu, cycling
        onTap={() => holdItem(venue.menu[course.current++ % venue.menu.length])}
      />
      {/* the chef in the open kitchen, plating at the prep table */}
      <group position={[4.2, 0, -6.95]}>
        <Doll look={CHEF_LOOK} mood="idle" seed={624} />
      </group>
      {/* the pianist at the keys */}
      <group position={[PIANIST[0], 0, PIANIST[1] + 0.1]} rotation-y={Math.PI}>
        <Doll look={PIANIST_LOOK} mood="sit" hold="sit-at-table" seed={622} />
      </group>
      {/* the date already under way at table DATE_TABLE (east aisle, front) */}
      {CHAIRS.filter((c) => c.table === DATE_TABLE).map((c, i) => (
        <group
          key={i}
          position={[c.at[0], CHAIR_HEIGHT - 0.48, c.at[1]]}
          rotation-y={Math.atan2(c.facing[0] - c.at[0], c.facing[1] - c.at[1])}
        >
          <Doll
            look={DATE_LOOKS[i % DATE_LOOKS.length] ?? SERVER_LOOK}
            mood="sit"
            hold={i ? "sit-chatting" : "sit-at-table"}
            seed={623 + i}
          />
        </group>
      ))}
    </Hall>
  );
}
