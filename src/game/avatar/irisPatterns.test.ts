// Iris patterns: the catalog's ids are unique with "painted" first, every
// texture file exists, and tintIris moves the iris toward a color while
// leaving the sclera and pupil alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  IRIS_NATURAL_COLOR,
  IRIS_PATTERNS,
  IRIS_TINT,
  tintIris,
} from "./irisPatterns.ts";

test("the catalog starts with the painted iris and has unique ids", () => {
  assert.equal(IRIS_PATTERNS[0].id, "painted");
  const ids = IRIS_PATTERNS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length > 36, "wider than a base-36 digit would not fit");
  for (const p of IRIS_PATTERNS) assert.match(p.id, /^[a-z0-9-]+$/);
});

test("every textured pattern ships its file", () => {
  for (const p of IRIS_PATTERNS.slice(1))
    assert.ok(
      existsSync(
        new URL(
          `../../../public/models/doll/textures/iris/${p.id}.webp`,
          import.meta.url,
        ),
      ),
      p.id,
    );
});

/** A 64 px square: sclera white, an iris of one color, a black pupil. */
function sample(): Uint8ClampedArray {
  const size = 64;
  const px = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - 32, y + 0.5 - 32) / size;
      const c =
        d < 0.08 ? [0, 0, 0] : d < 0.27 ? [100, 100, 100] : [240, 236, 232];
      px.set([...c, 255], (y * size + x) * 4);
    }
  return px;
}
const at = (px: Uint8ClampedArray, x: number, y: number) => [
  ...px.slice((y * 64 + x) * 4, (y * 64 + x) * 4 + 4),
];

test("tintIris eases the iris toward the color and spares sclera and pupil", () => {
  const px = sample();
  tintIris(px, 64, [200, 100, 50], 0.27, 0.08);
  const [r, g, b, a] = at(px, 32 + 10, 32);
  // 100 -> 100 + (200 - 100) * IRIS_TINT, and so on per channel
  assert.deepEqual(
    [r, g, b, a],
    [
      Math.round(100 + 100 * IRIS_TINT),
      Math.round(100 + 0 * IRIS_TINT),
      Math.round(100 - 50 * IRIS_TINT),
      255,
    ],
  );
  assert.deepEqual(at(px, 32, 32), [0, 0, 0, 255]);
  assert.deepEqual(at(px, 2, 2), [240, 236, 232, 255]);
  // a textured pupil that is not pure black is left alone too
  const lit = sample();
  lit.set([40, 30, 30, 255], (32 * 64 + 33) * 4);
  tintIris(lit, 64, [200, 100, 50], 0.27, 0.08);
  assert.deepEqual(at(lit, 33, 32), [40, 30, 30, 255]);
});

test("tintIris clamps the gain and leaves an empty ring alone", () => {
  const px = sample();
  // a near-black target cannot drop the iris below 35% of its value
  tintIris(px, 64, [0, 0, 0], 0.27, 0.08);
  const [r] = at(px, 42, 32);
  assert.ok(r >= 100 * (1 - (1 - 0.35) * IRIS_TINT) - 1, `${r}`);
  // pupil radius covering the whole iris leaves no ring to measure
  const flat = sample();
  tintIris(flat, 64, [255, 0, 0], 0.27, 0.3);
  assert.deepEqual(flat, sample());
});

test("the natural color is a catalog color", () => {
  assert.match(IRIS_NATURAL_COLOR, /^#[0-9a-f]{6}$/);
});
