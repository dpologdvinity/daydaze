// Ink & Needle's static fit-out as one merged group: a Lower East Side
// piercing studio with dark red walls hung edge to edge with framed flash art,
// black and white checker linoleum, a black ceiling with a red LED run, a
// reclined leather client chair under a 5000 K task lamp, a sterilizer and
// supply counter, a jewelry drawer counter with portfolio binders, plastic-
// wrapped trays, a sharps box, notices in marker. The glass jewelry cases on
// the side walls are the room's own components. Built once in `useMemo`. Room
// meters from `PARLOR` (src/game/venues/dining/salon.ts): +x east, +z south,
// the back wall with the chair and counters at z0 (north).

import * as THREE from "three";
import {
  PARLOR,
  PARLOR_COUNTERS,
} from "../../../../game/venues/dining/salon.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  UP,
  contactShadows,
  seeded,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import { STICK, atlas, cellQuad, paperSign } from "../../real/shop.ts";

/** The room's bounds (meters): the walls stand just outside them. */
const { bounds } = PARLOR;
const { x0, x1, z0, z1 } = bounds;
/** The room's width (x) and depth (z). */
const W = x1 - x0;
const D = z1 - z0;
/** Floor to the black ceiling in meters (exported for Parlor.tsx). */
export const H = 2.8;
/** Shared low-poly geometries: a unit-diameter 8-sided cup and a 6 by 4 blob (a ring or bead), scaled per use. */
const CUP = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const BLOB = new THREE.SphereGeometry(0.5, 6, 4);

/** The ceiling's material: matte black, single-sided so it is culled when seen from above (the caller owns and disposes it). */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#121014", roughness: 0.95 });
}

/** Checker linoleum, 0.3 m squares (a 128 px tile of 2 by 2 squares repeated every 0.6 m), scuffed and a little dirty at the seams. A new texture each call; the caller disposes it. */
export function checkerTexture(): THREE.CanvasTexture {
  const rnd = seeded(21);
  return canvasTex(
    128,
    128,
    (ctx) => {
      for (let r = 0; r < 2; r++)
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? "#d6d0c4" : "#1c1a1e";
          ctx.fillRect(c * 64, r * 64, 64, 64);
        }
      for (let i = 0; i < 300; i++) {
        ctx.fillStyle = `rgba(90,84,76,${0.04 + rnd() * 0.08})`;
        ctx.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 4, 1);
      }
      ctx.strokeStyle = "rgba(40,36,34,0.5)";
      ctx.strokeRect(0, 0, 128, 128);
    },
    [W / 0.6, D / 0.6],
  );
}

