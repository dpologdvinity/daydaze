// Shared client-side stencil painter for the editor preview and the world
// mural. It consumes only validated bounded polygon marks, never image URLs.
import {
  MURAL_COLS,
  MURAL_ROWS,
  muralVertices,
  type MuralMark,
} from "../../../../game/hobbies/murals.ts";
import { PAINTS } from "../../../../game/minigames/painting.ts";

const CELL = 32;
export const MURAL_WIDTH = MURAL_COLS * CELL;
export const MURAL_HEIGHT = MURAL_ROWS * CELL;

export function drawMural(
  ctx: CanvasRenderingContext2D,
  marks: readonly MuralMark[],
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, MURAL_WIDTH, MURAL_HEIGHT);
  ctx.clip();
  ctx.fillStyle = PAINTS[1];
  ctx.fillRect(0, 0, MURAL_WIDTH, MURAL_HEIGHT);
  for (const mark of marks) {
    ctx.fillStyle = PAINTS[mark.paint] ?? PAINTS[0];
    ctx.beginPath();
    for (const [index, [x, y]] of muralVertices(mark).entries()) {
      if (index === 0) ctx.moveTo(x * CELL, y * CELL);
      else ctx.lineTo(x * CELL, y * CELL);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
