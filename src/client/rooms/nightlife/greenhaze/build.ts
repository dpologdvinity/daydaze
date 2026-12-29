// Green Haze's fit-out, look only: a flat white 3.6 m ceiling with warm 3500 K
// LED strips and recessed lights, the back wall faced in wood slats, two
// locked wall cabinets with menu screens over them, product boxes on the
// counter shelves, point-of-sale tablets and an LED strip on the counter, and
// the required notices by the door (age placard, ID, please enjoy
// responsibly). The screens show layout only (category chips and price bars),
// no product wording: every substance reference stays where ../GreenHaze.tsx
// already has it, behind the age gate (ADULT_ROOMS / roomAllowed in
// src/game/core/age.ts, client flag ADULT_OK). Built once in `useMemo` by
// ../GreenHaze.tsx and disposed with it. Note the walls in GreenHaze.tsx
// stand 4.2 m tall, 0.6 m above this 3.6 m ceiling plane.

import type * as THREE from "three";
import {
  BOUNDS,
  COUNTER,
  WALL_CASES,
} from "../../../../game/venues/nightlife/greenHaze.ts";
import {
  BOX,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  seeded,
  sign,
} from "../../shops/food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";

// Room bounds in meters: x0/x1 west/east, z0 north (the counter and slat
// wall), z1 south (the open front). W and D are the width and depth.
const { x0, x1, z0, z1 } = BOUNDS;
const D = z1 - z0;
const W = x1 - x0;
/** Floor to the white ceiling, meters. */
export const CEILING = 3.6;
/** 3500 K LED: warm white. */
const LED = hdr("#ffe2b8", 2.2);
/** Wood slat color for the back wall (sRGB hex). */
const SLAT = "#b98a58";
/** Near-black for frames, tablets and screens bezels. */
const INK = "#18181c";

/** A menu screen: category chips and price bars only, no product names. */
function menu(key: string, title: string) {
  return sign(
    key,
    384,
    216,
    (ctx, w, h) => {
      ctx.fillStyle = "#101a14";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#7dff6b";
      ctx.textAlign = "left";
      ctx.font = `bold 30px ${PRINT}`;
      ctx.fillText(title, 20, 42);
      const chips = ["Staff picks", "New in", "House favorites"];
      chips.forEach((c, i) => {
        ctx.fillStyle = "#1f3a28";
        ctx.fillRect(20 + i * 120, 58, 112, 26);
        ctx.fillStyle = "#dff8ef";
        ctx.font = `15px ${PRINT}`;
        ctx.fillText(c, 28 + i * 120, 77);
      });
      for (let r = 0; r < 4; r++) {
        const y = 108 + r * 24;
        ctx.fillStyle = "#2c4a38";
        ctx.fillRect(20, y, 170 + ((r * 37) % 60), 10);
        ctx.fillStyle = "#c9a227";
        ctx.fillRect(w - 80, y, 56, 10);
      }
    },
    0.9,
  );
}

/** A framed notice: a heading and up to three short lines. */
function notice(key: string, heading: string, lines: readonly string[]) {
  return sign(key, 256, 320, (ctx, w, h) => {
    ctx.fillStyle = "#f7f4ec";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#a31d2b";
    ctx.fillRect(0, 0, w, 78);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = `bold 46px ${PRINT}`;
    ctx.fillText(heading, w / 2, 56);
    ctx.fillStyle = "#26262c";
    ctx.font = `24px ${PRINT}`;
    lines.forEach((l, i) => ctx.fillText(l, w / 2, 130 + i * 40));
  });
}

/** A product box: a small paper carton, in a muted color. */
function carton(
  kit: Kit,
  rnd: () => number,
  x: number,
  y: number,
  z: number,
  n: number,
) {
  const colors = ["#e8e2d4", "#9bb59a", "#d8b98a", "#c9d3dc", "#b8a0c0"];
  for (let i = 0; i < n; i++) {
    const h = 0.14 + rnd() * 0.1;
    kit.box(
      "matte",
      colors[Math.floor(rnd() * colors.length)] ?? "#e8e2d4",
      [x + i * 0.2, y + h / 2, z],
      [0.15, h, 0.1],
    );
  }
}

/**
 * Everything the dispensary adds on top of ../GreenHaze.tsx's shell: ceiling
 * and LED strips, slat wall, counter shelf cartons, point-of-sale kit, the
 * two wall cabinets with menu screens, and the age notices by the door.
 * Returns one merged group; the caller owns disposal (disposeGroup).
 */
