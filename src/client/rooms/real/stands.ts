// Trim for the shared `Stands` banks (poured steps and fans), so a ground
// reads as a real stadium: a padded front barrier in the home color with a
// white cap and painted section numbers, a back wall with a frieze of
// arches along its top and hanging tier banners, a flat canopy over the
// upper rows if asked, and the tall floodlight towers every ground needs
// (a mast, a crossarm and a grid of lit lenses aimed at the field). The
// banks' own steps and fans are drawn by shared/Stands.tsx; this only adds
// merged boxes to a Kit, so a ground costs a few draw calls. Used by the
// Stadium, Gridiron and Dome builds in `../activities/`. Positions are room
// meters (y up, +z south); a bank's yaw is as in `Stands.tsx`.

import * as THREE from "three";
import { CYL, DOWN, Kit, PRINT } from "../shops/food/real/kit.ts";
import { atlas, cellQuad } from "./shop.ts";
import type { Bank } from "../shared/Stands.tsx";

/** Step geometry in meters, the same constants as in Stands.tsx (keep them in
 * step: the trim is measured against the steps). */
const STEP_DEPTH = 0.9;
const STEP_RISE = 0.5;

/** Local (along, back) of a bank to world x and z: `along` runs down the bank
 * (the local +x turned by its yaw) and `back` runs away from the field, as in
 * Stands.tsx. The bank's center is `along = 0` at its front edge. */
export function place(
  bank: Bank,
  along: number,
  back: number,
): [number, number] {
  const cos = Math.cos(bank.yaw);
  const sin = Math.sin(bank.yaw);
  return [
    bank.at[0] + along * cos - back * sin,
    bank.at[1] - along * sin - back * cos,
  ];
}

/** Section numbers 100 to 131 in one 8 by 4 atlas of 128 by 64 px cells, a
 * color panel behind each, as a sign material cached by `key`. */
function numbers(panel: string, key: string) {
  return atlas(key, 8, 4, 128, 64, (ctx, i, x, y, w, h) => {
    ctx.fillStyle = panel;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#f6f3ea";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold 44px ${PRINT}`;
    ctx.fillText(String(100 + i), x + w / 2, y + h / 2 + 2);
  });
}

/** The canopy's underside, shared by every bank. */
const CANOPY = new THREE.MeshStandardMaterial({
  color: "#d8dce2",
  roughness: 0.8,
});

/** How a ground is trimmed: colors, section numbering and an optional canopy. */
export type Trim = {
  /** The barrier and back wall color. */
  panel: string;
  /** The cap and frieze color. */
  trim: string;
  /** The first section number's offset from 100. */
  first?: number;
  /** A canopy over the top rows, this many rows deep (0 for none). */
  canopyRows?: number;
};

/**
 * Trim for one bank (see the file header). `key` names the section-number
 * atlas (cached, so give one per color scheme). A numbered panel stands every
 * 6 m along the barrier, and a banner hangs every 6 m from the back wall,
 * alternating `trim` and white.
 */
