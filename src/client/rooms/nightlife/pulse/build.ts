// Pulse as a warehouse-style dance club, built into one Kit: dark painted
// brick side walls and a black back wall, a black ceiling with box truss at
// 4.2 m carrying par cans and moving heads (as lit fixtures with cones of
// haze in magenta, cyan and violet, no white), a real DJ booth with decks, a
// mixer, a laptop and monitor wedges, subwoofer stacks, a barricade, a lit
// bar-back along the left wall, tufted banquettes on the right, a coat check
// and a velvet-rope entrance. The south side stays open for the camera.
// Placement and the animated bits (LED wall, mirror ball) are in ./Set.tsx;
// the sweeping beams and LED floor are in ../Pulse.tsx and the throbbing room
// lights in ./DanceFloor.tsx. The Meshy DJ booth desk is ./MeshyDecor.tsx.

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
} from "../../shops/food/real/kit.ts";
import {
  BRASS,
  banquette,
  exitSign,
  hazeCone,
  ledStrip,
  movingHead,
  parCan,
  tumbler,
  truss,
  WALL_YAW,
  wallFrame,
} from "../../real/bar.ts";
import { poster } from "../../shared/details.ts";
import { hdr } from "../../shared/materials.ts";
import {
  BACK_Z,
  BAR_X,
  DJ_BOOTH,
  HEIGHT,
  PODIUM_TOP,
  PODIUMS,
  TRUSS_Y,
  WALL_X,
} from "./layout.ts";

/** Inner faces: the walls' slabs are 0.2 thick, centered on WALL_X and BACK_Z. */
const IN_X = WALL_X - 0.1;
const IN_Z = BACK_Z + 0.1;
const frame = wallFrame(IN_X, IN_Z);
// wall placement helpers: "N" back wall, "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Length of the side walls along z, in meters (the room is 14.2 m deep). */
const SIDE = 14.2;

// The club's three light colors (sRGB hex): never white.
const MAGENTA = "#ff2f9a";
const CYAN = "#3fd8ff";
const VIOLET = "#9b5cff";

// Wall and bar materials: dark painted brick (sides), black concrete (back
// wall), black marble bar top.
const BRICK = surface("painted_brick", {
  scale: 0.6,
  color: "#2a2a34",
  roughness: 0.92,
});
const BLACK_WALL = surface("concrete_wall_008", {
  scale: 0.5,
  color: "#16161c",
  roughness: 0.95,
});
const BAR_TOP = surface("marble_01", {
  scale: 0.8,
  color: "#1e1e24",
  roughness: 0.2,
});
// a speaker's perforated grille: dark, with a fine horizontal line pattern
const GRILLE = new THREE.MeshStandardMaterial({
  map: sign("pl-grille", 64, 64, (ctx, w, h) => {
    ctx.fillStyle = "#0e0e12";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1c1c22";
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
  }).map,
  roughness: 0.6,
  metalness: 0.3,
});

/** Brightens a light color above 1 (HDR) so lit fixtures and LED strips bloom; `k` is the multiplier. */
const glow = (hex: string, k = 2.4) => hdr(hex, k);

/**
 * Adds Pulse's shell, rig, booth fittings, bar, seating and entrance to
 * `kit`. The DJ desk itself is a Meshy model (./MeshyDecor.tsx); this adds
 * the setlist, decks, mixer, laptop, wedges, sub stacks and barricade.
 */
