// The Skate-Up Drive-In Diner, built after a Jersey diner crossed with a rink: a
// 3.2 m room under a brushed-steel panel ceiling and neon tube, on a
// black-and-white checkerboard of floor tile, with an eight-meter counter of
// red vinyl and chrome (eight stools), cream formica, a stainless back bar of
// milkshake glasses and lit menu boards, high-backed red booths with their
// tabletop jukebox selectors, an arch-top jukebox in the corner, a rack of
// roller skates on pegs, and the carhop side: a picture window and a pickup
// hatch in the east wall onto a parking lot with painted stalls, two parked
// cars, order posts with menus and a tray hung on a driver's window. Servers
// glide the loop on skates; tap the cook at the pass to order. Throws at
// render if the venue is missing from FOOD_VENUES. The layout (floor, counter,
// stools, booths, jukebox, cook, skater loop) is src/game/venues/dining/
// skateDiner.ts; the shell and lights come from the shared big-lot `Hall`
// (food/wave3/Hall.tsx). Part of the shops rooms (see ./README.md). Axes: +x
// east (the open carhop wall and the lot beyond it), +z south (the door), -z
// north (the counter and back bar).

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import { windowSky } from "../../../game/city/weather/daylight.ts";
import { carById } from "../../../game/driving/roster.ts";
import { FOOD_VENUES } from "../../../game/food/venues.ts";
import type { MinigameId } from "../../../game/hotspots.ts";
import type { Look } from "../../../game/avatar/look.ts";
import {
  BOOTHS,
  COOK,
  COUNTER,
  FLOOR_BOUNDS,
  JUKEBOX,
  LOOP,
  STOOLS,
} from "../../../game/venues/dining/skateDiner.ts";
import { Doll } from "../../avatar/Doll.tsx";
import { useDaylight, useServiceStatus } from "../../city/weather/daylight.ts";
import { surface } from "../../city/worldTexture.ts";
import { holdItem } from "../../food/store.ts";
import { useReducedMotion } from "../../motion.ts";
import { FoodSet } from "./food/real/FoodSet.tsx";
import {
  BOX,
  CYL,
  DOWN,
  FACE,
  GLASS,
  Kit,
  PRINT,
  bottle,
  contactShadows,
  disposeGroup,
  napkinBox,
  seeded,
  sign,
} from "./food/real/kit.ts";
import { pendant } from "./food/wave2/fixtures.ts";
import { drawExit } from "./food/wave2/signs.ts";
import { PRINTED, drawBoard, drawNotice } from "./food/wave3/boards.ts";
import { Hall, type HallSpec } from "./food/wave3/Hall.tsx";
import { ModelSet } from "./food/wave3/ModelSet.tsx";
import type { PickHandler } from "../shared/Floor.tsx";
import { canvasTex } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { TriviaHost } from "../shared/TriviaHost.tsx";
import { CarMesh } from "../activities/speedway/CarMesh.tsx";

const VENUE = FOOD_VENUES.find((v) => v.id === "drive-in-skate-diner");
const { x0, x1, z0, z1 } = FLOOR_BOUNDS;
/** Floor to ceiling, in meters. */
const H = 3.2;
/** Signature colors: cherry red vinyl and trim, mint neon and skate wheels. */
const CHERRY = "#b3202a";
const MINT = "#7fe8d0";
/** The counter top's height and the counter's middle line. */
const CT = 1.07;
const CCX = (COUNTER.x0 + COUNTER.x1) / 2;
const CCZ = (COUNTER.z0 + COUNTER.z1) / 2;
const CW = COUNTER.x1 - COUNTER.x0;
const CD = COUNTER.z1 - COUNTER.z0;
/** A fixed walk-speed ref handed to each server's `Doll` so it plays its walk
 * cycle while gliding (the position is driven by the loop, not the doll). */
const GLIDE = { current: { speed: 1.4 } };
/** The picture windows in the east wall, as [from z, to z]; the pickup hatch
 * is in the pier between them. */
const WINDOWS = [
  [-4.6, -0.2],
  [1.0, 5.0],
] as const;
/** The pickup hatch's [from z, to z], in the pier between the windows. */
const HATCH = [0.15, 0.85] as const;
/** Window sill and head heights above the floor, in meters. */
const SILL = 0.95;
const HEAD = 2.6;
/** The cars parked nose-in to the window, by the z of each stall. */
const PARKED = [
  { z: -2.4, id: "halden-7", color: "#c8102e" },
  { z: 2.8, id: "vespera-gt", color: "#3a8fa8" },
] as const;

