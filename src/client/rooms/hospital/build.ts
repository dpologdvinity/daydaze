// Daydaze Hospital as a real ward and corridor, built into one Kit: pale
// green walls over a teal wainscot with a wood handrail, a drop ceiling with
// cool fluorescent troffers, a ward bed with a monitor and an IV pole under
// a ceiling-track privacy curtain, a nurses' station counter, double doors
// to the patient rooms, a window with blinds, wayfinding signs, an AED, a
// hand sanitizer and a wet-floor sign. The south side stays open for the
// camera. Positions that matter to play (the bed, the counter, the waiting
// sofa) match the blockers in src/game/rooms.ts; models (sofa, chair,
// plant, wheelchair, crutches, medical box, fire alarm, clipboard) are
// placed in ../Hospital.tsx.

import * as THREE from "three";
import {
  CYL,
  DOWN,
  FACE,
  Kit,
  PRINT,
  UP,
  contactShadows,
  sign,
  troffer,
  wallClock,
  wearMaterial,
} from "../food/real/kit.ts";
import { WALL_YAW, exitSign, wallFrame } from "../real/bar.ts";
import {
  dropCeiling,
  placard,
  pleatedCurtain,
  textSign,
  wallBox,
  wallShell,
  type Dims,
} from "../real/civic.ts";
import { COLD } from "../real/shop.ts";

export const HEIGHT = 3.0;
export const DIMS: Dims = { halfX: 6, backZ: -4, frontZ: 4, height: HEIGHT };
const frame = wallFrame(6, -4);
const { onWall } = frame;

/** The ward bed's footprint matches the blocker box(-3.65, -3.1, -2.35, -0.9). */
export const BED = { x: -3, z0: -3.05, z1: -0.95 } as const;

const WALL = "#d3e9d9";
const TEAL = "#5f9a98";
const STEEL = "#aab2b4";

