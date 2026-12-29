// The Coconut Grove as a classic tiki bar, built into one Kit: bamboo and
// tapa-cloth walls, a low thatch ceiling on bamboo beams, a bamboo-clad bar
// under a thatch canopy with a shelf of tiki mugs, a drinks board (rum
// grogs at 18+, fruit coolers at 13+), blowfish and wooden lanterns, carved totems and masks, peacock chairs, rattan lounges round a
// fire bowl, torches, and the open back onto the sunset. Torch and fire
// flames use the shared FLAME material so TikiBar can flicker them all at
// once. The south side stays open for the camera. Note the "grog list" board
// names cocktails and prices and is not tier-aware (unlike the bottle labels),
// so every age reads it.

import * as THREE from "three";
import {
  BAR,
  BOUNDS,
  FIRE,
  LOUNGES,
  menuBoard,
} from "../../../../game/venues/nightlife/tikiBar.ts";
import { activeTier } from "../../../../game/core/age.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  CONE,
  CYL,
  DOWN,
  FACE,
  Kit,
  UP,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import { boardSign, lightPool, WALL_YAW, wallFrame } from "../../real/bar.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";

// Room bounds in meters: x0/x1 west/east, z0 north (the open back), z1 south.
const { x0, x1, z0, z1 } = BOUNDS;
/** Ceiling height in meters (the thatch). */
export const HEIGHT = 3.2;
const frame = wallFrame(x1, z0);
// wall placement helpers: "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Room width (x) and depth (z), meters. */
const LEN = x1 - x0;
const SIDE = z1 - z0;

/** Torch and fire flames share this material; TikiBar flickers its color. */
export const FLAME = new THREE.MeshBasicMaterial({
  color: hdr("#ff9a2e", 3),
  toneMapped: false,
});
// Materials: bamboo and plank walls, polished bar top, rattan and cushions
// for the lounges, the thatch (ceiling faces down only; the canopy is double
// sided), a carved-tiki totem print and tapa cloth.
const BAMBOO = surface("bamboo_wall", { scale: 0.7, color: "#b08a58" });
const PLANKS = surface("wood_plank_wall", {
  scale: 0.6,
  color: "#4a2c18",
  roughness: 0.7,
});
const TOP = surface("wood_veneer", {
  scale: 1.2,
  color: "#5a3418",
  roughness: 0.4,
});
const RATTAN = surface("wicker_weave", {
  scale: 1.2,
  color: "#a07a48",
  roughness: 0.8,
});
const CUSHION = surface("fabric_leather_02", {
  scale: 1,
  color: "#8a2a22",
  roughness: 0.7,
});
const POLE = new THREE.MeshStandardMaterial({
  color: "#7a5a2a",
  roughness: 0.6,
});
const STRAW = canvasTex(256, 256, (ctx) => {
  ctx.fillStyle = "#6a4c28";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = (i * 97) % 256;
    const y = (i * 61) % 256;
    const l = 30 + ((i * 13) % 40);
    ctx.strokeStyle =
      ["#a07c44", "#84602c", "#b89458", "#503818"][i % 4] ?? "#84602c";
    ctx.lineWidth = 1 + (i % 2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 5) - 2), y + l);
    ctx.stroke();
  }
});
const THATCH = new THREE.MeshStandardMaterial({
  map: STRAW,
  roughness: 0.95,
  side: THREE.DoubleSide,
});
// the ceiling faces down only, so the camera above sees in through it
const CEILING = new THREE.MeshStandardMaterial({ map: STRAW, roughness: 0.95 });
const TIKI = new THREE.MeshStandardMaterial({
  map: canvasTex(128, 256, (ctx) => {
    ctx.fillStyle = "#5a3418";
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = "#2a1408";
    ctx.fillRect(14, 40, 100, 12);
    ctx.beginPath();
    ctx.ellipse(40, 80, 16, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(88, 80, 16, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e0c890";
    ctx.beginPath();
    ctx.arc(40, 82, 6, 0, Math.PI * 2);
    ctx.arc(88, 82, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a1408";
    ctx.fillRect(56, 96, 16, 40);
    ctx.fillRect(20, 150, 88, 34);
    ctx.fillStyle = "#e0c890";
    for (let x = 26; x < 104; x += 12) ctx.fillRect(x, 156, 8, 10);
    ctx.fillStyle = "#2a1408";
    for (const y of [12, 210, 236]) ctx.fillRect(0, y, 128, 6);
  }),
  roughness: 0.8,
});
// tapa cloth: bark-brown with bands of black triangles and diamonds
const TAPA = new THREE.MeshStandardMaterial({
  map: canvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = "#a8845a";
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = "#2a1a10";
      for (const y of [8, 64, 120]) ctx.fillRect(0, y - 3, 128, 6);
      for (let x = 0; x < 128; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, 20);
        ctx.lineTo(x + 8, 52);
        ctx.lineTo(x + 16, 20);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + 8, 76);
        ctx.lineTo(x + 16, 92);
        ctx.lineTo(x + 8, 108);
        ctx.lineTo(x, 92);
        ctx.fill();
      }
    },
    [6, 1],
  ),
  roughness: 0.95,
});
/** Unit plane for the wall masks (scaled per use). */
const PLANE = new THREE.PlaneGeometry(1, 1);
/** Tiki mug glaze colors (sRGB hex), cycled along the shelf. */
const MUGS = ["#4a2a18", "#8a3a22", "#1a1210", "#2a5a4a", "#a8782a"];

