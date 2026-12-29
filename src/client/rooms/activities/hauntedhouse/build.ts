// The Haunted House as a boardwalk walk-through haunt, built into one Kit:
// black-painted plywood corridors with panel seams, fake cobwebs, a painted
// plywood floor splattered with UV paint, red and green strobe pools, a violet
// blacklight and a hand-lettered "enter at your own risk" sign. The cheesecloth
// sheet ghosts and the scary-fair set pieces (a gothic bed, a cabinet, a
// statue and a dead tree) are placed in ../HauntedHouse.tsx. Walls come from
// the blockers in src/game/rooms.ts, so the route stays the same. Room
// meters; +x east, +z south (the back corners, with the webs, are north).

import * as THREE from "three";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  FACE,
  HAND,
  Kit,
  UP,
  seeded,
  sign,
} from "../../shops/food/real/kit.ts";
import { lightPool } from "../../real/bar.ts";
import { canvasTex } from "../../shared/materials.ts";

/** Wall height: plywood haunts run 2.4 to 3 m under a black cloth ceiling. */
export const WALL_H = 2.8;

/** One wall block: center (x, z) and size (`w` along x, `d` along z) on the floor plan, in meters. */
export type Wall = { x: number; z: number; w: number; d: number };

/** The wall plywood: a dark violet-gray wood texture. */
const PLY = surface("dark_wood", {
  scale: 1.1,
  color: "#85758f",
  roughness: 0.9,
});

/** Spider web (one shared material): fan lines and sagging arcs from the top-left corner, on a transparent 128 px canvas. */
const WEB = (() => {
  const m = new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, (ctx) => {
      ctx.strokeStyle = "rgba(230,230,240,0.55)";
      ctx.lineWidth = 1.2;
      const spokes = 7;
      for (let i = 0; i <= spokes; i++) {
        const a = (i / spokes) * (Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 180, Math.sin(a) * 180);
        ctx.stroke();
      }
      for (let r = 20; r < 130; r += 18) {
        ctx.beginPath();
        for (let i = 0; i <= spokes; i++) {
          const a = (i / spokes) * (Math.PI / 2);
          const sag = i === 0 || i === spokes ? 0 : -5;
          const x = Math.cos(a) * (r + sag);
          const y = Math.sin(a) * (r + sag);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  return m;
})();

/** Fluorescent paint splatter on a `w` by `h` px canvas: 46 magenta, lime, cyan and yellow blots with flicks on clear, from the seeded `seed` so it never changes. A new material each call. */
function splatter(w: number, h: number, seed: number) {
  const rnd = seeded(seed);
  return new THREE.MeshBasicMaterial({
    map: canvasTex(w, h, (ctx) => {
      ctx.clearRect(0, 0, w, h);
      const inks = ["#ff3fb4", "#8dff3a", "#34e0ff", "#ffe23a"];
      for (let i = 0; i < 46; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const r = 1.5 + rnd() * rnd() * 7;
        ctx.fillStyle = inks[Math.floor(rnd() * inks.length)] ?? "#ff3fb4";
        ctx.globalAlpha = 0.45 + rnd() * 0.3;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        // flicks thrown off the blot
        for (let k = 0; k < 4; k++) {
          const a = rnd() * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(
            x + Math.cos(a) * r * 1.8,
            y + Math.sin(a) * r * 1.8,
            r * 0.25,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    opacity: 0.5,
  });
}

/** The floor splatter (13 m by 11 m) and the wall blots, made once (module state, never disposed). */
const FLOOR_SPLAT = splatter(256, 224, 17);
const WALL_SPLAT = splatter(128, 96, 5);

/** The entrance sign: hand-lettered white paint on black plywood, with drips. */
const ENTER = sign("haunt-enter", 256, 56, (ctx, w, h) => {
  ctx.fillStyle = "#0c0a0e";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#e9e4d6";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let px = h * 0.4;
  ctx.font = `700 ${px}px ${HAND}`;
  const line = "ENTER AT YOUR OWN RISK";
  const wide = ctx.measureText(line).width;
  // shrink the lettering until the whole line fits the board
  if (wide > w * 0.92) {
    px = (px * w * 0.92) / wide;
    ctx.font = `700 ${px}px ${HAND}`;
  }
  ctx.fillText(line, w / 2, h * 0.46);
  for (const x of [0.12, 0.31, 0.5, 0.71, 0.9]) {
    ctx.fillRect(w * x, h * 0.66, 2, 5 + ((x * 100) % 9));
  }
});

/** Cobwebs in the four back corners, high up: [x, z, yaw, flip] of each
 * web's center. A web's fan starts at its top-left corner, so each is turned
 * and flipped until that corner sits in the room's corner. */
const WEBS: readonly (readonly [number, number, number, number])[] = [
  [-6.2, -5.89, 0, 1],
  [6.2, -5.89, 0, -1],
  [-6.89, -5.2, Math.PI / 2, -1],
  [6.89, -5.2, -Math.PI / 2, 1],
];

/** Adds the haunt's walls (one block per `walls` entry, with plywood seams and a black cap), cobwebs, floor and wall paint, light pools and the entrance sign to `kit`. */
export function buildHaunt(kit: Kit, walls: readonly Wall[]) {
  for (const w of walls) {
    kit.mat(PLY, BOX, [w.x, WALL_H / 2, w.z], [w.w, WALL_H, w.d]);
    // plywood sheets are 1.22 m wide: a dark seam at each joint, both faces
    const long = w.w > w.d;
    const len = long ? w.w : w.d;
    for (let s = -len / 2 + 1.22; s < len / 2 - 0.1; s += 1.22)
      kit.box(
        "matte",
        "#0a080c",
        long ? [w.x + s, WALL_H / 2, w.z] : [w.x, WALL_H / 2, w.z + s],
        long ? [0.018, WALL_H, w.d + 0.012] : [w.w + 0.012, WALL_H, 0.018],
      );
    // the top cap, painted black so a flat top never reads as bare wood
    kit.box("matte", "#120e14", [w.x, WALL_H + 0.005, w.z], [w.w, 0.01, w.d]);
  }
  // webs in the four back corners, high on the outer walls
  for (const [x, z, yaw, flip] of WEBS)
    kit.mat(WEB, FACE, [x, WALL_H - 0.7, z], [flip * 1.4, 1.4, 1], [0, yaw, 0]);
  // UV paint on the floor and a few blots on the walls
  kit.mat(FLOOR_SPLAT, UP, [0, 0.007, 0], [13, 1, 11]);
  kit.mat(WALL_SPLAT, FACE, [-3, 1.5, -5.89], [3, 2.2, 1]);
  kit.mat(WALL_SPLAT, FACE, [4.6, 1.4, -5.89], [3, 2.2, 1]);
  // the hand-lettered sign over the middle wall's front (a fixed spot: 1.23 m
  // south of the room origin, facing south)
  kit.mat(ENTER, FACE, [1.75, 2.42, 1.23], [3.2, 0.7, 1]);
  // strobe pools: red by the back bed, green in the middle corridor, violet by the door
  lightPool(kit, [-4.6, -4.5], 5, "#ff2a3a", 0.35);
  lightPool(kit, [2, -1.5], 4, "#33ff66", 0.22);
  lightPool(kit, [-4.5, 3.6], 4, "#8a5cff", 0.3);
}