/** Settings for the shared `Hall` shell: checkerboard floor, cream walls over tile, panel ceiling, two point lights, east wall open to the lot. */
const SHELL: HallSpec = {
  room: "skate-diner",
  bounds: FLOOR_BOUNDS,
  height: H,
  // black-and-white vinyl composition tile, 2 ft squares: the painted map
  // stands alone, so this id only names the fallback
  floor: {
    id: "tiles_white_clean",
    scale: 1.64,
    color: "#ffffff",
    roughness: 0.42,
    map: checker(),
  },
  // cream plaster over white tile with a red cap rail
  wall: { id: "white_stucco", scale: 0.5, color: "#f2e4c8" },
  wainscot: {
    id: "subway_tiles",
    scale: 2.4,
    color: "#e6e2d8",
    height: 1.15,
  },
  base: CHERRY,
  ceiling: { kind: "panel", color: "#e4e7ea" },
  // a warm bounce off the red and cream, a darker floor fill
  fill: { sky: "#fff0e0", ground: "#7a5048", intensity: 1.0 },
  lights: [
    // the tube and the pendants, 3000 K
    { position: [0, 2.7, -0.6], color: "#ffe2bc", intensity: 10, distance: 14 },
    // the back bar
    { position: [-1, 2.2, -4.6], color: "#fff0d8", intensity: 4, distance: 6 },
  ],
  background: "#1a0e10",
  portal: CHERRY,
  open: { east: true },
};

/**
 * The black-and-white floor: a 2 by 2 tile map, a hair of wear and the grout
 * lines, repeated every 1.22 m (two 2 ft tiles) over the whole floor.
 */
function checker(): THREE.Texture {
  const w = FLOOR_BOUNDS.x1 - FLOOR_BOUNDS.x0;
  const d = FLOOR_BOUNDS.z1 - FLOOR_BOUNDS.z0;
  return canvasTex(
    256,
    256,
    (ctx) => {
      const rnd = seeded(5);
      for (let r = 0; r < 2; r++)
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = (r + c) % 2 ? "#1d1b1c" : "#e4dfd2";
          ctx.fillRect(c * 128, r * 128, 128, 128);
          // scuffs and speckle in each tile
          for (let i = 0; i < 160; i++) {
            ctx.fillStyle =
              (r + c) % 2
                ? `rgba(255,255,255,${0.02 + rnd() * 0.05})`
                : `rgba(60,50,40,${0.03 + rnd() * 0.06})`;
            ctx.fillRect(c * 128 + rnd() * 128, r * 128 + rnd() * 128, 2, 1);
          }
        }
      ctx.strokeStyle = "rgba(20,18,16,0.55)";
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, 256, 256);
      ctx.beginPath();
      ctx.moveTo(128, 0);
      ctx.lineTo(128, 256);
      ctx.moveTo(0, 128);
      ctx.lineTo(256, 128);
      ctx.stroke();
    },
    [w / 1.22, d / 1.22],
  );
}

// red vinyl, cream formica, walnut and the lot's asphalt and concrete
const VINYL = surface("leather_white", {
  scale: 2.5,
  color: CHERRY,
  roughness: 0.45,
});
const FORMICA = surface("plastic", {
  scale: 1,
  color: "#ddd6c4",
  roughness: 0.3,
});
const WALNUT = surface("wood_veneer", {
  scale: 1.5,
  color: "#6a3a22",
  roughness: 0.4,
});
const SPLASH = surface("subway_tiles", {
  scale: 2.4,
  color: "#e6e2d8",
  roughness: 0.3,
});
const WALL = surface("white_stucco", {
  scale: 0.5,
  color: "#f2e4c8",
  roughness: 0.92,
});
const ASPHALT = surface("clean_asphalt", {
  scale: 0.25,
  color: "#8a8a8c",
  roughness: 0.95,
});
const CONCRETE = surface("concrete_pavement", {
  scale: 0.4,
  color: "#c2beb4",
  roughness: 0.95,
});