/** A glowing monitor screen: a green trace, heart rate and oxygen. */
const VITALS = sign(
  "hospital-vitals",
  192,
  128,
  (ctx, w, h) => {
    ctx.fillStyle = "#04120c";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#5dff9a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w * 0.62; x += 2) {
      const beat = x % 44;
      const y =
        beat < 6
          ? h * 0.32 - beat * 3
          : beat < 12
            ? h * 0.32 - 18 + (beat - 6) * 6
            : h * 0.32;
      if (x === 0) ctx.moveTo(x + 6, y);
      else ctx.lineTo(x + 6, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "#4cc9ff";
    ctx.beginPath();
    for (let x = 0; x <= w * 0.62; x += 3)
      ctx.lineTo(x + 6, h * 0.66 + Math.sin(x * 0.12) * 8);
    ctx.stroke();
    ctx.fillStyle = "#5dff9a";
    ctx.font = `700 ${h * 0.26}px ${PRINT}`;
    ctx.textAlign = "left";
    ctx.fillText("72", w * 0.7, h * 0.36);
    ctx.fillStyle = "#4cc9ff";
    ctx.fillText("98", w * 0.7, h * 0.78);
  },
  1.2,
);

/** Patient whiteboard: today's nurse and a goal, in marker. */
const WHITEBOARD = sign("hospital-board", 192, 128, (ctx, w, h) => {
  ctx.fillStyle = "#f2f4f2";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1c3d8c";
  ctx.font = `700 ${h * 0.13}px ${PRINT}`;
  ctx.textAlign = "left";
  ctx.fillText("Your nurse: Dee", 10, h * 0.2);
  ctx.fillStyle = "#222";
  ctx.font = `500 ${h * 0.11}px ${PRINT}`;
  ctx.fillText("Goal: walk the hall", 10, h * 0.42);
  ctx.fillText("Diet: soft foods", 10, h * 0.6);
  ctx.fillStyle = "#c2271f";
  ctx.fillText("Call button is on the rail", 10, h * 0.82);
});

const WAYFINDING = textSign(
  "hospital-way",
  128,
  160,
  "#17506a",
  "#ffffff",
  ["Emergency  ↑", "Radiology  →", "Pharmacy  ←", "Cafeteria  →"],
  { frame: "#d9eef2" },
);
const NURSES = textSign("hospital-nurses", 256, 64, "#17506a", "#ffffff", [
  "NURSES' STATION",
]);
const DOOR_PLATE = textSign(
  "hospital-doors",
  128,
  48,
  "#e8eceb",
  "#1c3d3b",
  ["PATIENT ROOMS"],
  { frame: "#8aa3a1" },
);
const HANDS = textSign(
  "hospital-hands",
  96,
  128,
  "#f1f6f6",
  "#17506a",
  ["Wash your", "hands", "20 seconds"],
  { frame: "#17506a" },
);
const NAME = textSign("hospital-name", 256, 44, "#ffffff", "#17506a", [
  "DAYDAZE CARE",
]);
const AED = textSign("hospital-aed", 64, 64, "#2f8f4e", "#ffffff", ["AED"]);

/** One caster-wheeled ward bed with the head raised, a blanket and rails. */
function wardBed(kit: Kit) {
  const { x, z0, z1 } = BED;
  const zc = (z0 + z1) / 2;
  const len = z1 - z0;
  // frame and casters
  kit.box("metal", STEEL, [x, 0.4, zc], [0.86, 0.08, len - 0.1]);
  for (const sx of [-0.36, 0.36])
    for (const sz of [z0 + 0.15, z1 - 0.15]) {
      kit.cyl("matte", "#2a2d30", [x + sx, 0.07, sz], 0.12, 0.05, [
        0,
        0,
        Math.PI / 2,
      ]);
      kit.cyl("metal", STEEL, [x + sx, 0.22, sz], 0.035, 0.28);
    }
  // mattress: flat foot section, head section raised
  kit.box("matte", "#e9eef0", [x, 0.52, zc + 0.3], [0.84, 0.16, 1.15]);
  kit.box(
    "matte",
    "#e9eef0",
    [x, 0.72, z0 + 0.46],
    [0.84, 0.14, 0.78],
    [0.5, 0, 0],
  );
  // blanket over the legs, folded back at the top
  kit.box("matte", "#8fc0d0", [x, 0.64, zc + 0.35], [0.88, 0.1, 0.95]);
  kit.box("matte", "#f4f6f6", [x, 0.7, zc - 0.12], [0.88, 0.04, 0.2]);
  kit.box(
    "matte",
    "#f7f9f9",
    [x, 0.92, z0 + 0.34],
    [0.5, 0.1, 0.3],
    [0.5, 0, 0],
  );
  // headboard and footboard panels, pale laminate
  kit.box("matte", "#cdb48f", [x, 0.78, z0 - 0.03], [0.9, 0.7, 0.05]);
  kit.box("matte", "#cdb48f", [x, 0.62, z1 + 0.03], [0.9, 0.42, 0.05]);
  // half rails with a call-button grip
  for (const sx of [-0.45, 0.45]) {
    kit.box("metal", STEEL, [x + sx, 0.84, z0 + 0.8], [0.03, 0.04, 0.9]);
    kit.box("metal", STEEL, [x + sx, 0.7, z0 + 0.8], [0.03, 0.03, 0.9]);
    for (const dz of [0.4, 1.2])
      kit.box("metal", STEEL, [x + sx, 0.74, z0 + dz], [0.03, 0.2, 0.03]);
  }
  kit.box("gloss", "#e6e8ea", [x + 0.47, 0.8, z0 + 1.35], [0.04, 0.05, 0.1]);
  kit.sphere(
    "glow",
    "#ff5b4a",
    [x + 0.495, 0.8, z0 + 1.35],
    [0.03, 0.03, 0.03],
  );
}

/** The IV pole with a hanging bag and a drip line to the bed. */
function ivPole(kit: Kit, x: number, z: number) {
  kit.cyl("metal", STEEL, [x, 0.95, z], 0.03, 1.9);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    kit.box(
      "metal",
      STEEL,
      [x + Math.cos(a) * 0.15, 0.04, z + Math.sin(a) * 0.15],
      [0.3, 0.025, 0.04],
      [0, -a, 0],
    );
  }
  kit.box("metal", STEEL, [x, 1.88, z], [0.4, 0.025, 0.025]);
  for (const dx of [-0.16, 0.16]) {
    kit.box("gloss", "#dff0f2", [x + dx, 1.66, z], [0.13, 0.26, 0.05]);
    kit.box("matte", "#4f7fa8", [x + dx, 1.74, z + 0.026], [0.09, 0.04, 0.004]);
  }
  kit.cyl("matte", "#cfe3e6", [x - 0.16, 1.4, z], 0.012, 0.28);
  kit.cyl(
    "matte",
    "#cfe3e6",
    [x - 0.3, 1.25, z - 0.15],
    0.01,
    0.4,
    [0.7, 0, 0.75],
  );
}