export function buildPulse(kit: Kit) {
  // ---- shell ----
  kit.piece("matte", DOWN, "#09090c", [0, HEIGHT, 0], [13.2, 1, 14.2]);
  // side walls: dark painted brick, a black baseboard, an LED strip low and a
  // cyan one under the ceiling
  for (const wall of ["W", "E"] as const) {
    kit.mat(
      BRICK,
      BOX,
      onWall(wall, 0, HEIGHT / 2, -0.1),
      sized(wall, SIDE, HEIGHT, 0.2),
    );
    kit.box(
      "matte",
      "#0a0a0e",
      onWall(wall, 0, 0.1, 0.04),
      sized(wall, SIDE, 0.2, 0.08),
    );
    ledStrip(
      kit,
      onWall(wall, 0, 0.23, 0.04),
      sized(wall, SIDE - 0.4, 0.02, 0.02),
      glow(MAGENTA, 1.6),
    );
    ledStrip(
      kit,
      onWall(wall, 0, HEIGHT - 0.35, 0.04),
      sized(wall, SIDE - 0.4, 0.02, 0.02),
      glow(CYAN, 1.4),
    );
  }
  // the black back wall and its baseboard
  kit.mat(BLACK_WALL, BOX, [0, HEIGHT / 2, BACK_Z], [13.2, HEIGHT, 0.2]);
  kit.box("matte", "#0a0a0e", [0, 0.1, IN_Z + 0.04], [13, 0.2, 0.08]);
  // an HVAC duct and a sprinkler line along the ceiling
  kit.cyl("metal", "#8c8f98", [0, 4.72, 0.6], 0.55, 13, [0, 0, Math.PI / 2]);
  for (let x = -5.5; x <= 5.5; x += 1.1)
    kit.box("metal", "#6c6f78", [x, 4.72, 0.6], [0.04, 0.58, 0.58]);
  kit.cyl("metal", "#b0261c", [0, 4.88, -2.5], 0.06, 13, [0, 0, Math.PI / 2]);

  // ---- the rig: three trusses across, two along; every fixture a lit lens ----
  for (const z of [-4.6, -1.0, 2.6]) truss(kit, [0, TRUSS_Y, z], 13, "x");
  for (const x of [-4.8, 4.8]) truss(kit, [x, TRUSS_Y, -1], 14, "z");
  // hang points: short chains to the ceiling
  for (const [x, z] of [
    [-4.8, -4.6],
    [4.8, -4.6],
    [-4.8, 2.6],
    [4.8, 2.6],
  ] as const)
    kit.cyl(
      "metal",
      "#2a2c32",
      [x, (TRUSS_Y + HEIGHT) / 2, z],
      0.02,
      HEIGHT - TRUSS_Y,
    );
  // par cans on the first truss, washing the DJ and the floor's edge
  const parColors = [MAGENTA, CYAN, VIOLET, CYAN, MAGENTA];
  [-4, -2, 0, 2, 4].forEach((x, i) => {
    parCan(
      kit,
      [x, TRUSS_Y - 0.3, -4.6],
      [-x * 0.08, -1, 0.55],
      parColors[i] ?? MAGENTA,
    );
    hazeCone(
      kit,
      [x, TRUSS_Y - 0.3, -4.6],
      [x * 0.6, 0, -2.4],
      0.55,
      parColors[i] ?? MAGENTA,
      0.07,
    );
  });
  // moving heads on the middle and rear trusses, haze cones to the floor
  for (const [x, z, hex, tx, tz] of [
    [-3.2, -1.0, MAGENTA, -1.2, 0.2],
    [3.2, -1.0, CYAN, 1.2, 0.6],
    [0, -1.0, VIOLET, 0, 2.2],
    [-3.2, 2.6, CYAN, -0.6, 1.0],
    [3.2, 2.6, MAGENTA, 0.8, 1.8],
    [0, 2.6, CYAN, 0, 0.4],
  ] as const) {
    movingHead(kit, [x, TRUSS_Y - 0.14, z], [tx - x, -TRUSS_Y, tz - z], hex);
    hazeCone(kit, [x, TRUSS_Y - 0.6, z], [tx, 0, tz], 0.7, hex, 0.09);
  }

  // ---- the DJ booth: a desk with a lit front, two decks, a mixer ----
  const dj = DJ_BOOTH;
  // the desk itself is the Meshy booth (./MeshyDecor.tsx); the decks stand on it
  // a taped-up setlist on the front
  kit.mat(
    sign("pl-setlist", 96, 128, (ctx, w, h) => {
      ctx.fillStyle = "#e8e4d6";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#1f1b16";
      ctx.font = `700 ${h * 0.1}px ${HAND}`;
      ctx.textAlign = "center";
      ctx.fillText("SET  10pm", w / 2, h * 0.12);
      ctx.textAlign = "left";
      ctx.font = `500 ${h * 0.08}px ${HAND}`;
      [
        "warm up house",
        "garage",
        "latin heat",
        "disco edit",
        "peak hour!!",
        "last dance",
      ].forEach((l, i) =>
        ctx.fillText(`${i + 1}. ${l}`, w * 0.08, h * 0.26 + i * h * 0.11),
      );
    }),
    FACE,
    [dj.x + 1.0, 0.62, dj.z + 0.025],
    [0.26, 0.34, 1],
    [0, 0, 0.04],
  );
  for (const sx of [-1, 1]) {
    // a deck: a black body, a jog wheel, a lit screen
    const x = dj.x + sx * 0.6;
    kit.box("matte", "#141418", [x, 1.11, dj.z - 0.3], [0.34, 0.07, 0.42]);
    kit.cyl("metal", "#7a7c86", [x, 1.16, dj.z - 0.24], 0.2, 0.012);
    kit.box(
      "glow",
      glow(CYAN, 1.5),
      [x, 1.15, dj.z - 0.44],
      [0.2, 0.004, 0.08],
    );
  }
  // the mixer between: faders and knobs
  kit.box("matte", "#0f0f13", [dj.x, 1.115, dj.z - 0.32], [0.34, 0.06, 0.4]);
  for (let i = 0; i < 4; i++) {
    kit.box(
      "metal",
      "#bfc1c8",
      [dj.x - 0.12 + i * 0.08, 1.15, dj.z - 0.4],
      [0.012, 0.008, 0.07],
    );
    kit.cyl(
      "metal",
      "#8a8c94",
      [dj.x - 0.12 + i * 0.08, 1.15, dj.z - 0.22],
      0.024,
      0.012,
    );
  }
  // a laptop on a stand at the right end, and a pair of wedge monitors
  kit.box(
    "metal",
    "#a4a6ae",
    [dj.x + 1.3, 1.1, dj.z - 0.3],
    [0.34, 0.02, 0.24],
  );
  kit.box(
    "metal",
    "#a4a6ae",
    [dj.x + 1.3, 1.19, dj.z - 0.43],
    [0.34, 0.22, 0.012],
    [-0.35, 0, 0],
  );
  kit.box(
    "glow",
    glow(CYAN, 0.9),
    [dj.x + 1.3, 1.19, dj.z - 0.425],
    [0.3, 0.18, 0.004],
    [-0.35, 0, 0],
  );
  for (const sx of [-1, 1]) {
    kit.box(
      "matte",
      "#0c0c10",
      [dj.x + sx * 2.1, 0.3, dj.z - 0.25],
      [0.45, 0.4, 0.5],
      [0.5, 0, 0],
    );
    kit.mat(
      GRILLE,
      FACE,
      [dj.x + sx * 2.1, 0.32, dj.z - 0.0],
      [0.4, 0.32, 1],
      [0.5, 0, 0],
    );
  }

  // ---- podiums: go-go boxes with a lit rim ----
  PODIUMS.forEach((p, i) => {
    kit.cyl("matte", "#101014", [p.x, PODIUM_TOP / 2, p.z], 1.7, PODIUM_TOP);
    kit.cyl(
      "glow",
      glow(i === 0 ? MAGENTA : CYAN, 1.8),
      [p.x, PODIUM_TOP + 0.008, p.z],
      1.72,
      0.016,
    );
  });

  // ---- sub stacks either side, with a mid cabinet on a pole ----
  for (const sx of [-1, 1]) {
    const x = sx * 5.4;
    kit.box("matte", "#0b0b0f", [x, 0.45, -6.1], [0.95, 0.9, 0.85]);
    kit.mat(GRILLE, FACE, [x, 0.45, -5.67], [0.85, 0.8, 1]);
    kit.box("matte", "#0b0b0f", [x, 1.35, -6.1], [0.7, 0.8, 0.6]);
    kit.mat(GRILLE, FACE, [x, 1.35, -5.79], [0.6, 0.7, 1]);
    for (const dx of [-0.46, 0.46])
      kit.box("metal", "#5c5e66", [x + dx, 0.45, -5.67], [0.03, 0.9, 0.03]);
  }

  // ---- a barricade rail in front of the booth, with floor tape and cables ----
  kit.cyl("metal", "#9a9ca4", [0, 1.0, -3.7], 0.04, 4.6, [0, 0, Math.PI / 2]);
  kit.cyl("metal", "#9a9ca4", [0, 0.5, -3.7], 0.04, 4.6, [0, 0, Math.PI / 2]);
  for (const x of [-2.3, -0.8, 0.8, 2.3])
    kit.box("metal", "#9a9ca4", [x, 0.5, -3.7], [0.04, 1.0, 0.5]);
  kit.piece("matte", UP, "#6a6c74", [-2.2, 0.004, -3.0], [0.07, 1, 1.2]);
  kit.piece("matte", UP, "#6a6c74", [1.6, 0.004, -4.3], [1.4, 1, 0.07]);
  for (const [x1, z1, x2, z2] of [
    [0.6, -5.4, 2.2, -4.4],
    [-0.6, -5.4, -2.4, -4.8],
  ] as const) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x1, 0.02, z1),
      new THREE.Vector3((x1 + x2) / 2, 0.02, (z1 + z2) / 2 + 0.2),
      new THREE.Vector3(x2, 0.02, z2),
    ]);
    kit.piece(
      "matte",
      new THREE.TubeGeometry(curve, 12, 0.012, 5),
      "#08080a",
      [0, 0, 0],
      [1, 1, 1],
    );
  }

  // ---- the bar on the left wall: black, lit under the lip and bar-back ----
  const bz = 6.4;
  kit.box("gloss", "#101014", [BAR_X, 0.5, 0], [0.6, 1.0, bz]);
  kit.mat(BAR_TOP, BOX, [BAR_X, 1.025, 0], [0.7, 0.05, bz + 0.06]);
  ledStrip(
    kit,
    [BAR_X + 0.32, 0.97, 0],
    [0.012, 0.025, bz],
    glow(MAGENTA, 1.9),
  );
  ledStrip(kit, [BAR_X + 0.3, 0.06, 0], [0.012, 0.03, bz], glow(CYAN, 1.7));
  kit.cyl("metal", BRASS, [BAR_X + 0.36, 0.2, 0], 0.04, bz - 0.2, [
    Math.PI / 2,
    0,
    0,
  ]);
  // bar-back: a dim LED wash behind two glass shelves of bottles, with an
  // LED strip under each shelf
  const panels = [MAGENTA, CYAN, VIOLET, CYAN, MAGENTA];
  panels.forEach((hex, i) =>
    kit.box(
      "glow",
      glow(hex, 0.2),
      [-IN_X + 0.02, 1.9, -2.5 + i * 1.25],
      [0.02, 1.2, 1.2],
    ),
  );
  for (const y of [1.5, 2.1])
    ledStrip(
      kit,
      [-IN_X + 0.3, y - 0.045, 0],
      [0.012, 0.012, 5.8],
      glow(MAGENTA, 1.4),
    );
  for (const y of [1.5, 2.1])
    kit.mat(GLASS, BOX, [-IN_X + 0.15, y - 0.02, 0], [0.28, 0.025, 6.0]);
  // on the bar: glasses, a till screen, a bottle speed rail, a tip jar
  for (let i = 0; i < 6; i++)
    tumbler(
      kit,
      [BAR_X + 0.02, 1.05, -2.6 + i * 1.0 + ((i * 7) % 3) * 0.1],
      i % 2 ? "#3fd8ff" : undefined,
    );
  kit.box(
    "matte",
    "#0b0b0f",
    [BAR_X - 0.1, 1.18, 2.4],
    [0.1, 0.2, 0.24],
    [0, 0, 0.1],
  );
  kit.box(
    "glow",
    glow(CYAN, 0.8),
    [BAR_X - 0.045, 1.18, 2.4],
    [0.004, 0.16, 0.2],
    [0, 0, 0.1],
  );
  kit.mat(GLASS, BOX, [BAR_X, 1.12, -3.0], [0.12, 0.12, 0.12]);
  kit.box("matte", "#5a7a4a", [BAR_X, 1.095, -3.0], [0.1, 0.06, 0.1]);

  // ---- banquettes on the right wall, a bottle-service table each ----
  for (const z of [-2.4, 1.8]) {
    banquette(kit, "E", IN_X, z - 1.2, z + 1.2, "#3a0a2a", 0.62);
    kit.box(
      "glow",
      glow(MAGENTA, 1.2),
      [IN_X - 0.4, 0.07, z],
      [0.04, 0.02, 2.2],
    );
    const tx = 5.15;
    kit.cyl("gloss", "#0c0c10", [tx, 0.74, z], 0.6, 0.035);
    kit.cyl("metal", "#2a2c32", [tx, 0.37, z], 0.06, 0.72);
    kit.cyl("metal", "#2a2c32", [tx, 0.015, z], 0.36, 0.03);
    kit.cyl("glow", glow(CYAN, 2.0), [tx, 0.775, z + 0.18], 0.07, 0.03);
    kit.cyl("gloss", "#1a2a1a", [tx + 0.1, 0.9, z - 0.1], 0.08, 0.3);
    tumbler(kit, [tx - 0.15, 0.755, z - 0.05], "#d8a050");
    tumbler(kit, [tx + 0.05, 0.755, z + 0.2]);
  }

  // ---- coat check by the door: a counter, a rail of coats, a lit sign ----
  kit.box("matte", "#17171c", [-4.9, 0.55, 6], [1.6, 1.1, 0.5]);
  kit.box("matte", "#26262c", [-4.9, 1.12, 6], [1.7, 0.04, 0.56]);
  kit.cyl("metal", "#8c8f98", [-4.9, 1.7, 7.0], 0.02, 1.8, [0, 0, Math.PI / 2]);
  [
    "#26262e",
    "#4a3a2a",
    "#1c1c22",
    "#5a2a3a",
    "#2a3a3e",
    "#38322c",
    "#222a36",
    "#4a2a2a",
  ].forEach((c, i) =>
    kit.box("matte", c, [-5.65 + i * 0.22, 1.2, 7.0], [0.2, 0.95, 0.12]),
  );
  kit.mat(
    sign(
      "pl-coat",
      128,
      40,
      (ctx, w, h) => {
        ctx.fillStyle = "#0e0e12";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#ff5fb0";
        ctx.textAlign = "center";
        ctx.font = `700 ${h * 0.55}px ${PRINT}`;
        ctx.fillText("COAT CHECK", w / 2, h * 0.7);
      },
      1.0,
    ),
    FACE,
    [-4.9, 2.0, 6.28],
    [1.2, 0.38, 1],
  );

  // ---- the entrance: an ID stand and a velvet rope lane ----
  kit.box("matte", "#17171c", [1.5, 0.55, 6.3], [0.5, 1.1, 0.4]);
  kit.box("glow", glow(CYAN, 1.2), [1.5, 1.12, 6.3], [0.3, 0.012, 0.2]);
  for (const z of [5.0, 6.6]) {
    kit.cyl("metal", BRASS, [3.4, 0.45, z], 0.05, 0.9);
    kit.cyl("metal", BRASS, [3.4, 0.01, z], 0.3, 0.02);
    kit.sphere("metal", BRASS, [3.4, 0.92, z], [0.09, 0.09, 0.09]);
  }
  kit.cyl("matte", "#8a0f2a", [3.4, 0.82, 5.8], 0.04, 1.6, [Math.PI / 2, 0, 0]);
  // a steel exit door and a lit sign on the right wall
  kit.box(
    "metal",
    "#5a5c64",
    onWall("E", 4.9, 1.05, 0.05),
    sized("E", 1.0, 2.1, 0.1),
  );
  kit.box(
    "metal",
    "#b0b2ba",
    onWall("E", 4.6, 1.0, 0.11),
    sized("E", 0.5, 0.04, 0.03),
  );
  exitSign(kit, onWall("E", 4.9, 2.4, 0.06), WALL_YAW.E);
  exitSign(kit, onWall("W", 5.8, 2.4, 0.06), WALL_YAW.W);
  // restrooms, west wall past the bar
  kit.mat(
    sign("pl-wc", 128, 48, (ctx, w, h) => {
      ctx.fillStyle = "#0e0e12";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#c8c8d4";
      ctx.textAlign = "center";
      ctx.font = `700 ${h * 0.42}px ${PRINT}`;
      ctx.fillText("RESTROOMS →", w / 2, h * 0.66);
    }),
    FACE,
    onWall("W", -3.9, 2.5, 0.04),
    [0.9, 0.34, 1],
    [0, WALL_YAW.W, 0],
  );

  // gig flyers over the banquettes and by the door
  [-4.4, -0.3, 4.2].forEach((z, i) =>
    poster(
      kit.batch,
      { x: IN_X - 0.03, y: 2.4, z, ry: WALL_YAW.E },
      i * 2,
      0.7,
      0.95,
    ),
  );
  poster(
    kit.batch,
    { x: -IN_X + 0.03, y: 2.3, z: 4.6, ry: WALL_YAW.W },
    5,
    0.6,
    0.8,
  );
}
