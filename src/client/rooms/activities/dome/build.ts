// The Dome's fit-out beyond the court, hoop and fans: a lamella roof (a
// lattice of gray panels and steel ribs, with skylight panels glowing between
// them) over a ring truss hung with twelve banks of 5000 K metal-halide
// lights, trim for the three banks of stands, strings of pennants along both
// sides, and the scorer's table with its chairs, laptop and horn on the west
// sideline. Built once in `useMemo`; the court, hoop, board, bench and fans
// are Dome.tsx's.

import * as THREE from "three";
import { COURT, SCORER } from "../../../../game/venues/outdoors/dome.ts";
import { CYL, Kit } from "../../shops/food/real/kit.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import type { Bank } from "../../shared/Stands.tsx";
import { standsTrim } from "../../real/stands.ts";

/**
 * The three banks (see `Bank` in `shared/Stands.tsx`): west and east
 * sidelines 0.6 m outside the court, and behind the north baseline (the
 * hoop's end; -z is north). Shared with Dome.tsx, which seats the fans.
 */
export const BANKS: readonly Bank[] = [
  { at: [COURT.x0 - 0.6, 1.2], yaw: Math.PI / 2, length: 15, rows: 6 },
  { at: [COURT.x1 + 0.6, 1.2], yaw: -Math.PI / 2, length: 15, rows: 6 },
  { at: [0, COURT.z0 - 0.8], yaw: 0, length: 15, rows: 7 },
];

/** The roof, a hemisphere scaled to a radius `r` and a height `h`, in meters. */
export const ROOF = { r: 20, h: 15 } as const;
/** Metal-halide lamp color, a warm white pushed past 1 so bloom picks it up. */
const MH = hdr("#fff3e0", 2.6);
/** The pennant colors, cycled along each string. */
const PENNANTS = ["#ff8a3d", "#f6f3ea", "#2e7dff", "#ffd84f"];

/**
 * The lamella lattice, drawn twice on 512 px canvases of 32 px diamond cells:
 * `map` has the gray panels with their steel ribs, `glow` is the emissive map
 * (black except the skylight panels, every fifth cell on a diagonal pattern).
 * Both repeat 6 by 3 over the roof. The caller owns and must dispose them.
 */
export function roofTextures(): {
  map: THREE.CanvasTexture;
  glow: THREE.CanvasTexture;
} {
  const cell = 32;
  const size = 512;
  const draw = (lit: boolean) => (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = lit ? "#000000" : "#b9bdc6";
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size / cell; y++)
      for (let x = 0; x < size / cell; x++) {
        const px = x * cell + cell / 2;
        const py = y * cell + cell / 2;
        const skylight = (x * 7 + y * 13) % 5 === 0;
        ctx.fillStyle = lit
          ? skylight
            ? "#c8dcff"
            : "#000000"
          : skylight
            ? "#dbe8f8"
            : "#b9bdc6";
        ctx.beginPath();
        ctx.moveTo(px, py - cell / 2 + 3);
        ctx.lineTo(px + cell / 2 - 3, py);
        ctx.lineTo(px, py + cell / 2 - 3);
        ctx.lineTo(px - cell / 2 + 3, py);
        ctx.closePath();
        ctx.fill();
      }
    if (!lit) {
      // the ribs: steel in both diagonals
      ctx.strokeStyle = "#5a5f68";
      ctx.lineWidth = 3;
      for (let k = -size; k < size * 2; k += cell) {
        ctx.beginPath();
        ctx.moveTo(k, 0);
        ctx.lineTo(k + size, size);
        ctx.moveTo(k, size);
        ctx.lineTo(k + size, 0);
        ctx.stroke();
      }
    }
  };
  return {
    map: canvasTex(size, size, draw(false), [6, 3]),
    glow: canvasTex(size, size, draw(true), [6, 3]),
  };
}