/** The mug shelf's height in meters (used only here). */
export const MUG_Y = 2.2;
/** z (meters) of the back counter behind the bar; TikiBar.tsx stands its bottle rows there. */
export const BACK_Z = -5.15;

/**
 * Adds the tiki bar's shell, bar, lounges, fire bowl and dressing to `kit`:
 * thatch ceiling with beams, bamboo and tapa walls, the open back rail, the
 * bamboo bar under its thatch canopy with the mug shelf and sign, blowfish
 * lamps, totems and masks, the grog list, torches, glass floats, the rattan
 * lounges, the fire bowl and two peacock chairs.
 */
export function buildTiki(kit: Kit) {
  kit.mat(CEILING, DOWN, [0, HEIGHT, 0], [LEN + 0.6, 1, SIDE + 0.6]);
  // bamboo beams under the thatch (none over the front: they'd cross the view)
  for (let z = z0 + 1; z < 2; z += 2.4)
    kit.piece("matte", DOWN, "#6a4a22", [0, HEIGHT - 0.01, z], [LEN, 1, 0.3]);

  // side walls: bamboo below, tapa cloth above, a bamboo rail between
  for (const wall of ["W", "E"] as const) {
    kit.mat(
      BAMBOO,
      BOX,
      onWall(wall, 0, HEIGHT / 2, -0.15),
      sized(wall, SIDE, HEIGHT, 0.3),
    );
    kit.mat(
      TAPA,
      BOX,
      onWall(wall, 0, 2.3, 0.01),
      sized(wall, SIDE - 0.4, 1.4, 0.03),
    );
    kit.mat(
      POLE,
      CYL,
      onWall(wall, 0, 1.55, 0.06),
      [0.1, SIDE, 0.1],
      [Math.PI / 2, 0, 0],
    );
  }
  // the open back: posts, a rail with balusters, and the sunset beyond
  for (let x = x0; x <= x1; x += LEN / 4)
    kit.mat(POLE, CYL, [x, HEIGHT / 2, z0], [0.26, HEIGHT, 0.26]);
  kit.mat(POLE, BOX, [0, 0.95, z0], [LEN, 0.1, 0.14]);
  for (let x = x0 + 0.5; x < x1; x += 0.5)
    kit.mat(POLE, CYL, [x, 0.45, z0], [0.06, 0.9, 0.06]);

  kit.mat(wearMaterial(), UP, [-1, 0.006, -1.4], [9, 1, 2.4]);
  kit.mat(wearMaterial(), UP, [0, 0.006, 4], [7, 1, 3]);
  lightPool(kit, [-1, -2.2], 8, "#ff8a3a", 0.16);
  lightPool(kit, [FIRE[0], FIRE[1]], 6, "#ff7a2a", 0.18);

  // ---- the bar: bamboo front, a polished top, thatch canopy on posts ----
  const bw = BAR.x1 - BAR.x0;
  const bx = (BAR.x0 + BAR.x1) / 2;
  const bz = (BAR.z0 + BAR.z1) / 2;
  kit.mat(BAMBOO, BOX, [bx, 0.51, bz], [bw, 1.02, BAR.z1 - BAR.z0]);
  for (let x = BAR.x0 + 0.4; x < BAR.x1; x += 0.8)
    kit.mat(POLE, CYL, [x, 0.5, BAR.z1 + 0.02], [0.07, 1.0, 0.07]);
  kit.mat(TOP, BOX, [bx, 1.06, bz], [bw + 0.2, 0.07, 1]);
  kit.mat(RATTAN, BOX, [bx, 1.0, BAR.z1 + 0.04], [bw + 0.2, 0.1, 0.1]);
  kit.mat(PLANKS, BOX, [bx, 0.475, BACK_Z], [bw, 0.95, 0.5]);
  kit.mat(TOP, BOX, [bx, 1.68, BACK_Z - 0.05], [bw, 0.04, 0.4]);
  kit.mat(TOP, BOX, [bx, MUG_Y - 0.02, BACK_Z - 0.05], [bw, 0.04, 0.3]);
  kit.mat(PLANKS, BOX, [bx, 1.5, -5.45], [bw, 3.0, 0.1]);
  for (const x of [BAR.x0 - 0.2, BAR.x1 + 0.2])
    for (const z of [BAR.z1 + 0.1, -5.3])
      kit.mat(POLE, CYL, [x, 1.5, z], [0.22, 3, 0.22]);
  kit.mat(
    THATCH,
    new THREE.ConeGeometry(1, 1, 4, 1, true).rotateY(Math.PI / 4),
    [bx, 2.85, -4.1],
    [bw * 0.85, 0.7, 2.4],
  );
  // a row of tiki mugs on the top shelf
  for (let i = 0; i < 18; i++) {
    const x = BAR.x0 + 0.4 + i * ((bw - 0.8) / 17);
    kit.cyl(
      "gloss",
      MUGS[i % MUGS.length] ?? "#4a2a18",
      [x, MUG_Y + 0.07, BACK_Z - 0.05],
      0.1,
      0.14 + (i % 3) * 0.015,
    );
  }
  // the carved bar sign over the shelf: weathered wood, gold carved letters
  kit.mat(
    sign(
      "tk-sign",
      256,
      64,
      (ctx, w, h) => {
        ctx.fillStyle = "#4a2c18";
        ctx.fillRect(0, 0, w, h);
        for (let y = 6; y < h; y += 9) {
          ctx.fillStyle = "rgba(0,0,0,0.2)";
          ctx.fillRect(0, y, w, 2);
        }
        ctx.fillStyle = "#e8c070";
        ctx.textAlign = "center";
        ctx.font = `800 ${h * 0.5}px 'Impact', 'Arial Black', sans-serif`;
        ctx.fillText("COCONUT GROVE", w / 2, h * 0.66);
      },
      0.45,
    ),
    FACE,
    [bx, 2.75, -5.38],
    [2.8, 0.6, 1],
  );
  // blowfish lamps on cords over the bar
  for (const x of [-3.6, -1.4, 0.8, 2.6]) blowfish(kit, [x, HEIGHT, -3.0], 1.0);

  // ---- tiki totems by the door, carved masks and surfboards on the walls ----
  for (const x of [-1.8, 1.8]) {
    kit.mat(
      TIKI,
      new THREE.CylinderGeometry(0.5, 0.56, 1, 14),
      [x, 1.2, z1 - 0.5],
      [0.64, 2.4, 0.64],
      [0, Math.PI, 0],
    );
    kit.mat(POLE, CYL, [x, 2.48, z1 - 0.5], [0.8, 0.16, 0.8]);
  }
  for (const [wall, a] of [
    ["W", -1.6],
    ["W", 3.8],
    ["E", -2.4],
    ["E", 3.0],
  ] as const)
    kit.mat(
      TIKI,
      PLANE,
      onWall(wall, a, 2.3, 0.04),
      [0.4, 0.8, 1],
      [0, WALL_YAW[wall], 0],
    );
  ["#a83a2a", "#2a6a6a", "#b88a2a", "#6a3a1a"].forEach((c, i) =>
    kit.piece(
      "gloss",
      new THREE.SphereGeometry(1, 16, 10),
      c,
      onWall("W", -3.2 + i * 1.7, 1.2, 0.1),
      [0.05, 0.9, 0.24],
      [0, 0, 0.1 * (i % 2 ? 1 : -1)],
    ),
  );
  // the drinks menu on a bamboo frame, east wall by the bar
  const menu = menuBoard(activeTier());
  kit.mat(
    boardSign(`tk-menu-${activeTier()}`, menu.title, menu.lines, {
      bg: "#e8d8a8",
      ink: "#3a2410",
      w: 320,
      h: 400,
    }),
    FACE,
    onWall("E", -3.6, 1.6, 0.04),
    [0.8, 1.0, 1],
    [0, WALL_YAW.E, 0],
  );
  for (const [da, dy, w, h] of [
    [0, 0.52, 0.9, 0.05],
    [0, -0.52, 0.9, 0.05],
    [-0.42, 0, 0.05, 1.05],
    [0.42, 0, 0.05, 1.05],
  ] as const)
    kit.mat(
      POLE,
      BOX,
      onWall("E", -3.6 + da, 1.6 + dy, 0.05),
      sized("E", w, h, 0.05),
    );

  // ---- torches round the walls, flames on top ----
  const torches: [number, number][] = [
    [x0 + 0.4, -4],
    [x0 + 0.4, 0],
    [x0 + 0.4, 4],
    [x1 - 0.4, -4],
    [x1 - 0.4, 5.5],
    [x0 + 0.6, z0 + 0.4],
    [x1 - 0.6, z0 + 0.4],
  ];
  for (const [x, z] of torches) {
    kit.mat(POLE, CYL, [x, 0.95, z], [0.09, 1.9, 0.09]);
    kit.cyl("metal", "#2a2420", [x, 1.98, z], 0.16, 0.22);
    kit.mat(FLAME, CONE, [x, 2.24, z], [0.16, 0.3, 0.16]);
  }
  // glass fishing floats over the floor: amber and green only
  let k = 0;
  for (let x = x0 + 2; x < x1 - 1; x += 2.6)
    for (const z of [-0.6, 3]) {
      const drop = 0.6 + ((k * 37) % 5) * 0.1;
      kit.cyl("matte", "#2a1a10", [x, HEIGHT - drop / 2, z], 0.01, drop);
      kit.sphere(
        "glow",
        hdr(k % 2 ? "#ff9a2a" : "#4ac880", 0.9),
        [x, HEIGHT - drop - 0.12, z],
        [0.16, 0.16, 0.16],
      );
      k++;
    }

  // ---- rattan lounges round the fire bowl ----
  for (const {
    at: [x, z],
    yaw,
  } of LOUNGES) {
    const back = yaw === 0 ? -1 : 1;
    kit.mat(RATTAN, BOX, [x, 0.18, z + back * 0.05], [2.2, 0.36, 0.9]);
    kit.mat(CUSHION, BOX, [x, 0.41, z + back * 0.05], [2.1, 0.1, 0.8]);
    kit.mat(
      RATTAN,
      BOX,
      [x, 0.6, z + back * 0.45],
      [2.2, 0.8, 0.14],
      [back * 0.2, 0, 0],
    );
    for (const dx of [-0.6, 0.6])
      kit.mat(
        CUSHION,
        BOX,
        [x + dx, 0.62, z + back * 0.32],
        [0.5, 0.4, 0.1],
        [back * 0.25, 0, 0],
      );
  }
  kit.cyl("metal", "#2a2420", [FIRE[0], 0.22, FIRE[1]], 1.1, 0.45);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    kit.mat(
      FLAME,
      CONE,
      [FIRE[0] + Math.cos(a) * 0.18, 0.65, FIRE[1] + Math.sin(a) * 0.18],
      [0.28, 0.5 + (i % 2) * 0.2, 0.28],
    );
  }
  // two peacock chairs west of the fire bowl: a fan back on a rattan seat
  for (const z of [1.2, 3.2]) {
    kit.mat(RATTAN, CYL, [3.7, 0.38, z], [0.55, 0.08, 0.55]);
    kit.mat(POLE, CYL, [3.7, 0.19, z], [0.08, 0.38, 0.08]);
    kit.mat(
      RATTAN,
      CYL,
      [3.3, 0.95, z],
      [1.15, 0.05, 1.15],
      [0, 0, Math.PI / 2 - 0.15],
    );
    kit.mat(CUSHION, CYL, [3.7, 0.44, z], [0.5, 0.06, 0.5]);
  }
}

/** A blowfish lamp: a round spiky fish glowing amber, hung on a cord. */
function blowfish(
  kit: Kit,
  [x, y, z]: readonly [number, number, number],
  drop: number,
) {
  kit.cyl("matte", "#2a1a10", [x, y - drop / 2, z], 0.008, drop);
  kit.sphere(
    "glow",
    hdr("#ff8a2a", 0.7),
    [x, y - drop - 0.18, z],
    [0.34, 0.32, 0.34],
  );
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const t = ((i % 7) / 6) * 1.6 - 0.8;
    const r = Math.sqrt(1 - t * t * 0.5);
    const d = new THREE.Vector3(
      Math.cos(a) * r,
      t,
      Math.sin(a) * r,
    ).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      d,
    );
    const e = new THREE.Euler().setFromQuaternion(q);
    kit.piece(
      "matte",
      CONE,
      "#6a4a22",
      [x + d.x * 0.2, y - drop - 0.18 + d.y * 0.2, z + d.z * 0.2],
      [0.04, 0.1, 0.04],
      [e.x, e.y, e.z],
    );
  }
}