/** Sixteen sheets of flash in a 4 by 4 atlas: four designs (heart, rose, dagger, swallow) in three inks, each labeled; drawn with simple shapes. */
function flashAtlas() {
  const ink = ["#1a1416", "#7a1f26", "#1f3a5a"];
  return atlas("parlor-flash", 4, 4, 128, 176, (ctx, i, x, y, w, h) => {
    ctx.fillStyle = "#efe6d0";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = ink[i % 3] ?? "#1a1416";
    ctx.fillStyle = ink[i % 3] ?? "#1a1416";
    ctx.lineWidth = 5;
    const cx = x + w / 2;
    const cy = y + h / 2 - 8;
    switch (i % 4) {
      case 0: {
        // a heart with a banner under it
        ctx.beginPath();
        ctx.moveTo(cx, cy + 30);
        ctx.bezierCurveTo(cx - 60, cy - 10, cx - 20, cy - 50, cx, cy - 14);
        ctx.bezierCurveTo(cx + 20, cy - 50, cx + 60, cy - 10, cx, cy + 30);
        ctx.fill();
        ctx.fillRect(cx - 40, cy + 44, 80, 16);
        break;
      }
      case 1: {
        // a rose: petals in rings on a stem
        for (let r = 3; r > 0; r--) {
          ctx.beginPath();
          ctx.arc(cx, cy - 16, r * 12, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(cx, cy + 20);
        ctx.lineTo(cx, cy + 66);
        ctx.stroke();
        break;
      }
      case 2: {
        // a dagger, point down
        ctx.beginPath();
        ctx.moveTo(cx, cy + 66);
        ctx.lineTo(cx - 9, cy - 12);
        ctx.lineTo(cx + 9, cy - 12);
        ctx.fill();
        ctx.fillRect(cx - 24, cy - 20, 48, 8);
        ctx.fillRect(cx - 4, cy - 52, 8, 32);
        break;
      }
      default: {
        // a swallow: two swept wings and a forked tail
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(cx - 50, cy - 40, cx - 62, cy - 4);
        ctx.quadraticCurveTo(cx - 30, cy - 12, cx, cy + 12);
        ctx.quadraticCurveTo(cx + 30, cy - 12, cx + 62, cy - 4);
        ctx.quadraticCurveTo(cx + 50, cy - 40, cx, cy);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy + 12);
        ctx.lineTo(cx - 14, cy + 52);
        ctx.moveTo(cx + 8, cy + 12);
        ctx.lineTo(cx + 14, cy + 52);
        ctx.stroke();
      }
    }
    ctx.font = `bold 15px ${PRINT}`;
    ctx.textAlign = "center";
    ctx.fillText(
      ["TRUE LOVE", "ROSE", "STAY SHARP", "HOMEWARD"][i % 4] ?? "",
      cx,
      y + h - 12,
    );
  });
}

/** A framed flash sheet `w` by `h` on a wall at `at`, facing `yaw` (0 faces south, +z; PI/2 faces east): a black frame behind sheet `i` of the atlas `art`. */
function frame(
  kit: Kit,
  art: THREE.Material,
  i: number,
  at: readonly [number, number, number],
  yaw: number,
  w: number,
  h: number,
) {
  const [x, y, z] = at;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const off = (d: number): [number, number, number] => [
    x + s * d,
    y,
    z + c * d,
  ];
  kit.box(
    "matte",
    "#141012",
    off(0.012),
    [w + 0.06, h + 0.06, 0.024],
    [0, yaw, 0],
  );
  kit.mat(art, cellQuad(4, 4, i, w, h), off(0.027), [1, 1, 1], [0, yaw, 0]);
}

/** A wrapped instrument tray at (x, y, z) on a counter or stand: steel, a sheet of plastic, a few tools. */
function tray(kit: Kit, x: number, y: number, z: number) {
  kit.box("metal", "#c9ccd0", [x, y, z], [0.4, 0.03, 0.28]);
  kit.mat(GLASS, BOX, [x, y + 0.03, z], [0.4, 0.04, 0.28]);
  for (let i = 0; i < 5; i++)
    kit.piece(
      "metal",
      STICK,
      "#dfe2e6",
      [x - 0.14 + i * 0.07, y + 0.035, z + (i % 2) * 0.04],
      [0.008, 0.12, 0.008],
      [Math.PI / 2, 0, 0.3 * i],
    );
  kit.box(
    "matte",
    "#cfe6f4",
    [x + 0.12, y + 0.04, z - 0.08],
    [0.1, 0.04, 0.07],
  );
}

/** Everything in the studio, as one merged group in room coordinates (meters). */
export function buildParlor(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(9911);
  const wall = surface("brick_wall_13", {
    scale: 0.6,
    color: "#7a2a30",
    roughness: 0.85,
  });
  const flash = flashAtlas();
  const lacquer = "#1c1a1e";

  // shell: dark red painted brick on three sides (north, west, east; the
  // south side is open for the camera), black skirting
  kit.mat(wall, BOX, [0, H / 2, z0 - 0.15], [W + 0.4, H, 0.3]);
  for (const x of [x0 - 0.15, x1 + 0.15])
    kit.mat(wall, BOX, [x, H / 2, 0], [0.3, H, D]);
  kit.box("matte", "#141012", [0, 0.07, z0 + 0.03], [W, 0.14, 0.06]);
  for (const x of [x0 + 0.03, x1 - 0.03])
    kit.box("matte", "#141012", [x, 0.07, 0], [0.06, 0.14, D]);
  kit.mat(wearMaterial(), UP, [0, 0.004, 0], [W - 0.2, 1, D - 0.2]);

  // flash art: rows of framed sheets over the back wall (the upper row leaves
  // a gap over the chair) and down both side walls above the cases
  let n = 0;
  for (const y of [1.7, 2.3])
    for (let x = x0 + 0.7; x < x1 - 0.4; x += 0.72) {
      if (Math.abs(x) < 1.8 && y > 2) continue;
      if (Math.abs(x) < 0.45) continue;
      frame(kit, flash, n++ % 16, [x, y, z0 + 0.03], 0, 0.5, 0.62);
    }
  for (const side of [-1, 1])
    for (const y of [1.9, 2.4])
      for (let z = -3; z <= 2.6; z += 0.72)
        frame(
          kit,
          flash,
          n++ % 16,
          [side * (x1 - 0.04), y, z],
          -side * (Math.PI / 2),
          0.5,
          0.62,
        );

  // the red LED run round the ceiling, the only color in the dark
  for (const [px, pz, sx, sz] of [
    [0, z0 + 0.08, W - 0.2, 0.05],
    [x0 + 0.08, 0, 0.05, D - 0.2],
    [x1 - 0.08, 0, 0.05, D - 0.2],
  ] as const)
    kit.box("glow", hdr("#ff2a3a", 1.8), [px, H - 0.05, pz], [sx, 0.04, sz]);

  // the client chair: a black leather pad, a reclined back, headrest and arms,
  // on a chrome pedestal; it faces the room, its back to the wall
  const [cx, cz] = PARLOR.chair;
  kit.piece("metal", CUP, "#c9ccd0", [cx, 0.26, cz], [0.16, 0.5, 0.16]);
  kit.box("metal", "#c9ccd0", [cx, 0.03, cz], [0.7, 0.06, 0.5]);
  kit.box("gloss", lacquer, [cx, 0.52, cz], [0.7, 0.14, 0.62]);
  kit.box(
    "gloss",
    lacquer,
    [cx, 0.84, cz - 0.38],
    [0.7, 0.8, 0.12],
    [-0.45, 0, 0],
  );
  kit.box(
    "gloss",
    lacquer,
    [cx, 1.3, cz - 0.55],
    [0.34, 0.22, 0.1],
    [-0.45, 0, 0],
  );
  kit.box(
    "gloss",
    lacquer,
    [cx, 0.38, cz + 0.45],
    [0.5, 0.1, 0.34],
    [0.15, 0, 0],
  );
  for (const s of [-1, 1])
    kit.box(
      "gloss",
      lacquer,
      [cx + s * 0.42, 0.72, cz - 0.05],
      [0.1, 0.07, 0.5],
    );
  contactShadows(kit, [[cx, cz, 1.6, 1.6]]);
  // the task lamp on a wall arm: a swan neck to a shade with a lit lens
  kit.box("metal", "#2a2a2e", [cx, 2.3, z0 + 0.06], [0.1, 0.1, 0.1]);
  kit.box("metal", "#2a2a2e", [cx, 2.3, z0 + 0.6], [0.03, 0.03, 1.1]);
  kit.piece("metal", STICK, "#2a2a2e", [cx, 2.0, cz - 0.1], [0.03, 0.6, 0.03]);
  kit.piece(
    "matte",
    new THREE.ConeGeometry(0.5, 1, 10, 1, true),
    "#1c1a1e",
    [cx, 1.88, cz - 0.1],
    [0.4, 0.2, 0.4],
  );
  kit.piece(
    "glow",
    UP,
    hdr("#f4f8ff", 2.6),
    [cx, 1.78, cz - 0.1],
    [0.3, 1, 0.3],
    [Math.PI, 0, 0],
  );

  // the supply counters along the back wall: sterilizer, sharps, gloves, binders
  PARLOR_COUNTERS.forEach((c, i) => {
    const mx = (c.x0 + c.x1) / 2;
    const mz = (c.z0 + c.z1) / 2;
    kit.box(
      "matte",
      "#26242a",
      [mx, 0.45, mz],
      [c.x1 - c.x0, 0.9, c.z1 - c.z0],
    );
    kit.box(
      "gloss",
      "#c9ccd0",
      [mx, 0.92, mz],
      [c.x1 - c.x0 + 0.04, 0.04, c.z1 - c.z0 + 0.04],
    );
    for (let k = 0; k < 6; k++)
      kit.box(
        "metal",
        "#8e9498",
        [c.x0 + 0.3 + k * 0.5, 0.45, c.z1 + 0.005],
        [0.04, 0.06, 0.01],
      );
    if (i === 0) {
      // an autoclave: steel box, a window, a display, then supplies
      kit.box("metal", "#d4d8dc", [mx - 0.8, 1.15, mz], [0.5, 0.42, 0.4]);
      kit.box(
        "glow",
        hdr("#7fe08a", 1.4),
        [mx - 0.8, 1.25, mz + 0.205],
        [0.16, 0.06, 0.004],
      );
      kit.box(
        "gloss",
        "#1c1a1e",
        [mx - 0.8, 1.12, mz + 0.205],
        [0.3, 0.2, 0.004],
      );
      kit.box(
        "gloss",
        "#c8261f",
        [mx - 0.1, 1.04, mz + 0.05],
        [0.2, 0.2, 0.16],
      );
      kit.box("matte", "#4fa0e8", [mx + 0.3, 1.0, mz + 0.05], [0.18, 0.1, 0.1]);
      kit.box(
        "matte",
        "#4fa0e8",
        [mx + 0.52, 1.0, mz + 0.05],
        [0.18, 0.1, 0.1],
      );
      kit.piece(
        "gloss",
        CUP,
        "#f4f0ea",
        [mx + 0.9, 1.06, mz + 0.05],
        [0.07, 0.2, 0.07],
      );
    } else {
      // portfolio binders standing up, a clipboard of flash, a jar of rings
      for (let k = 0; k < 6; k++)
        kit.box(
          "matte",
          ["#1c1a1e", "#7a1f26", "#1f3a5a", "#2a2a2e"][k % 4] ?? "#1c1a1e",
          [mx - 0.8 + k * 0.07, 1.12, mz],
          [0.06, 0.4, 0.3],
        );
      kit.piece(
        "gloss",
        CUP,
        "#e8e4dc",
        [mx + 0.3, 1.05, mz + 0.05],
        [0.12, 0.16, 0.12],
      );
      for (let k = 0; k < 8; k++)
        kit.piece(
          "metal",
          BLOB,
          ["#e8c860", "#dfe2e6", "#d889a4"][k % 3] ?? "#dfe2e6",
          [
            mx + 0.3 + (rnd() - 0.5) * 0.06,
            1.14 + k * 0.004,
            mz + 0.05 + (rnd() - 0.5) * 0.06,
          ],
          [0.025, 0.025, 0.025],
        );
      tray(kit, mx + 0.9, 0.97, mz);
    }
  });
  // a wrapped tray on a stainless stand beside the chair, and the piercer's stool
  kit.box("metal", "#c9ccd0", [-0.95, 0.75, -2.2], [0.03, 1.5, 0.03]);
  tray(kit, -0.95, 0.95, -2.2);
  kit.piece("gloss", CUP, "#1c1a1e", [1.0, 0.4, -1.7], [0.34, 0.08, 0.34]);
  kit.piece("metal", STICK, "#c9ccd0", [1.0, 0.2, -1.7], [0.04, 0.4, 0.04]);

  // notices in marker and print
  kit.mat(
    paperSign(
      "parlor-age",
      256,
      192,
      "#f6f0d8",
      "#7a1f26",
      ["ears: any age", "with a guardian", "all else 18+"],
      { border: true },
    ),
    FACE,
    [-3.3, 1.15, z0 + 0.04],
    [0.5, 0.38, 1],
  );
  kit.mat(
    paperSign(
      "parlor-aftercare",
      256,
      192,
      "#f6f0d8",
      "#1c1a1e",
      ["aftercare", "salt water, twice a day", "don't twist it"],
      { border: true, font: HAND },
    ),
    FACE,
    [3.3, 1.15, z0 + 0.04],
    [0.5, 0.38, 1],
  );
  kit.mat(
    paperSign("parlor-open", 192, 96, "#141012", "#ff2f9a", ["OPEN"], {
      font: PRINT,
    }),
    FACE,
    [x1 - 0.05, 1.3, 3.1],
    [0.5, 0.25, 1],
    [0, -Math.PI / 2, 0],
  );
  return kit.build();
}