/** Everything the arena adds, as one merged group in room coordinates (meters; +x east, +z south). */
export function buildDome(): THREE.Group {
  const kit = new Kit();

  BANKS.forEach((bank, i) =>
    standsTrim(
      kit,
      bank,
      { panel: "#7a2e12", trim: "#f6f3ea", first: i * 6 },
      `dome-sections-${i}`,
    ),
  );

  // the ring truss at 9.5 m (24 straight segments round a circle of radius R) and twelve banks of metal-halide lamps on it
  const R = 11;
  for (let i = 0; i < 24; i++) {
    // `a` is the segment's start angle, measured from +z toward +x
    const a = (i / 24) * Math.PI * 2;
    const len = 2 * R * Math.sin(Math.PI / 24) + 0.05;
    kit.box(
      "matte",
      "#4a4f58",
      [Math.sin(a + Math.PI / 24) * R, 9.5, Math.cos(a + Math.PI / 24) * R],
      [0.18, 0.3, len],
      [0, a + Math.PI / 24 + Math.PI / 2 - Math.PI / 2, 0],
    );
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = Math.sin(a) * R;
    const z = Math.cos(a) * R;
    kit.box("matte", "#2a2d33", [x, 9.0, z], [1.8, 0.6, 0.5], [0, a, 0]);
    for (let k = -2; k <= 2; k++)
      kit.box(
        "glow",
        MH,
        [
          x + Math.cos(a) * k * 0.34 - Math.sin(a) * 0.0,
          8.66,
          z - Math.sin(a) * k * 0.34,
        ],
        [0.28, 0.06, 0.4],
        [0, a, 0],
      );
  }

  // strings of pennants along both sides, sagging between the stands' ends
  for (const sx of [-1, 1])
    for (let i = 0; i < 28; i++) {
      const t = i / 27;
      const z = -7.5 + t * 16;
      const sag = Math.sin(t * Math.PI) * 0.6;
      kit.box(
        "matte",
        PENNANTS[i % PENNANTS.length] ?? "#ff8a3d",
        [sx * 9.2, 6.4 - sag, z],
        [0.02, 0.45, 0.28],
      );
    }
  for (const sx of [-1, 1])
    kit.piece(
      "matte",
      CYL,
      "#d8dce0",
      [sx * 9.2, 6.55, 0.5],
      [0.012, 16, 0.012],
      [Math.PI / 2, 0, 0],
    );

  // the scorer's table on the west sideline: a draped table, laptop, horn, chairs
  const tz = (SCORER.z0 + SCORER.z1) / 2;
  const tx = (SCORER.x0 + SCORER.x1) / 2;
  kit.box(
    "matte",
    "#c25a1e",
    [tx, 0.38, tz],
    [SCORER.x1 - SCORER.x0, 0.76, SCORER.z1 - SCORER.z0],
  );
  kit.box(
    "matte",
    "#f6f3ea",
    [tx, 0.78, tz],
    [SCORER.x1 - SCORER.x0 + 0.04, 0.04, SCORER.z1 - SCORER.z0 + 0.04],
  );
  for (const dz of [-1.0, 0, 1.0]) {
    kit.box("metal", "#c9ccd0", [tx, 0.82, tz + dz], [0.3, 0.015, 0.24]);
    kit.box(
      "metal",
      "#c9ccd0",
      [tx - 0.1, 0.94, tz + dz],
      [0.012, 0.22, 0.3],
      [0, 0, 0.2],
    );
    // a chair behind it, on the stand side
    kit.box("matte", "#2a2d33", [tx - 0.75, 0.45, tz + dz], [0.45, 0.06, 0.45]);
    kit.box("matte", "#2a2d33", [tx - 0.97, 0.75, tz + dz], [0.05, 0.6, 0.45]);
    kit.box("matte", "#2a2d33", [tx - 0.75, 0.22, tz + dz], [0.06, 0.44, 0.06]);
  }
  kit.box("matte", "#ff8a3d", [tx + 0.05, 0.88, tz + 1.3], [0.2, 0.12, 0.16]);
  return kit.build();
}