/** The jukebox's lit panel: tall tubes in turning colors behind the glass. */
function drawTubes(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#1a0e14";
  ctx.fillRect(0, 0, w, h);
  const cols = [
    "#ff3d7f",
    "#ffb02e",
    "#3fe0d0",
    "#9b5cff",
    "#7dff6b",
    "#ff6a3d",
  ];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, cols[i % cols.length] ?? "#fff");
    g.addColorStop(1, cols[(i + 2) % cols.length] ?? "#fff");
    ctx.fillStyle = g;
    ctx.fillRect((i + 0.18) * (w / n), h * 0.04, (w / n) * 0.64, h * 0.92);
  }
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(0, h * 0.42, w, h * 0.26);
  ctx.fillStyle = "#0d0709";
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.55, h * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c8c0b8";
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.55, h * 0.04, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The static room merged per material: ceiling tubes and pendants, back bar,
 * counter and stools, booths, jukebox, skate rack, signs, the carhop side
 * (the east wall built around its windows and hatch) and the lot outside.
 * Nothing in it takes clicks. The caller disposes it (`disposeGroup`).
 */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(31);

  // ceiling: neon tube rows, a red cove tube round the top of the walls
  // (down-facing planes, so the standalone camera looking in from above does
  // not see them floating)
  for (const z of [-3.4, 0.6, 3.8]) {
    kit.piece("metal", DOWN, "#aeb2b6", [-0.5, H - 0.01, z], [9, 1, 0.16]);
    kit.piece("glow", DOWN, "#fff6e6", [-0.5, H - 0.02, z], [8.8, 1, 0.08]);
  }
  kit.box("glow", "#ff3d5a", [0, H - 0.18, z0 + 0.04], [13.6, 0.03, 0.03]);
  kit.box("glow", "#ff3d5a", [x0 + 0.04, H - 0.18, 0], [0.03, 0.03, 11.2]);
  // red pendants over the booths and the counter
  for (const [px, pz] of [
    [-5.6, -1.6],
    [-5.6, 1.6],
    [-3.4, -3.1],
    [-0.4, -3.1],
    [2.6, -3.1],
  ] as const)
    pendant(kit, [px, pz], H, 0.7, 0.42, "#b3202a", "#ffe6c0");

  // the back wall's stainless splash, its shelves and the glassware on them
  kit.box("metal", "#c4c8cc", [CCX, 1.5, z0 + 0.03], [CW + 0.5, 0.95, 0.04]);
  for (const sy of [1.42, 1.9]) {
    kit.box(
      "metal",
      "#d4d8dc",
      [CCX - 0.2, sy, z0 + 0.15],
      [CW - 0.6, 0.03, 0.26],
    );
    for (
      let x = COUNTER.x0 + 0.4;
      x < COUNTER.x1 - 0.5;
      x += 0.2 + rnd() * 0.08
    ) {
      const k = rnd();
      if (k < 0.6)
        kit.mat(GLASS, CYL, [x, sy + 0.1, z0 + 0.15], [0.085, 0.19, 0.085]);
      else if (k < 0.85) {
        for (let i = 0; i < 4; i++)
          kit.cyl(
            "gloss",
            "#f1ede2",
            [x, sy + 0.03 + i * 0.025, z0 + 0.15],
            0.2,
            0.02,
          );
      } else kit.cyl("gloss", "#f1ede2", [x, sy + 0.05, z0 + 0.15], 0.1, 0.1);
    }
  }
  // two lit menu boards over the back bar and the clock between them
  for (const [bx, key, title, rows, foot] of [
    [
      -3.4,
      "diner-menu-a",
      "BURGERS & BASKETS",
      [
        { name: "Double burger combo", price: "$10" },
        { name: "Grilled cheese", price: "$7" },
        { name: "Chili fries", price: "$5" },
        { name: "Onion rings", price: "$5" },
        { name: "Patty melt", price: "$9" },
      ],
      "Skates on? Eat at the counter.",
    ],
    [
      0.4,
      "diner-menu-b",
      "SHAKES & SWEETS",
      [
        { name: "Chocolate malt", price: "$5" },
        { name: "Vanilla shake", price: "$5" },
        { name: "Banana split", price: "$6" },
        { name: "Cherry cola float", price: "$4" },
        { name: "Pie, a la mode", price: "$5" },
      ],
      "Ask what pie is left.",
    ],
  ] as const) {
    kit.box("metal", "#b8bcc0", [bx, 2.5, z0 + 0.03], [2.6, 0.92, 0.05]);
    kit.mat(
      sign(key, 512, 190, drawBoard(title, rows, foot, PRINTED), 0.45),
      FACE,
      [bx, 2.5, z0 + 0.06],
      [2.5, 0.82, 1],
    );
  }

  // the counter: red vinyl front on a chrome kick, a cream formica top with
  // its chrome edge, a foot rail down the length
  kit.mat(VINYL, BOX, [CCX, 0.52, CCZ + 0.02], [CW, 0.96, CD - 0.04]);
  kit.box("metal", "#cfd2d6", [CCX, 0.04, COUNTER.z1 + 0.01], [CW, 0.08, 0.04]);
  for (let x = COUNTER.x0 + 0.5; x < COUNTER.x1; x += 1.0)
    kit.box(
      "metal",
      "#cfd2d6",
      [x, 0.52, COUNTER.z1 + 0.012],
      [0.025, 0.96, 0.02],
    );
  kit.mat(
    FORMICA,
    BOX,
    [CCX, CT - 0.025, CCZ + 0.04],
    [CW + 0.1, 0.05, CD + 0.18],
  );
  kit.box(
    "metal",
    "#d4d8dc",
    [CCX, CT - 0.03, COUNTER.z1 + 0.14],
    [CW + 0.1, 0.07, 0.025],
  );
  kit.cyl("metal", "#cfd2d6", [CCX, 0.2, COUNTER.z1 + 0.35], 0.04, CW, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (const x of [COUNTER.x0 + 0.3, CCX, COUNTER.x1 - 0.3])
    kit.cyl("metal", "#cfd2d6", [x, 0.12, COUNTER.z1 + 0.33], 0.03, 0.2, [
      Math.PI / 2,
      0,
      0,
    ]);
  // each stool: a chrome pole on a disc foot, a red vinyl seat in a chrome ring
  for (const [sx, sz] of STOOLS) {
    kit.cyl("metal", "#d4d8dc", [sx, 0.016, sz], 0.36, 0.032);
    kit.cyl("metal", "#d4d8dc", [sx, 0.35, sz], 0.05, 0.64);
    kit.cyl("metal", "#d4d8dc", [sx, 0.68, sz], 0.2, 0.03);
    kit.mat(VINYL, CYL, [sx, 0.715, sz], [0.36, 0.08, 0.36]);
    kit.cyl("metal", "#d4d8dc", [sx, 0.68, sz], 0.38, 0.015);
  }
  // on the counter: napkins, ketchup and mustard, shakers and a menu card at
  // every second stool, milkshake mixers along the back, the pie case and a
  // cake stand, a coffee warmer
  STOOLS.forEach(([sx], i) => {
    if (i % 2 !== 0) return;
    napkinBox(kit, [sx + 0.12, CT, CCZ + 0.2], 0.1);
    bottle(kit, [sx - 0.08, CT, CCZ + 0.1], "#b3202a", "#b3202a", 0.18);
    bottle(kit, [sx - 0.16, CT, CCZ + 0.1], "#e4b92a", "#e4b92a", 0.18);
    kit.cyl("gloss", "#dfeaec", [sx + 0.28, CT + 0.04, CCZ + 0.1], 0.04, 0.08);
    kit.cyl(
      "metal",
      "#c4c8cc",
      [sx + 0.28, CT + 0.085, CCZ + 0.1],
      0.042,
      0.012,
    );
  });
  for (const mx of [-1.4, -0.9, -0.4]) {
    kit.box("metal", "#c4c8cc", [mx, CT + 0.3, CCZ - 0.3], [0.14, 0.6, 0.18]);
    kit.cyl("metal", "#c4c8cc", [mx, CT + 0.1, CCZ - 0.25], 0.12, 0.02);
    kit.cyl("metal", "#2a2724", [mx, CT + 0.08, CCZ - 0.2], 0.012, 0.2);
    kit.cyl("metal", "#b8bcc0", [mx, CT + 0.14, CCZ - 0.12], 0.09, 0.14);
  }
  // pie case: a glass dome over two pies on a steel stand
  kit.cyl("metal", "#c4c8cc", [1.55, CT + 0.02, CCZ], 0.5, 0.04);
  kit.cyl("metal", "#c4c8cc", [1.55, CT + 0.2, CCZ], 0.04, 0.35);
  for (const [py, pc] of [
    [0.17, "#c8873a"],
    [0.33, "#7a2a2a"],
  ] as const) {
    kit.cyl("gloss", "#d4d8dc", [1.55, CT + py, CCZ], 0.42, 0.012);
    kit.cyl("matte", pc, [1.55, CT + py + 0.03, CCZ], 0.32, 0.05);
  }
  kit.mat(GLASS, CYL, [1.55, CT + 0.27, CCZ], [0.5, 0.46, 0.5]);
  // cake stand with a cloche
  kit.cyl("metal", "#c4c8cc", [-3.3, CT + 0.05, CCZ + 0.05], 0.34, 0.03);
  kit.cyl("matte", "#e8d7b0", [-3.3, CT + 0.11, CCZ + 0.05], 0.26, 0.1);
  kit.mat(GLASS, CYL, [-3.3, CT + 0.17, CCZ + 0.05], [0.32, 0.22, 0.32]);
  // coffee warmer: two glass carafes with orange lids on a plate
  kit.box("metal", "#2a2724", [-4.4, CT + 0.015, CCZ - 0.1], [0.5, 0.03, 0.28]);
  for (const cx of [-4.52, -4.28]) {
    kit.cyl("gloss", "#2a1a12", [cx, CT + 0.1, CCZ - 0.1], 0.13, 0.16);
    kit.cyl("matte", "#e8742a", [cx, CT + 0.2, CCZ - 0.1], 0.07, 0.04);
  }
  // a steel ticket rail over the cook's pass, with order slips clipped to it
  kit.box("metal", "#aeb2b6", [COOK[0], 1.75, z0 + 0.3], [1.6, 0.03, 0.04]);
  for (let i = 0; i < 6; i++)
    kit.box(
      "matte",
      "#f4efe0",
      [COOK[0] - 0.6 + i * 0.22 + rnd() * 0.04, 1.65, z0 + 0.32],
      [0.1, 0.16, 0.004],
    );

  // the booths: a table between two high-backed red benches, channel-tufted
  for (const [bx, bz] of BOOTHS) {
    for (const side of [-1, 1]) {
      const z = bz + side * 0.95;
      kit.mat(VINYL, BOX, [bx, 0.25, z], [1.4, 0.5, 0.52]);
      kit.mat(VINYL, BOX, [bx, 0.82, z + side * 0.26], [1.4, 0.95, 0.1]);
      for (const ry of [0.55, 0.75, 0.95, 1.15])
        kit.box(
          "gloss",
          "#8a1820",
          [bx, ry, z + side * 0.205],
          [1.36, 0.016, 0.014],
        );
      kit.box(
        "metal",
        "#d4d8dc",
        [bx, 1.3, z + side * 0.26],
        [1.42, 0.03, 0.12],
      );
    }
    // table: a formica top with a chrome edge on a pedestal
    kit.mat(FORMICA, BOX, [bx, 0.74, bz], [1.2, 0.04, 0.76]);
    kit.box("metal", "#d4d8dc", [bx, 0.725, bz + 0.385], [1.22, 0.05, 0.015]);
    kit.box("metal", "#d4d8dc", [bx, 0.725, bz - 0.385], [1.22, 0.05, 0.015]);
    kit.cyl("metal", "#d4d8dc", [bx, 0.36, bz], 0.08, 0.72);
    kit.cyl("metal", "#d4d8dc", [bx, 0.015, bz], 0.4, 0.03);
    // settings: napkins, ketchup and mustard, shakers, a menu, the selector
    napkinBox(kit, [bx - 0.4, 0.76, bz + 0.05], Math.PI / 2);
    bottle(kit, [bx - 0.35, 0.76, bz - 0.18], "#b3202a", "#b3202a", 0.18);
    bottle(kit, [bx - 0.35, 0.76, bz - 0.26], "#e4b92a", "#e4b92a", 0.18);
    kit.cyl("gloss", "#dfeaec", [bx - 0.4, 0.8, bz + 0.22], 0.04, 0.08);
    kit.cyl("gloss", "#dfeaec", [bx - 0.4, 0.8, bz + 0.3], 0.04, 0.08);
    kit.box(
      "metal",
      "#cfd2d6",
      [bx + 0.35, 0.89, bz],
      [0.12, 0.26, 0.2],
      [0, Math.PI / 2, 0],
    );
    kit.box("glow", "#ff9a3a", [bx + 0.29, 0.9, bz], [0.005, 0.1, 0.15]);
    kit.box(
      "matte",
      "#f4efe0",
      [bx + 0.05, 0.81, bz + 0.2],
      [0.14, 0.15, 0.01],
      [-0.3, 0, 0],
    );
  }

  // the jukebox: a walnut cabinet with an arched top, a lit panel of tubes,
  // chrome pillars and a speaker grille
  const [jx, jz] = JUKEBOX;
  kit.mat(WALNUT, BOX, [jx, 0.65, jz], [0.95, 1.3, 0.58]);
  kit.mat(WALNUT, CYL, [jx, 1.3, jz], [0.95, 0.58, 0.95], [Math.PI / 2, 0, 0]);
  kit.cyl("glow", "#ffb02e", [jx, 1.3, jz + 0.295], 0.82, 0.012, [
    Math.PI / 2,
    0,
    0,
  ]);
  kit.mat(
    sign("diner-jukebox", 128, 160, drawTubes, 1.1),
    FACE,
    [jx, 1.28, jz + 0.302],
    [0.7, 0.76, 1],
  );
  for (const px of [-0.44, 0.44])
    kit.cyl("metal", "#d4d8dc", [jx + px, 0.7, jz + 0.3], 0.05, 1.4);
  kit.box("metal", "#b8bcc0", [jx, 0.35, jz + 0.295], [0.8, 0.5, 0.02]);
  for (let i = 0; i < 7; i++)
    kit.box(
      "matte",
      "#1a1618",
      [jx, 0.15 + i * 0.065, jz + 0.307],
      [0.74, 0.02, 0.01],
    );
  kit.box("metal", "#d4d8dc", [jx, 0.97, jz + 0.31], [0.7, 0.08, 0.02]);
  for (let i = 0; i < 6; i++)
    kit.box(
      "glow",
      ["#ff3d7f", "#3fe0d0", "#ffb02e"][i % 3] ?? "#fff",
      [jx - 0.25 + i * 0.1, 0.97, jz + 0.322],
      [0.05, 0.04, 0.004],
    );

  // roller skates on pegs: a pegboard on the west wall near the door, five
  // pairs hanging by their laces, red toe caps and mint wheels
  kit.mat(WALL, BOX, [x0 + 0.03, 1.5, 4.3], [0.04, 1.3, 2.2]);
  kit.box("matte", "#c9a26a", [x0 + 0.05, 1.5, 4.3], [0.02, 1.3, 2.2]);
  for (let i = 0; i < 5; i++) {
    const sz = 3.45 + i * 0.4;
    for (const dy of [0.28, -0.12]) {
      kit.box(
        "gloss",
        i % 2 ? "#f1ede2" : "#e8d7b0",
        [x0 + 0.19, 1.62 + dy - 0.2, sz],
        [0.1, 0.2, 0.26],
        [0, 0, 0],
      );
      kit.box(
        "gloss",
        CHERRY,
        [x0 + 0.19, 1.54 + dy - 0.2, sz + 0.12],
        [0.1, 0.07, 0.09],
      );
      kit.box(
        "matte",
        "#2a2724",
        [x0 + 0.19, 1.43 + dy - 0.2, sz],
        [0.09, 0.03, 0.26],
      );
      for (const wz of [-0.09, 0.09])
        kit.cyl(
          "gloss",
          MINT,
          [x0 + 0.19, 1.395 + dy - 0.2, sz + wz],
          0.05,
          0.035,
          [0, 0, Math.PI / 2],
        );
      kit.box(
        "matte",
        "#2a2724",
        [x0 + 0.05, 1.7 + dy - 0.2, sz],
        [0.02, 0.02, 0.02],
      );
    }
  }
  kit.mat(
    sign(
      "diner-skate-rule",
      256,
      128,
      drawNotice(
        "SKATES WELCOME",
        [
          "Roll slow by the counter",
          "Servers have the right of way",
          "Check your skates at the rack",
        ],
        "#f4efe0",
        "#26221e",
        CHERRY,
      ),
    ),
    FACE,
    [x0 + 0.015, 2.35, 4.3],
    [0.9, 0.45, 1],
    [0, Math.PI / 2, 0],
  );

  // front corner by the door: hours, the exit light
  kit.mat(
    sign(
      "diner-hours",
      256,
      160,
      drawNotice(
        "OPEN LATE",
        [
          "Sun to Thu  11 AM to 11 PM",
          "Fri and Sat  11 AM to 2 AM",
          "Carhop: flash your lights",
          "Cash or card",
        ],
        "#f4efe0",
        "#26221e",
        CHERRY,
      ),
    ),
    FACE,
    [x0 + 0.015, 2.1, 1.0],
    [0.55, 0.34, 1],
    [0, Math.PI / 2, 0],
  );
  kit.mat(
    sign("diner-exit", 96, 48, drawExit, 1.2),
    FACE,
    [x0 + 0.02, 2.8, 5.0],
    [0.36, 0.18, 1],
    [0, Math.PI / 2, 0],
  );

  // the east wall, built in pieces around the windows and the pickup hatch:
  // tile and a red cap below the sills, plaster over the heads, piers between
  const wx = x1 + 0.1;
  const span = (a: number, b: number) => [(a + b) / 2, b - a] as const;
  const lowerZ = span(z0 - 0.2, z1 + 0.2);
  kit.mat(SPLASH, BOX, [wx, SILL / 2, lowerZ[0]], [0.2, SILL, lowerZ[1]]);
  kit.box(
    "gloss",
    CHERRY,
    [x1 + 0.02, SILL - 0.03, lowerZ[0]],
    [0.08, 0.06, lowerZ[1]],
  );
  kit.box(
    "matte",
    CHERRY,
    [x1 - 0.01, 0.06, lowerZ[0]],
    [0.03, 0.12, lowerZ[1]],
  );
  kit.mat(
    WALL,
    BOX,
    [wx, (HEAD + H) / 2, lowerZ[0]],
    [0.2, H - HEAD, lowerZ[1]],
  );
  // full-height piers either side of the windows, and the pier between them
  // split around the hatch: solid beside it, a sill under it, a head over it
  const piers: readonly (readonly [number, number])[] = [
    [z0 - 0.2, WINDOWS[0][0]],
    [WINDOWS[0][1], HATCH[0]],
    [HATCH[1], WINDOWS[1][0]],
    [WINDOWS[1][1], z1 + 0.2],
  ];
  for (const [a, b] of piers) {
    const [pz, pd] = span(a, b);
    kit.mat(WALL, BOX, [wx, (SILL + HEAD) / 2, pz], [0.2, HEAD - SILL, pd]);
  }
  const [hz, hd] = span(HATCH[0], HATCH[1]);
  kit.mat(WALL, BOX, [wx, (SILL + 1.05) / 2, hz], [0.2, 1.05 - SILL, hd]);
  kit.mat(WALL, BOX, [wx, (2.05 + HEAD) / 2, hz], [0.2, HEAD - 2.05, hd]);
  // the hatch: steel rails along its sill and head and a CARHOP PICKUP sign;
  // it is an open opening (no glass), the wall pieces above and below stop at
  // its edges
  kit.box(
    "metal",
    "#cfd2d6",
    [x1 + 0.02, 1.05, (HATCH[0] + HATCH[1]) / 2],
    [0.1, 0.05, HATCH[1] - HATCH[0] + 0.1],
  );
  kit.box(
    "metal",
    "#cfd2d6",
    [x1 + 0.02, 2.05, (HATCH[0] + HATCH[1]) / 2],
    [0.1, 0.05, HATCH[1] - HATCH[0] + 0.1],
  );
  kit.mat(
    sign(
      "diner-hatch",
      256,
      64,
      (ctx, w, h) => {
        ctx.fillStyle = CHERRY;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#fff6e6";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `800 ${h * 0.66}px ${PRINT}`;
        ctx.fillText("CARHOP PICKUP", w / 2, h * 0.54, w * 0.94);
      },
      0.5,
    ),
    FACE,
    [x1 - 0.015, 2.35, (HATCH[0] + HATCH[1]) / 2],
    [0.8, 0.2, 1],
    [0, -Math.PI / 2, 0],
  );
  // glass in the windows, chrome mullions, the pickup hatch left open
  for (const [a, b] of WINDOWS) {
    kit.mat(
      GLASS,
      FACE,
      [x1 + 0.0, (SILL + HEAD) / 2, (a + b) / 2],
      [b - a, HEAD - SILL, 1],
      [0, -Math.PI / 2, 0],
    );
    kit.box(
      "metal",
      "#d4d8dc",
      [x1 - 0.005, (SILL + HEAD) / 2, (a + b) / 2],
      [0.05, HEAD - SILL, 0.05],
    );
    for (const e of [a, b])
      kit.box(
        "metal",
        "#d4d8dc",
        [x1 - 0.005, (SILL + HEAD) / 2, e],
        [0.05, HEAD - SILL, 0.05],
      );
    kit.box(
      "metal",
      "#d4d8dc",
      [x1 - 0.005, (SILL + HEAD) / 2 + 0.3, (a + b) / 2],
      [0.04, 0.03, b - a],
    );
  }

  // outside: a concrete walk, the asphalt lot, painted stalls and wheel stops,
  // a menu post at each stall with a speaker and a tray, a lamp standard
  kit.mat(CONCRETE, BOX, [x1 + 0.9, 0.05, 0], [1.4, 0.1, 15]);
  kit.mat(ASPHALT, BOX, [x1 + 6.8, 0.005, 0], [10.2, 0.01, 15]);
  for (const sz of [-3.8, -1.0, 1.4, 4.2, 6.6]) {
    kit.box("matte", "#e8e4d8", [x1 + 4.6, 0.012, sz], [4.8, 0.005, 0.09]);
  }
  for (const c of PARKED) {
    kit.box("matte", "#8a8a8e", [x1 + 1.9, 0.06, c.z], [0.2, 0.12, 1.4]);
  }
  for (const pz of [-1.0, 4.2]) {
    const px = x1 + 3.4;
    kit.cyl("metal", "#2a2a2e", [px, 0.6, pz], 0.06, 1.2);
    kit.box("matte", "#17171a", [px, 1.3, pz], [0.34, 0.4, 0.06]);
    kit.box(
      "matte",
      "#f4efe0",
      [px - 0.0, 1.32, pz + 0.032],
      [0.28, 0.26, 0.004],
      [0, 0, 0],
    );
    kit.box("glow", "#ffb02e", [px, 1.1, pz + 0.032], [0.2, 0.05, 0.004]);
    kit.cyl("matte", "#17171a", [px, 1.06, pz - 0.03], 0.12, 0.05, [
      Math.PI / 2,
      0,
      0,
    ]);
  }
  for (const c of PARKED) {
    // a carhop's tray hung on the driver's window: a steel tray, a malt, fries
    const tx = x1 + 3.7;
    const tz = c.z + 1.1;
    kit.box("metal", "#c4c8cc", [tx, 0.98, tz], [0.38, 0.02, 0.3]);
    kit.cyl("gloss", "#f4d8e0", [tx - 0.08, 1.07, tz - 0.05], 0.07, 0.16);
    kit.box(
      "matte",
      "#e8c25a",
      [tx + 0.08, 1.02, tz + 0.04],
      [0.07, 0.06, 0.07],
    );
    kit.box("matte", "#f4efe0", [tx + 0.14, 1.0, tz - 0.08], [0.1, 0.02, 0.1]);
  }
  kit.cyl("metal", "#2a2a2e", [x1 + 9, 2.6, -4.6], 0.1, 5.2);
  kit.box("glow", "#fff0d0", [x1 + 8.6, 5.15, -4.6], [0.8, 0.06, 0.25]);
  kit.cyl("metal", "#2a2a2e", [x1 + 9, 2.6, 5.4], 0.1, 5.2);
  kit.box("glow", "#fff0d0", [x1 + 8.6, 5.15, 5.4], [0.8, 0.06, 0.25]);
  // a hedge along the far edge of the lot
  kit.box("matte", "#3f6a3a", [x1 + 11.8, 0.5, 0], [0.8, 1.0, 15]);

  contactShadows(kit, [
    ...BOOTHS.map(([bx, bz]) => [bx, bz, 2.6, 3.3] as const),
    [CCX, CCZ + 0.55, CW + 0.5, 2.0],
    [jx, jz, 1.6, 1.2],
  ]);

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/** The sky past the lot: a big unlit backdrop plane tinted by `windowSky` for the city's hour. */
function Backdrop(): JSX.Element {
  const c = new THREE.Color().setRGB(...windowSky(useDaylight()));
  return (
    <mesh position={[x1 + 18, 4, 0]} rotation-y={-Math.PI / 2}>
      <planeGeometry args={[40, 14]} />
      <meshBasicMaterial color={c} toneMapped={false} />
    </mesh>
  );
}

/** The two skating servers: look, and a starting angle on the loop (opposite sides of it). */
const SERVERS: readonly { look: Look; phase: number }[] = [
  {
    phase: 0,
    look: {
      skin: "#f3d4c4",
      hairStyle: "ponytail",
      hairColor: "#f1d78f",
      lips: "lips-hot-pink-glam",
      brows: "brows-y2k-thin",
      outfit: "mini",
      outfitColor: "#ff2f9a",
      shadow: "#ff2f9a",
    },
  },
  {
    phase: Math.PI,
    look: {
      skin: "#633c29",
      hairStyle: "buns",
      hairColor: "#1b1014",
      lips: "lips-burgundy-cherry",
      brows: "brows-sculpted-espresso",
      outfit: "baby-tee-mini",
      outfitColor: "#3fe0d0",
      shadow: "#3fe0d0",
    },
  },
];

/**
 * A server gliding the loop (an ellipse, `LOOP`) on skates, tray in hand: each
 * frame sets position and yaw from the loop angle (yaw is the tangent
 * direction); frozen at its phase when the player prefers reduced motion.
 */
function Server({
  look,
  phase,
  seed,
}: (typeof SERVERS)[number] & { seed: number }): JSX.Element {
  const calm = useReducedMotion();
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const s = g.current;
    if (!s) return;
    const a = phase + (calm ? 0 : clock.elapsedTime * 0.45);
    s.position.set(
      LOOP.x + Math.cos(a) * LOOP.rx,
      0.06,
      LOOP.z + Math.sin(a) * LOOP.rz,
    );
    s.rotation.y = Math.atan2(-Math.sin(a) * LOOP.rx, Math.cos(a) * LOOP.rz);
  });
  return (
    <group ref={g}>
      <Doll look={look} mood="idle" walk={GLIDE} seed={seed} />
      {/* the tray, a burger and a malt on it */}
      <mesh position={[0.32, 1.2, 0.2]}>
        <cylinderGeometry args={[0.22, 0.22, 0.03, 16]} />
        <meshStandardMaterial color="#d8d8e0" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0.26, 1.33, 0.2]}>
        <cylinderGeometry args={[0.05, 0.04, 0.22, 10]} />
        <meshStandardMaterial color="#ffd1f0" />
      </mesh>
    </group>
  );
}

