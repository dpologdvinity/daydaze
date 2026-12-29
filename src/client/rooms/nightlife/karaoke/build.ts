// The Karaoke Loft as a Koreatown singing room, built into one Kit: charcoal
// acoustic fabric panels and mirrored panels over padded fabric, a black
// acoustic-tile ceiling, plum banquettes down both sides with low tables (a
// menu tablet, tambourines, two mics in a holder), a drinks cart, the stage
// deck with wedge monitors, warm dimmable sconces, a price-per-hour card, a
// room-number plate and the exit. The lyric screen, footlights and mic stand
// are in ../Karaoke.tsx. The south side stays open for the camera. Merged by
// ../Karaoke.tsx; the room's layout (stage, booth z positions) comes from
// src/game/karaoke/karaoke.ts.

import * as THREE from "three";
import { BOOTH_ZS, STAGE } from "../../../../game/karaoke/karaoke.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  DOWN,
  FACE,
  Kit,
  PRINT,
  UP,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import {
  BRASS,
  banquette,
  boardSign,
  exitSign,
  lightPool,
  sconce,
  tumbler,
  WALL_YAW,
  wallFrame,
} from "../../real/bar.ts";
import { hdr } from "../../shared/materials.ts";
import { poster } from "../../shared/details.ts";

/**
 * Shell in meters: side walls at x = ±X, back wall at z = BACK, ceiling at
 * HEIGHT. ../Karaoke.tsx repeats X and BACK as its own WALL_X / BACK_Z, so
 * change them together.
 */
export const X = 5.8;
export const BACK = -6;
export const HEIGHT = 4.4;
const frame = wallFrame(X, BACK);
// wall placement helpers: "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Unit plane for the mirror panels (scaled per use). */
const PLANE = new THREE.PlaneGeometry(1, 1);

// Wall and ceiling fabrics (charcoal acoustic panels), the mirror bays
// (emissive so they read in the dim room), the stage deck, the cart's wood and
// the banquette plum (sRGB hex).
const FABRIC = surface("fabrics", { scale: 1, color: "#3a3440", roughness: 1 });
const PANEL = surface("fabrics", {
  scale: 1.4,
  color: "#2a2630",
  roughness: 1,
});
const MIRROR = new THREE.MeshStandardMaterial({
  color: "#8a8498",
  metalness: 0.9,
  roughness: 0.2,
  emissive: "#1a1424",
  emissiveIntensity: 1,
});
const DECK = surface("dark_wooden_planks", {
  scale: 0.8,
  color: "#6a5868",
  roughness: 0.5,
});
const CART = surface("wood_veneer", { scale: 1.5, color: "#5a3a2c" });
const PLUM = "#4a1a5a";

/** The drinks cart by the door, shared with the bottles in Karaoke.tsx: [x, z] in meters. */
export const CART_AT = [-4.6, 4.4] as const;
/** |x| of the low table in front of each booth (the west tables are at -TABLE_X). */
export const TABLE_X = 4.2;

/**
 * Adds the loft's shell, booths, stage deck and wall clutter to `kit`: the
 * ceiling grid, fabric walls with mirror bays, the stage deck and wedge
 * monitors, a plum banquette and low table per booth per side, the drinks
 * cart, sconces, flyers, the price card and the room number.
 */
