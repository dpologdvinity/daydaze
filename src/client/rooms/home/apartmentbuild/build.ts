// The rented one-bedroom flat's shell, as a real walk-up: a painted ceiling
// with a flush dome light and a smoke detector, an iron radiator under a
// double-hung window with a curtain rod, a skyline and fire escape beyond the
// glass, a second window with a room for an air conditioner, outlets, a light
// switch and a thermostat, and the practice shelf's boards and books. It only
// dresses the walls and ceiling; the floor stays the player's, and the
// furniture, carry and hotspot logic are in ../Apartment.tsx (which also draws
// the sky behind the back window, the trim and the curtains). Coordinates are
// room meters: x -4 to 4 and z -3 (the back wall, north) to 3, y up.

import * as THREE from "three";
import { DOWN, FACE, Kit, seeded } from "../../shops/food/real/kit.ts";
import { BOOK_COLORS } from "../../real/shop.ts";
import { canvasTex } from "../../shared/materials.ts";

/** The flat's floor runs x -4..4 and z -3..3; walls are 3 m high. */
const HEIGHT = 3;
/** The back window: its center (`x`, `y`) and size (`w` wide, `h` tall), in
 * meters; `Apartment.tsx` draws its sky and frame from the same numbers. */
const WIN = { x: -1.5, y: 1.7, w: 2, h: 1.2 } as const;
/** The painted trim and sash color. */
const IVORY = "#f1ebe0";

/** The view through the back window: a brick building across the street,
 * lit windows, a water tower and the black rails of a fire escape. The canvas
 * is clear above the roofline, so the sky behind shows through. */
const VIEW = new THREE.MeshBasicMaterial({
  map: canvasTex(256, 154, (ctx) => {
    ctx.clearRect(0, 0, 256, 154);
    const rnd = seeded(23);
    // the building across the street, the lower half of the pane
    ctx.fillStyle = "#4a3028";
    ctx.fillRect(0, 70, 256, 84);
    ctx.fillStyle = "#3a2420";
    ctx.fillRect(0, 70, 256, 5);
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 9; c++) {
        const lit = rnd() < 0.35;
        ctx.fillStyle = lit ? "#ffd48a" : "#1c2230";
        ctx.fillRect(8 + c * 27, 82 + r * 17, 14, 11);
      }
    // a water tower on the roofline
    ctx.fillStyle = "#3a2420";
    ctx.fillRect(196, 40, 22, 22);
    ctx.fillRect(194, 38, 26, 4);
    ctx.fillRect(198, 62, 3, 8);
    ctx.fillRect(213, 62, 3, 8);
    // the fire escape: platform and railing in black
    ctx.strokeStyle = "#101010";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 108);
    ctx.lineTo(256, 108);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    for (let x = 4; x < 256; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 108);
      ctx.lineTo(x, 148);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 126);
    ctx.lineTo(256, 126);
    ctx.stroke();
  }),
  transparent: true,
  toneMapped: false,
  depthWrite: false,
});

/** An iron column radiator: a header pipe, fins and two feet. */
function radiator(kit: Kit, x: number) {
  const z = -2.86;
  for (let i = 0; i < 12; i++)
    kit.box(
      "matte",
      "#ece8df",
      [x - 0.55 + i * 0.1, 0.4, z],
      [0.07, 0.5, 0.11],
    );
  kit.box("matte", "#e0dcd2", [x, 0.68, z], [1.2, 0.05, 0.12]);
  kit.box("matte", "#e0dcd2", [x, 0.14, z], [1.2, 0.05, 0.12]);
  for (const dx of [-0.5, 0.5])
    kit.box("matte", "#d8d4ca", [x + dx, 0.05, z], [0.08, 0.1, 0.1]);
  kit.cyl("metal", "#b9a47a", [x + 0.55, 0.78, z + 0.02], 0.03, 0.14);
}

/** The window's sash lines, lock rail and curtain rod on the back wall, and
 * the view in the glass. */
