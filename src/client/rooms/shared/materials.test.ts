// Shared room materials and texture helpers. Textures are drawn on a stub 2D
// context that records the calls, since Node has no canvas.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  GOLD,
  LACQUER,
  canvasTex,
  gradientTex,
  hdr,
  neonMat,
} from "./materials.ts";

type Call = [string, ...unknown[]];

/** Installs a fake `document.createElement("canvas")` for the test's duration. */
function fakeCanvas(t: { after: (fn: () => void) => void }, hasContext = true) {
  const calls: Call[] = [];
  const stops: [number, string][] = [];
  const ctx = {
    createLinearGradient: (...a: number[]) => {
      calls.push(["gradient", ...a]);
      return { addColorStop: (o: number, c: string) => stops.push([o, c]) };
    },
    fillRect: (...a: number[]) => calls.push(["fillRect", ...a]),
    fillStyle: "",
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => (hasContext ? ctx : null),
  };
  const had = "document" in globalThis;
  const before = Reflect.get(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    value: { createElement: () => canvas },
    configurable: true,
    writable: true,
  });
  t.after(() => {
    if (had)
      Object.defineProperty(globalThis, "document", {
        value: before,
        configurable: true,
        writable: true,
      });
    else Reflect.deleteProperty(globalThis, "document");
  });
  return { calls, stops, canvas, ctx };
}

test("hdr pushes a color past 1 for bloom", () => {
  const c = hdr("#ffffff", 4);
  assert.ok(c.r > 3.9 && c.g > 3.9 && c.b > 3.9);
});

test("the shared gold and lacquer are metal and sheen as designed", () => {
  assert.equal(GOLD.metalness, 1);
  assert.ok(LACQUER.metalness < 0.5);
  assert.notEqual(GOLD, LACQUER);
});

test("neonMat is unlit, not tone mapped and brighter with a higher k", () => {
  const dim = neonMat("#ff00aa", 1);
  const bright = neonMat("#ff00aa");
  assert.equal(bright.toneMapped, false);
  assert.ok(bright.color.r > dim.color.r * 3.9);
});

test("gradientTex paints the stops top to bottom on a canvas of the given size", (t) => {
  const { calls, stops, canvas } = fakeCanvas(t);
  const tex = gradientTex(
    [
      [0, "#000"],
      [1, "#fff"],
    ],
    8,
    64,
  );
  assert.ok(tex instanceof THREE.CanvasTexture);
  assert.deepEqual([canvas.width, canvas.height], [8, 64]);
  assert.deepEqual(stops, [
    [0, "#000"],
    [1, "#fff"],
  ]);
  assert.deepEqual(calls, [
    ["gradient", 0, 0, 0, 64],
    ["fillRect", 0, 0, 8, 64],
  ]);
});

test("gradientTex defaults to a 4 x 128 strip", (t) => {
  const { canvas } = fakeCanvas(t);
  gradientTex([[0, "#123"]]);
  assert.deepEqual([canvas.width, canvas.height], [4, 128]);
});

test("canvasTex draws, tags sRGB, and repeats only when asked", (t) => {
  fakeCanvas(t);
  let drawn = 0;
  const plain = canvasTex(16, 16, () => drawn++);
  assert.equal(drawn, 1);
  assert.equal(plain.colorSpace, THREE.SRGBColorSpace);
  assert.equal(plain.anisotropy, 8);
  assert.equal(plain.wrapS, THREE.ClampToEdgeWrapping);
  const tiled = canvasTex(16, 16, () => {}, [3, 2]);
  assert.equal(tiled.wrapS, THREE.RepeatWrapping);
  assert.equal(tiled.wrapT, THREE.RepeatWrapping);
  assert.deepEqual(tiled.repeat.toArray(), [3, 2]);
});

test("a browser without a 2D context throws a readable error", (t) => {
  fakeCanvas(t, false);
  assert.throws(() => canvasTex(4, 4, () => {}), /cannot draw to a 2D canvas/);
});
