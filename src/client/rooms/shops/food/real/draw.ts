// Canvas drawings shared by the food interiors' signs: a drink illustrated
// as a layered cup, and a lit list board (a title, a few priced lines, cups
// across the top). Plain 2D painting; no fonts are loaded, so every stack
// ends in a generic family. Used by ../BobaMatchaCafe.tsx; part of the shops
// rooms (see ../../README.md).

import { PRINT } from "./kit.ts";

/**
 * A layered cup in a dome lid with a straw, `s` px tall, base-centered at
 * (x, y) on the canvas. `bands` are the drink's layer colors from the bottom
 * up (the first is the bottom); `pearls` adds a clump of tapioca at the base.
 */
export function drawCup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  bands: readonly string[],
  pearls = false,
) {
  const top = s * 0.2;
  const bot = s * 0.13;
  const h = s;
  // body: a tapered cup clipped, then banded from the bottom up
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - top, y - h);
  ctx.lineTo(x + top, y - h);
  ctx.lineTo(x + bot, y);
  ctx.lineTo(x - bot, y);
  ctx.closePath();
  ctx.clip();
  const bh = h / bands.length;
  bands.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(x - top, y - (i + 1) * bh, top * 2, bh + 1);
  });
  if (pearls) {
    ctx.fillStyle = "#2a1a14";
    for (let k = 0; k < 14; k++) {
      ctx.beginPath();
      ctx.arc(
        x - bot + (k % 5) * bot * 0.5,
        y - 5 - Math.floor(k / 5) * 8,
        4,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.fillRect(x - top * 0.7, y - h, top * 0.25, h);
  ctx.restore();
  // dome lid and straw
  ctx.fillStyle = "rgba(235,245,245,0.85)";
  ctx.beginPath();
  ctx.ellipse(x, y - h, top * 1.05, s * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y - h, top * 0.8, s * 0.12, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = "#e8708a";
  ctx.lineWidth = s * 0.05;
  ctx.beginPath();
  ctx.moveTo(x + top * 0.2, y - h - s * 0.12);
  ctx.lineTo(x + top * 0.5, y - h - s * 0.42);
  ctx.stroke();
}

/** One drink in a board: its name, price and the cup that goes with it. */
export type Drink = {
  name: string;
  price: string;
  bands: readonly string[];
  pearls?: boolean;
};

/**
 * A lit board filling a `w` by `h` canvas: a title bar in `bar`, one cup per
 * drink across it with the name and price under each, and a footer line.
 * Prices are display text only.
 */
export function drawDrinkBoard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  bar: string,
  drinks: readonly Drink[],
  foot: string,
) {
  ctx.fillStyle = "#fbf8f0";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, w, h * 0.16);
  ctx.fillStyle = "#fbf8f0";
  ctx.font = `800 ${h * 0.1}px ${PRINT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(title, w / 2, h * 0.085);
  const n = drinks.length;
  drinks.forEach((d, i) => {
    const cx = (w * (i + 0.5)) / n;
    drawCup(ctx, cx, h * 0.55, h * 0.3, d.bands, d.pearls);
    ctx.fillStyle = "#2a2a2a";
    ctx.font = `700 ${h * 0.058}px ${PRINT}`;
    ctx.fillText(d.name, cx, h * 0.64, (w / n) * 0.92);
    ctx.fillStyle = bar;
    ctx.font = `800 ${h * 0.07}px ${PRINT}`;
    ctx.fillText(d.price, cx, h * 0.73);
  });
  ctx.fillStyle = "#555";
  ctx.font = `600 ${h * 0.048}px ${PRINT}`;
  ctx.fillText(foot, w / 2, h * 0.9, w * 0.94);
}
