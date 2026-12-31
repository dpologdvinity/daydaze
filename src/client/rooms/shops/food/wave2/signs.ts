// Canvas drawings for the small printed signs every food interior hangs by
// its door: the health-inspection letter grade and a lit EXIT sign. Plain 2D
// painting for `sign()` (food/real/kit.ts); no fonts are loaded, so every
// stack ends in a generic family. Used by most of the food rooms (and the
// patisserie, espresso lab and skate diner); part of the shops rooms (see
// ../../README.md).

import { PRINT } from "../real/kit.ts";

/** The inspection card: a blue and white letter grade. */
export function drawGrade(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1f4f9a";
  ctx.fillRect(0, 0, w, h * 0.22);
  ctx.fillStyle = "#f4f6f8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.14}px ${PRINT}`;
  ctx.fillText("GRADE", w / 2, h * 0.11);
  ctx.fillStyle = "#1f4f9a";
  ctx.font = `900 ${h * 0.55}px ${PRINT}`;
  ctx.fillText("A", w / 2, h * 0.58);
  ctx.font = `600 ${h * 0.06}px ${PRINT}`;
  ctx.fillText("Sanitary inspection", w / 2, h * 0.92, w * 0.9);
}

/** A lit red EXIT sign: red letters on near-black, meant to be drawn with a glow. */
export function drawExit(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#2a0a0a";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#ff5a4a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${h * 0.62}px ${PRINT}`;
  ctx.fillText("EXIT", w / 2, h * 0.54);
}