function backWindow(kit: Kit) {
  const { x, y, w, h } = WIN;
  // muntins: a cross over the glass, two sashes meeting at the lock rail
  kit.box("matte", IVORY, [x, y, -2.89], [0.04, h, 0.03]);
  kit.box("matte", IVORY, [x, y, -2.89], [w, 0.04, 0.03]);
  kit.box("matte", IVORY, [x, y - 0.15, -2.88], [w, 0.07, 0.04]);
  kit.box("metal", "#b9a47a", [x, y - 0.15, -2.85], [0.1, 0.03, 0.03]);
  // a curtain rod with finials above the casing
  kit.cyl("metal", "#2d2a28", [x, 2.5, -2.8], 0.025, w + 1.1, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (const s of [-1, 1])
    kit.sphere(
      "metal",
      "#2d2a28",
      [x + s * (w / 2 + 0.58), 2.5, -2.8],
      [0.07, 0.07, 0.07],
    );
  kit.mat(VIEW, FACE, [x, y - 0.05, -2.9], [w - 0.1, h - 0.1, 1]);
}

/** A second window in the west wall, with a sill and a casing. */
function westWindow(kit: Kit) {
  const z = 2;
  const y = 1.6;
  kit.box("matte", IVORY, [-3.93, y + 0.62, z], [0.08, 0.08, 1.5]);
  kit.box("matte", IVORY, [-3.93, y - 0.62, z], [0.14, 0.06, 1.5]);
  for (const dz of [-0.72, 0.72])
    kit.box("matte", IVORY, [-3.93, y, z + dz], [0.08, 1.2, 0.07]);
  kit.box("matte", IVORY, [-3.92, y, z], [0.04, 1.2, 0.04]);
  kit.box("matte", IVORY, [-3.92, y - 0.1, z], [0.04, 0.06, 1.4]);
}

/** Outlets, a switch, a thermostat, the ceiling with its flush dome light and
 * the smoke detector. */
function fittings(kit: Kit) {
  for (const [x, z, ry] of [
    [1.9, -2.94, 0],
    [-3.93, -1.6, Math.PI / 2],
  ] as const) {
    kit.box(
      "matte",
      "#f4f1ea",
      [x, 0.3, z],
      ry ? [0.02, 0.11, 0.07] : [0.07, 0.11, 0.02],
    );
  }
  kit.box("matte", "#f4f1ea", [-3.93, 1.25, 2.9], [0.02, 0.12, 0.07]);
  kit.box("matte", "#f4f1ea", [2.9, 1.45, -2.94], [0.1, 0.1, 0.03]);
  kit.box("glow", "#9ad0ff", [2.9, 1.46, -2.92], [0.05, 0.03, 0.01]);
  kit.piece("matte", DOWN, IVORY, [0, HEIGHT, 0], [8, 1, 6]);
  kit.cyl("matte", "#f2f2ee", [-2, HEIGHT - 0.03, 1.5], 0.16, 0.05);
  kit.piece("matte", DOWN, "#f6f4ee", [0, HEIGHT - 0.01, 0], [0.7, 1, 0.7]);
  kit.piece(
    "glow",
    DOWN,
    new THREE.Color("#fff0d0").multiplyScalar(1.4),
    [0, HEIGHT - 0.03, 0],
    [0.5, 1, 0.5],
  );
}

/** The practice shelf's boards, and a row of book spines on each but the top
 * one (the grow pots stand on it), on the shelf's front face. The shelf is the
 * box in `Apartment.tsx` at x 3.4, z -2.2. */
function shelfBooks(kit: Kit) {
  const [x, z] = [3.4, -1.95];
  const rnd = seeded(61);
  for (const y of [0.45, 0.95, 1.45, 1.95]) {
    kit.box("matte", "#6a4a30", [x, y, z + 0.015], [0.9, 0.03, 0.04]);
    if (y === 1.95) continue;
    let u = x - 0.4;
    while (u < x + 0.38) {
      const w = 0.03 + rnd() * 0.03;
      const hgt = 0.22 + rnd() * 0.18;
      const c =
        BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)] ?? "#a04040";
      kit.box(
        "matte",
        c,
        [u + w / 2, y + 0.015 + hgt / 2, z + 0.02],
        [w, hgt, 0.03],
      );
      u += w + 0.004;
    }
  }
}

/** Adds the flat's fittings, window view and shelf dressing to `kit`. */
export function buildFlat(kit: Kit) {
  radiator(kit, WIN.x);
  backWindow(kit);
  westWindow(kit);
  fittings(kit);
  shelfBooks(kit);
}