/** The cars in the lot, nose to the window, drawn with the speedway car mesh (hidden until its ref makes it visible). */
function Cars(): JSX.Element {
  return (
    <>
      {PARKED.map(({ z, id, color }) => {
        const spec = carById(id);
        // the nose points down +z, so a quarter turn puts it to the building
        return spec ? (
          <group key={id} position={[x1 + 4.1, 0, z]} rotation-y={-Math.PI / 2}>
            <CarMesh
              spec={spec}
              color={color}
              ref={(g: THREE.Group | null) => {
                if (g) g.visible = true;
              }}
            />
          </group>
        ) : null;
      })}
    </>
  );
}

/**
 * The Skate-Up Drive-In Diner: red vinyl booths and a chrome counter on a
 * checkerboard floor, a glowing jukebox, neon EAT, a carhop window onto the
 * lot and servers gliding between the tables on roller skates. Tap the cook
 * at the pass to order; each tap puts the next dish on the menu in your hand
 * (`holdItem`). Servers skate only while the diner is open.
 */
export function SkateDiner({
  onPick,
  onGame,
}: {
  onPick: PickHandler;
  onGame: (game: MinigameId) => void;
}): JSX.Element {
  if (!VENUE) throw new Error("The Skate-Up Drive-In Diner is missing");
  const menu = VENUE.menu;
  const closed = useServiceStatus("skate-diner");
  const next = useRef(0);
  const group = useMemo(buildKit, []);
  useEffect(() => () => disposeGroup(group), [group]);
  return (
    <Hall spec={SHELL} onPick={onPick}>
      <primitive object={group} />
      <Backdrop />
      <Cars />
      <ModelSet
        folder="shops"
        model="wall_clock"
        width={0.42}
        depth={0.06}
        height={0.42}
        at={[[-1.5, 2.55, z0 + 0.03, 0]]}
      />
      <FoodSet
        model="CashRegister_01"
        width={0.36}
        depth={0.32}
        height={0.3}
        at={[[2.6, CT, CCZ + 0.05, -0.2]]}
      />
      <FoodSet
        model="potted_plant_04"
        width={0.5}
        depth={0.5}
        height={1.1}
        at={[
          [6.4, 0, 5.0, 0],
          [-6.4, 0, 5.0, 0.6],
        ]}
      />
      <FoodSet
        model="standing_chalkboard_01"
        width={0.6}
        depth={0.5}
        height={0.95}
        at={[[-1.8, 0, 5.0, 0.2]]}
      />
      <FoodSet
        model="WetFloorSign_01"
        width={0.3}
        depth={0.2}
        height={0.6}
        at={[[2.4, 0, 4.8, 0.3]]}
      />
      <NeonText
        text="EAT"
        color={CHERRY}
        font={MARQUEE}
        width={1.6}
        k={3.4}
        position={[5.0, 2.55, z0 + 0.02]}
        flicker
      />
      <NeonText
        text="SKATE-UP DINER"
        color={MINT}
        font={MARQUEE}
        width={4.2}
        k={3.2}
        position={[-1.6, 2.98, z0 + 0.02]}
      />
      <TalkingNpc
        name="Dottie"
        role="server"
        look={{
          skin: "#c48d68",
          hairStyle: "curl-cloud",
          hairColor: "#1b1014",
          lips: "lips-burgundy-cherry",
          brows: "brows-feathered-honey",
          outfit: "blouse",
          outfitColor: "#ff2f9a",
          shadow: "#ff2f9a",
        }}
        mood="idle"
        at={[COOK[0], 0, COOK[1]]}
        rot={0}
        seed={311}
        situation="action-ordering"
        greet
        context={{ venue: "skate-diner", neighborhood: "suburbia" }}
        onTap={() => {
          holdItem(menu[next.current % menu.length]);
          next.current += 1;
        }}
      />
      {!closed &&
        SERVERS.map((s, i) => <Server key={i} {...s} seed={312 + i} />)}
      <TriviaHost room="skate-diner" onGame={onGame} />
    </Hall>
  );
}