/** A wall bed-head: a medical gas rail, outlets, an exam light and the vitals monitor. */
function bedHead(kit: Kit) {
  const x = BED.x;
  kit.box("metal", "#d4d8d8", onWall("N", x, 1.35, 0.06), [1.7, 0.2, 0.12]);
  for (const [dx, c] of [
    [-0.6, "#5cc46a"],
    [-0.35, "#4c8fe0"],
    [-0.1, "#f2f2f2"],
  ] as const) {
    kit.cyl("matte", c, onWall("N", x + dx, 1.35, 0.13), 0.07, 0.03, [
      Math.PI / 2,
      0,
      0,
    ]);
  }
  for (const dx of [0.15, 0.3, 0.45, 0.6])
    kit.box(
      "matte",
      "#2a2d30",
      onWall("N", x + dx, 1.35, 0.125),
      [0.08, 0.08, 0.02],
    );
  // wall-mounted monitor on an arm
  kit.box("matte", "#e4e7e7", onWall("N", x, 1.95, 0.09), [0.62, 0.42, 0.08]);
  placard(kit, frame, "N", x, 1.95, [0.54, 0.34], VITALS, 0.135);
  kit.box("metal", STEEL, onWall("N", x, 1.7, 0.05), [0.04, 0.3, 0.04]);
  // exam light bar over the bed
  kit.box("matte", "#e4e7e7", onWall("N", x, 2.45, 0.08), [1.1, 0.07, 0.1]);
  kit.piece("glow", DOWN, COLD, onWall("N", x, 2.41, 0.12), [1.0, 1, 0.06]);
}

/** The bedside cabinet with a water jug, cups and tissues. */
function cabinet(kit: Kit, x: number, z: number) {
  kit.box("matte", "#e7ebea", [x, 0.4, z], [0.5, 0.8, 0.46]);
  for (const y of [0.6, 0.28]) {
    kit.box("matte", "#cbd3d2", [x + 0.001, y, z + 0.232], [0.44, 0.3, 0.012]);
    kit.box("metal", STEEL, [x, y + 0.1, z + 0.242], [0.18, 0.02, 0.02]);
  }
  kit.box("matte", "#d8dfdf", [x, 0.81, z], [0.54, 0.03, 0.5]);
  kit.piece("gloss", CYL, "#bcdde8", [x - 0.1, 0.94, z], [0.11, 0.22, 0.11]);
  kit.piece(
    "gloss",
    CYL,
    "#dff0f4",
    [x + 0.08, 0.86, z + 0.1],
    [0.06, 0.07, 0.06],
  );
  kit.box("matte", "#e8dfc9", [x + 0.12, 0.86, z - 0.08], [0.2, 0.06, 0.1]);
}

/** The nurses' station counter: teal laminate front, cream ledge, a computer and a phone. */
function counter(kit: Kit) {
  const x = 3;
  kit.box("matte", TEAL, [x, 0.5, -2.7], [2.0, 1.0, 0.9]);
  kit.box("matte", "#e6e0d0", [x, 1.04, -2.78], [2.1, 0.06, 0.8]);
  kit.box("matte", "#e6e0d0", [x, 1.14, -2.4], [2.1, 0.07, 0.3]);
  kit.box("matte", "#2f6866", [x, 0.9, -2.24], [1.96, 0.06, 0.02]);
  kit.box("matte", "#ced8d6", [x, 0.12, -2.25], [2.0, 0.24, 0.02]);
  // monitor, keyboard, phone, sanitizer, tissue box
  kit.box("matte", "#202325", [x - 0.45, 1.34, -2.88], [0.52, 0.32, 0.03]);
  kit.piece("glow", FACE, "#cfe7f5", [x - 0.45, 1.34, -2.864], [0.48, 0.28, 1]);
  kit.box("matte", "#202325", [x - 0.45, 1.12, -2.88], [0.05, 0.1, 0.05]);
  kit.box("matte", "#2d3033", [x - 0.45, 1.09, -2.62], [0.4, 0.02, 0.14]);
  kit.box("matte", "#1b1d1f", [x + 0.4, 1.1, -2.7], [0.2, 0.06, 0.22]);
  kit.box("matte", "#1b1d1f", [x + 0.36, 1.15, -2.75], [0.06, 0.05, 0.14]);
  kit.cyl("gloss", "#e9eef0", [x + 0.78, 1.2, -2.5], 0.07, 0.18);
  kit.box("matte", "#dfe8f4", [x + 0.55, 1.22, -2.5], [0.18, 0.1, 0.1]);
}

