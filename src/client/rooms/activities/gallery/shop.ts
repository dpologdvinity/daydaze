// Gallery 44's fit-out beyond the hung work: a Chelsea white-cube's ceiling
// with a long skylight strip, track rails with a row of real spot fixtures
// and a soft wash of light on the wall behind each piece, the gallerist's desk
// with a laptop and a guest book, a brass label for the third plinth (the
// marble bust on it is a model), and the wall text in gray vinyl lettering.
// Built once in `useMemo`; the pieces, labels, bench and plinths are drawn by
// Gallery.tsx. Room meters; +x east, +z south (the back wall is z0, north).

import * as THREE from "three";
import { BOUNDS, DESK } from "../../../../game/venues/outdoors/gallery.ts";
import {
  CYL,
  DOWN,
  FACE,
  HAND,
  Kit,
  PRINT,
  seeded,
} from "../../shops/food/real/kit.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import { atlas, fit, STICK } from "../../real/shop.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** The room's width (x) and depth (z) in meters. */
const W = x1 - x0;
const D = z1 - z0;
/** Floor to ceiling. */
export const H = 5;
/** Daylight through the skylight, 5600 K. */
const DAY = hdr("#eef4ff", 2.2);
/** The track spots' warm-white lens color. */
const WARM = hdr("#fff0d0", 2.6);

/** The ceiling's material: matte white. Gallery.tsx owns and disposes it; it is single-sided, so it is culled when seen from above. */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#f4f2ee", roughness: 0.95 });
}

/** The wash material, created on first use and shared (never disposed). */
let wash: THREE.MeshBasicMaterial | undefined;
/** A soft warm oval of light, drawn once: the wash a spot leaves on a wall. */
function washMaterial(): THREE.MeshBasicMaterial {
  wash ??= new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, "rgba(255,240,208,0.5)");
      g.addColorStop(1, "rgba(255,240,208,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
  });
  return wash;
}

/** A gray vinyl wall text: a title and a short paragraph on the white wall. */
function wallText() {
  return atlas("gallery-wall-text", 1, 1, 480, 360, (ctx, _i, x, y, w, h) => {
    ctx.fillStyle = "#f6f4f0";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#6a6a70";
    ctx.textAlign = "left";
    fit(ctx, "Gallery 44", PRINT, 54, w - 60, "bold");
    ctx.fillText("Gallery 44", x + 30, y + 80);
    ctx.font = `26px ${PRINT}`;
    const lines = [
      "New work by painters from",
      "around Gallery Row.",
      "",
      "Please look closely.",
      "Please do not touch the work.",
      "Paint your own at the easel,",
      "and we will hang it.",
    ];
    lines.forEach((l, i) => ctx.fillText(l, x + 30, y + 140 + i * 34));
    ctx.font = `20px ${HAND}`;
    ctx.fillStyle = "#8a8a90";
    ctx.fillText("Free · Tue to Sun · 11 to 7", x + 30, y + h - 28);
  });
}

/** A track spot at (x, y, z): a short can and a lit lens, tilted by `lean`
 * (radians about x, then z). As written the lean tips the lens away from the
 * wall each rail is near, toward the room (see the track loops). */
function spot(
  kit: Kit,
  x: number,
  y: number,
  z: number,
  lean: readonly [number, number],
) {
  const rot: readonly [number, number, number] = [lean[0], 0, lean[1]];
  kit.cyl("matte", "#1a1a1e", [x, y - 0.12, z], 0.09, 0.2, rot);
  kit.piece("glow", DOWN, WARM, [x, y - 0.22, z], [0.07, 1, 0.07], rot);
  kit.box("matte", "#1a1a1e", [x, y - 0.02, z], [0.05, 0.05, 0.05]);
}

