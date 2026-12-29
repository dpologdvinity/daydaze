// Tests for the shared poster atlas (details.ts): design 2 is a soda cup, not
// the martini glass it used to be, since every room shares the atlas at every
// age (#1948).
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeCanvas } from "../../testing/fakeCanvas.test.ts";

type Call = readonly [string, ...unknown[]];

/** The recording proxy is a structural fake; this guard is where it becomes a context. */
const asCtx = (_x: object): _x is CanvasRenderingContext2D => true;

/** A 2D context that records every method call and ignores property writes. */
function recordingCtx(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const target = new Proxy(
    {},
    {
      get: (_t, name) =>
        typeof name === "string"
          ? (...args: unknown[]) => {
              calls.push([name, ...args]);
              return { addColorStop() {} };
            }
          : undefined,
      set: () => true,
    },
  );
  if (!asCtx(target)) throw new Error("unreachable");
  return { ctx: target, calls };
}

test("poster design 2 no longer draws the martini glass outline", async (t) => {
  // details.ts paints its atlas textures at import, which needs a canvas.
  installFakeCanvas(t);
  const { drawPosters } = await import("./details.ts");
  const { ctx, calls } = recordingCtx();
  drawPosters(ctx);
  // Design 2 sits at x 256..384, y 0..128. The martini was a cyan triangle
  // from (290,30) to (350,30) down to a point at (320,70) on a stem.
  const lineTos = calls
    .filter(([name]) => name === "lineTo")
    .map(([, x, y]) => `${x},${y}`);
  assert.ok(!lineTos.includes("350,30"), "no martini rim");
  assert.ok(!lineTos.includes("320,70"), "no martini bowl point");
  assert.ok(!lineTos.includes("320,100"), "no martini stem");
});