export function buildGreenHazeShop(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(7731);

  // the ceiling: flat white, warm LED strips and recessed lights, all
  // facing down so the elevated camera sees straight in
  kit.piece("matte", DOWN, "#f3f0ea", [0, CEILING - 0.002, 0], [W, 1, D]);
  for (const x of [-4.2, 0, 4.2])
    for (const z of [-3.4, 0.4, 4]) {
      kit.piece(
        "matte",
        DOWN,
        "#d9d6ce",
        [x, CEILING - 0.006, z],
        [2.5, 1, 0.34],
      );
      kit.piece("glow", DOWN, LED, [x, CEILING - 0.01, z], [2.4, 1, 0.24]);
    }

  // the back wall in wood slats over a dark backing
  const slatTop = 3.5;
  kit.box("matte", "#2a2018", [0, slatTop / 2, z0 + 0.02], [W, slatTop, 0.04]);
  for (let x = x0 + 0.1; x < x1; x += 0.13)
    kit.box("matte", SLAT, [x, slatTop / 2, z0 + 0.05], [0.08, slatTop, 0.03]);

  // product cartons on the counter's three shelves, backed by the slats
  const cx = (COUNTER.x0 + COUNTER.x1) / 2;
  for (const y of [1.5, 2.1, 2.7]) {
    for (let k = 0; k < 6; k++)
      carton(kit, rnd, COUNTER.x0 + 0.3 + k * 1.15, y + 0.025, z0 + 0.2, 4);
    kit.box(
      "glow",
      LED,
      [cx, y - 0.04, z0 + 0.32],
      [COUNTER.x1 - COUNTER.x0, 0.015, 0.02],
    );
  }

  // the counter: a lit foot strip, point-of-sale tablets and a receipt printer
  kit.box(
    "glow",
    hdr("#fff2d8", 1.8),
    [cx, 0.06, COUNTER.z1 + 0.01],
    [COUNTER.x1 - COUNTER.x0, 0.025, 0.02],
  );
  for (const x of [-2.2, 0.6, 2.8]) {
    kit.box("matte", INK, [x, 1.13, COUNTER.z0 + 0.25], [0.3, 0.02, 0.2]);
    kit.box(
      "matte",
      INK,
      [x, 1.2, COUNTER.z0 + 0.2],
      [0.28, 0.2, 0.014],
      [-0.3, 0, 0],
    );
    kit.box(
      "matte",
      "#e8e6e0",
      [x + 0.34, 1.16, COUNTER.z0 + 0.25],
      [0.12, 0.1, 0.14],
    );
  }

  // the locked wall cabinets: a white body, a glass door, a brass lock, with
  // a menu screen over each
  for (const [i, [x, z]] of WALL_CASES.entries()) {
    // a hollow cabinet: back, sides, top and a plinth, so the shelves show
    kit.box("matte", "#e9e4d8", [x, 0.9, z - 0.255], [1.2, 1.8, 0.04]);
    for (const dx of [-0.58, 0.58])
      kit.box("matte", "#e9e4d8", [x + dx, 0.9, z], [0.04, 1.8, 0.55]);
    kit.box("matte", "#e9e4d8", [x, 1.79, z], [1.2, 0.04, 0.55]);
    kit.box("matte", "#e9e4d8", [x, 0.1, z], [1.2, 0.2, 0.55]);
    kit.mat(GLASS, BOX, [x, 1.0, z + 0.27], [1.12, 1.55, 0.03]);
    for (const y of [0.55, 1.0, 1.45]) {
      kit.box("matte", "#f4f0ea", [x, y, z], [1.12, 0.02, 0.44]);
      carton(kit, rnd, x - 0.4, y + 0.01, z, 4);
    }
    kit.box("metal", "#c9a227", [x + 0.5, 1.0, z + 0.3], [0.05, 0.09, 0.03]);
    kit.box("glow", LED, [x, 1.78, z + 0.22], [1.1, 0.02, 0.02]);
    kit.mat(
      menu(`greenhaze-menu-${i}`, i ? "Specials" : "Menu"),
      FACE,
      [x, 2.5, z0 + 0.075],
      [1.3, 0.73, 1],
    );
    kit.box("matte", INK, [x, 2.5, z0 + 0.06], [1.36, 0.79, 0.03]);
  }

  // the notices by the door: an age placard and a reminder, framed
  kit.mat(
    notice("greenhaze-age", "18+", ["Valid ID required", "No ID, no entry"]),
    FACE,
    [x0 + 0.04, 1.6, 4.3],
    [0.5, 0.625, 1],
    [0, Math.PI / 2, 0],
  );
  kit.box("matte", INK, [x0 + 0.02, 1.6, 4.3], [0.03, 0.68, 0.55]);
  kit.mat(
    sign("greenhaze-note", 256, 128, (ctx, w, h) => {
      ctx.fillStyle = "#f7f4ec";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#26262c";
      ctx.textAlign = "center";
      ctx.font = `34px ${HAND}`;
      ctx.fillText("Please enjoy", w / 2, 56);
      ctx.fillText("responsibly", w / 2, 98);
    }),
    FACE,
    [x0 + 0.04, 1.6, 5.05],
    [0.5, 0.25, 1],
    [0, Math.PI / 2, 0],
  );
  kit.box("matte", INK, [x0 + 0.02, 1.6, 5.05], [0.03, 0.29, 0.55]);

  return kit.build();
}