/** Everything the gallery adds, as one merged group in room coordinates (meters). */
export function buildGalleryShop(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(4401);

  // the skylight: a long cool strip down the middle of the ceiling
  kit.piece("glow", DOWN, DAY, [0, H - 0.01, -0.5], [1.6, 1, 14]);
  kit.box("matte", "#e8e6e0", [0.9, H - 0.03, -0.5], [0.1, 0.06, 14.2]);
  kit.box("matte", "#e8e6e0", [-0.9, H - 0.03, -0.5], [0.1, 0.06, 14.2]);

  // track rails along both side walls (x0 + 1.4 and x1 - 1.4) and across the
  // back (1.6 m in from z0), with spots
  const railY = H - 0.4;
  kit.box("matte", "#1a1a1e", [0, railY, z0 + 1.6], [W - 1, 0.04, 0.04]);
  for (const x of [x0 + 1.4, x1 - 1.4])
    kit.box("matte", "#1a1a1e", [x, railY, (z0 + z1) / 2], [0.04, 0.04, D - 1]);
  for (let x = x0 + 1.5; x < x1 - 1; x += 1.8)
    spot(kit, x, railY, z0 + 1.6, [-0.4, 0]);
  for (let z = z0 + 1.5; z < z1 - 1; z += 1.9) {
    spot(kit, x0 + 1.4, railY, z, [0, 0.4]);
    spot(kit, x1 - 1.4, railY, z, [0, -0.4]);
  }
  // warm washes on the walls behind the big pieces
  for (const [x, y, z, yaw, s] of [
    [-4.5, 2.4, z0 + 0.012, 0, 3.6],
    [5.2, 2.4, z0 + 0.012, 0, 3.2],
    [x0 + 0.012, 2.6, 1.8, Math.PI / 2, 4.4],
    [x1 - 0.012, 2.4, -3.4, -Math.PI / 2, 3.4],
    [x1 - 0.012, 2.4, 1.2, -Math.PI / 2, 3.2],
    [x0 + 0.012, 2.4, -3.4, Math.PI / 2, 3.4],
  ] as const)
    kit.mat(
      washMaterial(),
      new THREE.PlaneGeometry(s, s * 0.8),
      [x, y, z],
      [1, 1, 1],
      [0, yaw, 0],
    );

  // the third plinth: white, with a brass edge label; the bust is a model
  kit.box("matte", "#c9a24a", [6.6, 0.98, -5.1], [0.5, 0.03, 0.01]);

  // the gallerist's desk: a white slab, a laptop, a guest book, a vase
  const dw = DESK.x1 - DESK.x0;
  const dd = DESK.z1 - DESK.z0;
  const dx = (DESK.x0 + DESK.x1) / 2;
  const dz = (DESK.z0 + DESK.z1) / 2;
  kit.box("matte", "#f4f2ee", [dx, 0.4, dz], [dw, 0.8, dd]);
  kit.box("gloss", "#d8d4cc", [dx, 0.82, dz], [dw + 0.06, 0.04, dd + 0.06]);
  kit.box("matte", "#26242a", [dx, 0.4, DESK.z1 + 0.005], [dw, 0.02, 0.01]);
  kit.box("metal", "#c9ccd0", [dx - 0.4, 0.85, dz], [0.34, 0.015, 0.24]);
  kit.box(
    "metal",
    "#c9ccd0",
    [dx - 0.4, 0.97, dz - 0.12],
    [0.34, 0.22, 0.012],
    [-0.25, 0, 0],
  );
  kit.box(
    "matte",
    "#f6f4f0",
    [dx + 0.2, 0.855, dz + 0.05],
    [0.26, 0.02, 0.18],
    [0, 0.2, 0],
  );
  kit.piece("gloss", CYL, "#e8e4dc", [dx + 0.75, 0.95, dz], [0.1, 0.2, 0.1]);
  for (let i = 0; i < 5; i++)
    kit.piece(
      "matte",
      STICK,
      "#5f8a4a",
      [dx + 0.75 + (rnd() - 0.5) * 0.05, 1.2, dz + (rnd() - 0.5) * 0.05],
      [0.01, 0.4, 0.01],
      [(rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3],
    );

  // wall text in gray vinyl by the door
  kit.mat(
    wallText(),
    FACE,
    [x0 + 0.012, 1.7, 4.4],
    [1.2, 0.9, 1],
    [0, Math.PI / 2, 0],
  );
  return kit.build();
}