/** A privacy curtain on a ceiling track, bunched at both ends of its run. */
function privacyCurtain(kit: Kit) {
  const y: readonly [number, number] = [0.32, 2.3];
  // the track: a flat strip, so it is only seen from below
  kit.piece("metal", DOWN, "#c9cccc", [-3.9, 2.32, -3.55], [3.2, 1, 0.04]);
  kit.piece("metal", DOWN, "#c9cccc", [-2.2, 2.32, -2.3], [0.04, 1, 2.6]);
  // bunched curtain at the north-east and south-west ends of the track
  pleatedCurtain(kit, [-2.2, -3.8], [-2.2, -3.2], y, "#79b1bd", "#e8eeee");
  pleatedCurtain(kit, [-5.4, -3.55], [-4.7, -3.55], y, "#79b1bd", "#e8eeee");
}

/** A window on the west wall with half-drawn venetian blinds. */
function westWindow(kit: Kit) {
  const z = 1.5;
  const y = 1.55;
  kit.box(
    "matte",
    "#e7ebea",
    onWall("W", z, y, 0.04),
    frame.sized("W", 1.9, 1.5, 0.08),
  );
  kit.piece(
    "glow",
    FACE,
    new THREE.Color("#bfe0f5").multiplyScalar(1.15),
    onWall("W", z, y, 0.085),
    [1.7, 1.3, 1],
    [0, WALL_YAW.W, 0],
  );
  // slats: the top half drawn, a cord down one side
  for (let i = 0; i < 12; i++)
    kit.box(
      "matte",
      "#e5e2d6",
      onWall("W", z, y + 0.62 - i * 0.045, 0.1),
      frame.sized("W", 1.7, 0.03, 0.02),
    );
  kit.box(
    "matte",
    "#d8d4c6",
    onWall("W", z, y + 0.69, 0.1),
    frame.sized("W", 1.74, 0.05, 0.06),
  );
  kit.box(
    "matte",
    "#cfd3d1",
    onWall("W", z, y - 0.76, 0.1),
    frame.sized("W", 1.96, 0.05, 0.14),
  );
}

/** The double doors on the back wall, with a plate, push bars and an exit sign. */
function doubleDoors(kit: Kit) {
  const a = -0.4;
  kit.box("metal", "#7a8584", onWall("N", a, 1.06, 0.04), [2.0, 2.12, 0.08]);
  for (const side of [-1, 1]) {
    const ax = a + side * 0.46;
    kit.box("matte", "#b9a07a", onWall("N", ax, 1.0, 0.07), [0.88, 2.0, 0.05]);
    kit.box("matte", "#8b9391", onWall("N", ax, 0.2, 0.1), [0.84, 0.4, 0.015]);
    kit.box("gloss", "#2b3a3d", onWall("N", ax, 1.55, 0.1), [0.3, 0.7, 0.015]);
    kit.box(
      "metal",
      "#cfd2d2",
      onWall("N", ax - side * 0.34, 1.0, 0.12),
      [0.03, 0.5, 0.03],
    );
  }
  kit.box("matte", "#4a5352", onWall("N", a, 1.0, 0.1), [0.02, 2.0, 0.02]);
  placard(kit, frame, "N", a, 2.34, [0.8, 0.3], DOOR_PLATE, 0.05);
  exitSign(kit, onWall("N", a, 2.62, 0.05));
}

/** Wall furniture on the walls the camera sees: sanitizers, the AED cabinet,
 * the wayfinding board, posters and the hospital's name. */
