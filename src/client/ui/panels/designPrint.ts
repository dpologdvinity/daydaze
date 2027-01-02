// Renders the exact stored before/after furniture layouts as a printable design
// board, then uses the ordinary photo album's framing and storage.
import {
  DESIGN_BRIEFS,
  type DesignDraft,
} from "../../../game/home/designCommissions.ts";
import {
  FURNITURE_CATALOG,
  footprint,
  type Furniture,
} from "../../../game/home/decor.ts";

const TINTS = ["#b6a18d", "#e69ebf", "#f7e9cb", "#86d7d0"];
/** Two scaled plan panels, with a separate row for wall-mounted pieces. */
export function drawDesignPrint(
  canvas: HTMLCanvasElement,
  entry: DesignDraft,
): boolean {
  canvas.width = 820;
  canvas.height = 430;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.fillStyle = "#241e36";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fffaf4";
  ctx.font = "bold 28px Georgia";
  ctx.fillText(DESIGN_BRIEFS[entry.id].title, 24, 38);
  const draw = (label: string, pieces: readonly Furniture[], x: number) => {
    ctx.fillStyle = "#fffaf4";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText(label, x, 68);
    const size = 46,
      y = 76;
    for (let col = 0; col < 8; col++)
      for (let row = 0; row < 7; row++) {
        ctx.fillStyle = row === 0 ? "#51445f" : "#383049";
        ctx.fillRect(x + col * size, y + row * size, size - 1, size - 1);
      }
    for (const item of pieces) {
      const piece = FURNITURE_CATALOG[item.id];
      const { w, d } = footprint(item.id, item.rotation);
      const left = x + item.cell[0] * size,
        top = y + (piece.wall ? 0 : item.cell[1] + 1) * size;
      ctx.fillStyle = TINTS[item.variant ?? 0] ?? TINTS[0];
      ctx.fillRect(left + 1, top + 1, w * size - 3, d * size - 3);
      ctx.fillStyle = "#1d1723";
      ctx.font = "10px sans-serif";
      ctx.fillText(piece.name, left + 4, top + 15, w * size - 8);
    }
  };
  draw("Before", entry.before, 24);
  draw("Accepted design", entry.after, 428);
  return true;
}
