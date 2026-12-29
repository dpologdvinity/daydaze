// Canvas drawings for the signs of the third-wave food rooms: a handwritten
// or printed priced board, a notice card (hours, house rules) and the flag of
// the Philippines. Plain 2D painting for `sign()` (food/real/kit.ts); every
// word is handwritten copy, and no font is loaded, so each stack ends in a
// generic family. Used by the espresso lab and skate diner (and the Kamayan
// hall); part of the shops rooms (see ../../README.md).

import { HAND, PRINT } from "../real/kit.ts";

/** Shorthand for the canvas context every painter takes. */
type Ctx = CanvasRenderingContext2D;

/** One line of a board: a name, an optional note under it and a price. */
export type BoardRow = {
  name: string;
  price?: string;
  note?: string | undefined;
};

/** The look of a board: paper, ink, accent (the title bar and rules) and font. */
export type BoardStyle = {
  paper: string;
  ink: string;
  accent: string;
  font: string;
  /** Chalk and slate boards get a wood frame and chalk dust. */
  chalk?: boolean;
};

/** A dark slate with chalk-white ink and a gold accent, in the handwritten font. */
export const CHALKBOARD: BoardStyle = {
  paper: "#23282a",
  ink: "#f1ede0",
  accent: "#e8c76a",
  font: HAND,
  chalk: true,
};

/** Cream paper with dark ink and a red accent, in the printed font. */
export const PRINTED: BoardStyle = {
  paper: "#fbf6ea",
  ink: "#2a2420",
  accent: "#b3261e",
  font: PRINT,
};

/**
 * A priced board: a title, a rule and one line per row with the price at the
 * right edge. Rows that carry a note print it smaller under the name.
 */
export function drawBoard(
  title: string,
  rows: readonly BoardRow[],
  foot: string | undefined,
  style: BoardStyle,
) {
  return (ctx: Ctx, w: number, h: number) => {
    ctx.fillStyle = style.paper;
    ctx.fillRect(0, 0, w, h);
    if (style.chalk) {
      // chalk dust smears at fixed positions (no random), then a wood frame
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      for (let i = 0; i < 40; i++)
        ctx.fillRect((i * 97) % w, (i * 61) % h, 140, 2 + (i % 3));
      ctx.strokeStyle = "#8a6a48";
      ctx.lineWidth = h * 0.03;
      ctx.strokeRect(0, 0, w, h);
    }
    const pad = w * 0.06;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = style.accent;
    ctx.font = `800 ${h * 0.1}px ${style.font}`;
    ctx.fillText(title, w / 2, h * 0.1, w - pad * 2);
    ctx.fillStyle = style.accent;
    ctx.fillRect(pad, h * 0.17, w - pad * 2, h * 0.008);
    const top = h * 0.24;
    const room = foot ? h * 0.66 : h * 0.74;
    const step = room / rows.length;
    rows.forEach((r, i) => {
      const y = top + step * (i + 0.45);
      ctx.fillStyle = style.ink;
      ctx.textAlign = "left";
      ctx.font = `700 ${Math.min(h * 0.07, step * 0.5)}px ${style.font}`;
      ctx.fillText(r.name, pad, r.note ? y - step * 0.12 : y, w * 0.68);
      if (r.note) {
        ctx.font = `500 ${Math.min(h * 0.045, step * 0.3)}px ${style.font}`;
        ctx.globalAlpha = 0.75;
        ctx.fillText(r.note, pad, y + step * 0.26, w * 0.7);
        ctx.globalAlpha = 1;
      }
      if (r.price) {
        ctx.textAlign = "right";
        ctx.font = `800 ${Math.min(h * 0.07, step * 0.5)}px ${style.font}`;
        ctx.fillStyle = style.chalk ? style.accent : style.ink;
        ctx.fillText(r.price, w - pad, y);
      }
    });
    if (foot) {
      ctx.textAlign = "center";
      ctx.fillStyle = style.ink;
      ctx.globalAlpha = 0.8;
      ctx.font = `600 ${h * 0.05}px ${style.font}`;
      ctx.fillText(foot, w / 2, h * 0.93, w - pad * 2);
      ctx.globalAlpha = 1;
    }
  };
}

/**
 * A notice card: a framed heading and short lines of plain text, ink on
 * paper, with the lines' size shrinking to fit as their count grows.
 */
export function drawNotice(
  heading: string,
  lines: readonly string[],
  paper = "#f6f2e6",
  ink = "#26221e",
  accent = "#b3261e",
) {
  return (ctx: Ctx, w: number, h: number) => {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(2, h * 0.025);
    ctx.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h * 0.94);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = accent;
    ctx.font = `800 ${h * 0.14}px ${PRINT}`;
    ctx.fillText(heading, w / 2, h * 0.17, w * 0.88);
    ctx.fillStyle = ink;
    const step = (h * 0.7) / lines.length;
    ctx.font = `600 ${Math.min(h * 0.095, step * 0.6)}px ${PRINT}`;
    lines.forEach((l, i) =>
      ctx.fillText(l, w / 2, h * 0.32 + step * (i + 0.5), w * 0.9),
    );
  };
}

/**
 * The flag of the Philippines: a blue field over a red one, a white triangle
 * at the hoist with a sun (24 rays: eight long primary rays alternating with
 * pairs of short ones) and a five-pointed star at each corner of the triangle
 * (the third star is drawn at its apex). A painter for `sign()`; the
 * Filipino joint has its own simplified copy.
 */
export function drawFlag(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = "#0b3a8f";
  ctx.fillRect(0, 0, w, h / 2);
  ctx.fillStyle = "#c8102e";
  ctx.fillRect(0, h / 2, w, h / 2);
  ctx.fillStyle = "#f4f1ea";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.5, h / 2);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  const sun = (cx: number, cy: number, r: number) => {
    ctx.fillStyle = "#f6c523";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f6c523";
    ctx.lineWidth = r * 0.07;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const long = i % 3 === 0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.42, cy + Math.sin(a) * r * 0.42);
      ctx.lineTo(
        cx + Math.cos(a) * r * (long ? 0.98 : 0.7),
        cy + Math.sin(a) * r * (long ? 0.98 : 0.7),
      );
      ctx.stroke();
    }
  };
  sun(w * 0.17, h / 2, h * 0.3);
  const star = (cx: number, cy: number, r: number) => {
    ctx.fillStyle = "#f6c523";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 ? r * 0.4 : r;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  };
  star(w * 0.045, h * 0.1, h * 0.07);
  star(w * 0.045, h * 0.9, h * 0.07);
  star(w * 0.4, h / 2, h * 0.07);
}