export function buildKaraoke(kit: Kit) {
  kit.piece("matte", DOWN, "#0c0a10", [0, HEIGHT, -0.1], [2 * X, 1, 11.9]);
  // acoustic ceiling tiles: a grid of slightly lighter squares
  for (let x = -4.5; x <= 4.5; x += 1.5)
    for (let z = -4.5; z <= 4.5; z += 1.5)
      kit.piece(
        "matte",
        DOWN,
        "#141218",
        [x, HEIGHT - 0.005, z],
        [1.42, 1, 1.42],
      );

  // back wall: charcoal fabric panels either side of the screen
  kit.mat(FABRIC, BOX, [0, HEIGHT / 2, BACK - 0.1], [2 * X, HEIGHT, 0.2]);
  for (const sx of [-1, 1])
    kit.mat(PANEL, BOX, [sx * 4.1, 2.2, BACK + 0.04], [2.8, 3.4, 0.08]);
  // side walls: padded fabric below the ledge, mirror and panel bays above
  for (const wall of ["W", "E"] as const) {
    kit.mat(
      FABRIC,
      BOX,
      onWall(wall, -0.1, HEIGHT / 2, -0.1),
      sized(wall, 11.8, HEIGHT, 0.2),
    );
    kit.mat(
      PANEL,
      BOX,
      onWall(wall, -0.1, 0.55, 0.03),
      sized(wall, 11.8, 1.1, 0.06),
    );
    for (let a = -5.4; a <= 5.3; a += 0.35)
      kit.box(
        "matte",
        "#1a161e",
        onWall(wall, a, 0.55, 0.065),
        sized(wall, 0.03, 1.1, 0.012),
      );
    kit.box(
      "metal",
      BRASS,
      onWall(wall, 0.6, 1.15, 0.1),
      sized(wall, 6.0, 0.03, 0.2),
    );
    for (let i = 0; i < 7; i++) {
      const a = -4.6 + i * 1.5;
      // leave the neon sign's bay on the west wall clear
      if (wall === "W" && i <= 2) continue;
      if (i % 2 === 0)
        kit.mat(
          MIRROR,
          PLANE,
          onWall(wall, a, 2.5, 0.02),
          [1.3, 1.6, 1],
          [0, WALL_YAW[wall], 0],
        );
      else
        kit.mat(
          PANEL,
          BOX,
          onWall(wall, a, 2.5, 0.04),
          sized(wall, 1.3, 1.6, 0.08),
        );
    }
    kit.box(
      "matte",
      "#0c0a10",
      onWall(wall, -0.1, HEIGHT - 0.08, 0.06),
      sized(wall, 11.8, 0.16, 0.12),
    );
  }
  kit.mat(wearMaterial(), UP, [0, 0.006, 3.6], [8, 1, 3]);
  kit.mat(wearMaterial(), UP, [0, 0.006, -1.2], [5, 1, 3]);
  lightPool(kit, [0, 1.4], 7, "#ffb878", 0.12);

  // ---- the stage deck, wedge monitors on its lip ----
  kit.mat(
    DECK,
    BOX,
    [0, STAGE.height / 2, (STAGE.z0 + STAGE.z1) / 2],
    [STAGE.x1 - STAGE.x0, STAGE.height, STAGE.z1 - STAGE.z0],
  );
  for (const x of [-1.6, 1.6])
    kit.box(
      "matte",
      "#17141c",
      [x, STAGE.height + 0.14, STAGE.z1 - 0.3],
      [0.6, 0.3, 0.4],
      [-0.5, 0, 0],
    );
  for (const x of [-2.7, 2.7]) {
    kit.box(
      "matte",
      "#0e0c12",
      [x, STAGE.height + 0.6, STAGE.z0 + 0.4],
      [0.5, 1.2, 0.4],
    );
    kit.cyl(
      "matte",
      "#1c1a22",
      [x, STAGE.height + 0.4, STAGE.z0 + 0.61],
      0.3,
      0.02,
      [Math.PI / 2, 0, 0],
    );
  }

  // ---- booths: plum banquettes, low tables with the kit of a singing room ----
  for (const z of BOOTH_ZS)
    for (const side of ["W", "E"] as const) {
      banquette(kit, side, X, z - 0.95, z + 0.95, PLUM, 0.55);
      const sx = side === "W" ? -1 : 1;
      const tx = sx * TABLE_X;
      kit.box("gloss", "#17121c", [tx, 0.42, z], [0.5, 0.04, 0.9]);
      for (const dz of [-0.38, 0.38])
        kit.box("metal", "#2a2630", [tx, 0.2, z + dz], [0.4, 0.4, 0.04]);
      // a menu tablet standing on its case, glowing softly
      kit.box("matte", "#0e0c12", [tx, 0.5, z - 0.3], [0.2, 0.01, 0.15]);
      kit.box(
        "matte",
        "#0e0c12",
        [tx - sx * 0.05, 0.56, z - 0.3],
        [0.01, 0.14, 0.2],
        [0, 0, sx * 0.3],
      );
      kit.box(
        "glow",
        hdr("#9fd0ff", 0.5),
        [tx - sx * 0.043, 0.56, z - 0.3],
        [0.004, 0.12, 0.17],
        [0, 0, sx * 0.3],
      );
      // two mics in a holder, a tambourine, glasses
      kit.cyl("matte", "#17141c", [tx, 0.5, z + 0.15], 0.1, 0.1);
      for (const dz of [-0.025, 0.025])
        kit.cyl("metal", "#b9bbc2", [tx, 0.62, z + 0.15 + dz], 0.03, 0.16, [
          0,
          0,
          dz * 6,
        ]);
      kit.cyl("matte", "#c8a060", [tx, 0.445, z + 0.32], 0.24, 0.02);
      kit.cyl("metal", "#b9bbc2", [tx + 0.04, 0.46, z + 0.32], 0.22, 0.005);
      tumbler(kit, [tx + 0.05, 0.44, z - 0.05], "#c8a050");
      // the drinks ledge's glasses, on the wall above the banquette
      for (const dz of [-0.5, 0.3])
        tumbler(kit, onWall(side, z + dz, 1.17, 0.14), "#c8a050");
    }

  // ---- the drinks cart: two wood tiers on brass legs ----
  for (const y of [0.4, 0.84])
    kit.mat(CART, BOX, [CART_AT[0], y - 0.02, CART_AT[1]], [1.1, 0.04, 0.5]);
  for (const dx of [-0.52, 0.52])
    for (const dz of [-0.22, 0.22])
      kit.box(
        "metal",
        BRASS,
        [CART_AT[0] + dx, 0.45, CART_AT[1] + dz],
        [0.03, 0.9, 0.03],
      );

  // ---- sconces, flyers, price card, room number, exit ----
  for (const a of [-3, 0.2, 3.4]) {
    sconce(kit, onWall("W", a, 3.4, 0), WALL_YAW.W, hdr("#ffb878", 1.4));
    sconce(kit, onWall("E", a, 3.4, 0), WALL_YAW.E, hdr("#ffb878", 1.4));
  }
  [-4.6, -3.6, 3.6, 4.6].forEach((x, i) =>
    poster(
      kit.batch,
      { x, y: 2.0 + (i % 2) * 0.5, z: BACK + 0.04 },
      i * 2 + 1,
      0.55,
      0.55,
    ),
  );
  kit.mat(
    boardSign(
      "kl-price",
      "room 3",
      [
        "$32 / hour",
        "2 hr min. Fri-Sat",
        "drinks: ask at the bar",
        "tambourines free",
      ],
      { bg: "#e8e0d0", ink: "#2a2030", w: 320, h: 260 },
    ),
    FACE,
    onWall("W", 4.9, 1.7, 0.04),
    [0.7, 0.57, 1],
    [0, WALL_YAW.W, 0],
  );
  kit.mat(
    sign("kl-num", 64, 64, (ctx, w, h) => {
      ctx.fillStyle = "#17141c";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#c9a26a";
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = "#e8d098";
      ctx.textAlign = "center";
      ctx.font = `800 ${h * 0.62}px ${PRINT}`;
      ctx.fillText("3", w / 2, h * 0.72);
    }),
    FACE,
    onWall("W", 5.5, 2.5, 0.04),
    [0.2, 0.2, 1],
    [0, WALL_YAW.W, 0],
  );
  exitSign(kit, onWall("E", 5.2, 3.0, 0.04), WALL_YAW.E);
}