export function standsTrim(kit: Kit, bank: Bank, t: Trim, key: string) {
  const yaw = bank.yaw;
  const rot: readonly [number, number, number] = [0, yaw, 0];
  // Top step's top surface is (rows - 0.5) * STEP_RISE (Stands.tsx:153).
  const topY = (bank.rows - 0.5) * STEP_RISE;
  const depth = bank.rows * STEP_DEPTH;
  const mid = (back: number): [number, number] => place(bank, 0, back);

  // the padded front barrier, a white cap, and section numbers on it
  const [fx, fz] = mid(-0.15);
  kit.box("matte", t.panel, [fx, 0.55, fz], [bank.length, 1.1, 0.2], rot);
  kit.box(
    "matte",
    t.trim,
    [fx, 1.13, fz],
    [bank.length + 0.05, 0.06, 0.28],
    rot,
  );
  const mat = numbers(t.panel, key);
  const count = Math.max(1, Math.floor(bank.length / 6));
  for (let i = 0; i < count; i++) {
    const along = (i - (count - 1) / 2) * 6;
    const [nx, nz] = place(bank, along, -0.27);
    kit.mat(
      mat,
      cellQuad(8, 4, ((t.first ?? 0) + i) % 32, 1.2, 0.6),
      [nx, 0.62, nz],
      [1, 1, 1],
      rot,
    );
  }

  // the back wall with a frieze of arches, and tier banners hung from it
  const [bx, bz] = mid(depth + 0.15);
  kit.box(
    "matte",
    t.panel,
    [bx, topY + 0.9, bz],
    [bank.length + 0.4, 1.8, 0.3],
    rot,
  );
  kit.box(
    "matte",
    t.trim,
    [bx, topY + 1.85, bz],
    [bank.length + 0.5, 0.1, 0.4],
    rot,
  );
  const arches = Math.floor(bank.length / 0.9);
  const archEuler = new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(Math.PI / 2, yaw, 0, "YXZ"),
    ),
    "XYZ",
  );
  const archRot: readonly [number, number, number] = [
    archEuler.x,
    archEuler.y,
    archEuler.z,
  ];
  for (let i = 0; i < arches; i++) {
    const [ax, az] = place(bank, (i - (arches - 1) / 2) * 0.9, depth + 0.02);
    kit.box("matte", t.trim, [ax, topY + 1.65, az], [0.6, 0.3, 0.06], rot);
    kit.piece(
      "matte",
      CYL,
      t.trim,
      [ax, topY + 1.5, az],
      [0.6, 0.06, 0.6],
      archRot,
    );
  }
  for (let i = 0; i < count; i++) {
    const [px, pz] = place(bank, (i - (count - 1) / 2) * 6, depth + 0.0);
    kit.box(
      "matte",
      i % 2 ? "#f6f3ea" : t.trim,
      [px, topY + 0.95, pz],
      [1.1, 1.3, 0.04],
      rot,
    );
  }

  // an optional canopy over the top rows, flat and facing down
  if (t.canopyRows) {
    const from = depth - t.canopyRows * STEP_DEPTH;
    const [cx, cz] = mid((from + depth + 0.4) / 2);
    kit.mat(
      CANOPY,
      DOWN,
      [cx, topY + 3.2, cz],
      [bank.length + 0.4, 1, depth + 0.4 - from],
      rot,
    );
    for (let i = 0; i <= count; i++) {
      const [px, pz] = place(bank, (i - count / 2) * 6, depth + 0.1);
      kit.piece(
        "matte",
        CYL,
        "#8a8f98",
        [px, topY + 1.6, pz],
        [0.14, 3.2, 0.14],
      );
    }
  }
}

/** A floodlight tower at (x, z) `h` meters tall: mast, a 3.6 by 2.2 m lamp board
 * and a 6 by 3 grid of lit lenses facing (aimX, aimZ), tipped slightly down.
 * `color` is the lamp's HDR color (a `THREE.Color` past 1.0, e.g. from `hdr`). */
export function tower(
  kit: Kit,
  x: number,
  z: number,
  h: number,
  aimX: number,
  aimZ: number,
  color: THREE.Color,
) {
  const yaw = Math.atan2(aimX - x, aimZ - z);
  kit.piece("metal", CYL, "#8a9098", [x, h / 2, z], [0.45, h, 0.45]);
  kit.box("matte", "#3a3f48", [x, h + 0.2, z], [3.6, 2.2, 0.3], [0, yaw, 0]);
  const lensEuler = new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, yaw, 0, "YXZ")),
    "XYZ",
  );
  const lensRot: readonly [number, number, number] = [
    lensEuler.x,
    lensEuler.y,
    lensEuler.z,
  ];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 6; c++) {
      const u = (c - 2.5) * 0.56;
      const lx = x + Math.cos(yaw) * u + Math.sin(yaw) * 0.2;
      const lz = z - Math.sin(yaw) * u + Math.cos(yaw) * 0.2;
      kit.box(
        "glow",
        color,
        [lx, h - 0.35 + r * 0.55, lz],
        [0.46, 0.42, 0.05],
        lensRot,
      );
    }
}