function wallKit(kit: Kit) {
  // hand sanitizer dispensers: by the doors and down the west wall
  for (const [wall, a, y] of [
    ["N", 1.25, 1.2],
    ["W", -1.7, 1.2],
  ] as const) {
    wallBox(kit, frame, wall, "matte", "#eef2f2", a, y, 0.1, 0.22, 0.09);
    wallBox(
      kit,
      frame,
      wall,
      "matte",
      "#4f9bd4",
      a,
      y - 0.06,
      0.07,
      0.04,
      0.11,
    );
  }
  // AED cabinet
  wallBox(kit, frame, "W", "matte", "#e9ecec", -0.7, 1.45, 0.4, 0.4, 0.14);
  placard(kit, frame, "W", -0.7, 1.5, [0.2, 0.2], AED, 0.145);
  // the hospital's name in lettering over the west wall's rail
  placard(kit, frame, "W", -1.7, 2.45, [1.7, 0.3], NAME, 0.03);
  // wayfinding board and a poster on the west wall
  placard(kit, frame, "W", 3.3, 1.9, [0.9, 1.1], WAYFINDING);
  placard(kit, frame, "W", -2.9, 1.75, [0.45, 0.6], HANDS);
  // patient whiteboard beside the bed
  placard(kit, frame, "N", -5.1, 1.8, [0.9, 0.6], WHITEBOARD, 0.04);
  wallBox(kit, frame, "N", "metal", STEEL, -5.1, 1.8, 0.96, 0.66, 0.03);
  // nurses' station sign and the clock over the counter
  placard(kit, frame, "N", 3.0, 2.45, [1.4, 0.35], NURSES, 0.04);
  wallClock(kit, onWall("N", 4.7, 2.4, 0));
}

/** Foot-traffic wear, contact shadows and the guide stripes down the hall. */
function floorDetail(kit: Kit) {
  kit.mat(wearMaterial(), UP, [0, 0.006, 1.2], [3.2, 1, 7]);
  kit.mat(wearMaterial(), UP, [3, 0.006, -1.6], [3.5, 1, 2.2]);
  // the colored wayfinding lines hospitals paint on the floor
  kit.piece("matte", UP, "#2f9e96", [0.55, 0.007, 0.4], [0.1, 1, 6.6]);
  kit.piece("matte", UP, "#e0b43a", [0.72, 0.007, 0.4], [0.1, 1, 6.6]);
  contactShadows(kit, [
    [BED.x, -2, 1.5, 2.6],
    [3, -2.7, 2.6, 1.4],
    [4.8, 1, 1.3, 2.4],
  ]);
}

/** A yellow A-frame wet-floor sign, standing by the counter. */
function wetFloorSign(kit: Kit, x: number, z: number) {
  for (const s of [-1, 1])
    kit.box(
      "matte",
      "#f2c515",
      [x, 0.3, z + s * 0.07],
      [0.34, 0.6, 0.015],
      [s * 0.2, 0, 0],
    );
  kit.mat(
    textSign("hospital-wet", 64, 64, "#f2c515", "#222", [
      "CAUTION",
      "WET FLOOR",
    ]),
    FACE,
    [x, 0.33, z + 0.115],
    [0.28, 0.4, 1],
    [-0.2, 0, 0],
  );
}

/** Adds the hospital's shell, fittings and furniture to `kit`. */
export function buildHospital(kit: Kit) {
  wallShell(kit, frame, DIMS, {
    wall: WALL,
    wainscot: TEAL,
    rail: "#c8a77c",
    base: "#2d4a4a",
  });
  dropCeiling(kit, DIMS);
  for (const x of [-4, 0, 4])
    for (const z of [-2.6, 0.2, 2.8])
      troffer(kit, [x, HEIGHT, z], [1.2, 0.6], COLD);
  wardBed(kit);
  ivPole(kit, -2.2, -2.55);
  bedHead(kit);
  cabinet(kit, -4.5, -3.55);
  counter(kit);
  privacyCurtain(kit);
  westWindow(kit);
  doubleDoors(kit);
  wallKit(kit);
  floorDetail(kit);
  wetFloorSign(kit, 1.5, -1.8);
}
