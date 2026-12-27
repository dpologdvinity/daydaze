// The overlay's text must stay readable on glass over the brightest scene.
import assert from "node:assert/strict";
import { test } from "node:test";
import { composite, contrastRatio, luminance, parseHex } from "./contrast.ts";

// Token values copied from src/client/ui/tokens.css (--text, --glass); keep in step.
const TEXT = parseHex("#f5f1f7");
const GLASS_RGB = [12, 8, 16] as const;
const GLASS_ALPHA = 0.64;
const WHITE = [255, 255, 255] as const;

test("--text on --glass over a white scene is at least 4.5:1", () => {
  const backdrop = composite(GLASS_RGB, GLASS_ALPHA, WHITE);
  const ratio = contrastRatio(TEXT, backdrop);
  assert.ok(ratio >= 4.5, `contrast ${ratio.toFixed(2)}:1 is under 4.5:1`);
});

test("contrastRatio matches the WCAG extremes and is symmetric", () => {
  assert.ok(Math.abs(contrastRatio([0, 0, 0], WHITE) - 21) < 1e-9);
  assert.ok(Math.abs(contrastRatio(WHITE, [0, 0, 0]) - 21) < 1e-9);
  assert.equal(contrastRatio(WHITE, WHITE), 1);
});

test("luminance follows both the linear toe and gamma curve", () => {
  const lowS = 10 / 255; // <= 0.04045 (linear segment)
  assert.ok(Math.abs(luminance([10, 10, 10]) - lowS / 12.92) < 1e-12);
  const highS = 11 / 255; // > 0.04045 (gamma segment)
  assert.ok(
    Math.abs(luminance([11, 11, 11]) - ((highS + 0.055) / 1.055) ** 2.4) <
      1e-12,
  );
  const primarySum =
    luminance([255, 0, 0]) + luminance([0, 255, 0]) + luminance([0, 0, 255]);
  assert.ok(Math.abs(primarySum - 1) < 1e-12);
});

test("composite interpolates between background and foreground", () => {
  assert.deepEqual(
    composite([10, 20, 30], 0, [100, 150, 200]),
    [100, 150, 200],
  );
  assert.deepEqual(composite([10, 20, 30], 1, [100, 150, 200]), [10, 20, 30]);
  assert.deepEqual(composite([0, 100, 200], 0.5, [100, 0, 100]), [50, 50, 150]);
});

test("parseHex parses uppercase digits and rejects malformed colors", () => {
  assert.deepEqual(parseHex("#0A1B2C"), [10, 27, 44]);
  for (const bad of ["#fff", "001122", "#00112233", "#gggggg", ""]) {
    assert.throws(() => parseHex(bad), /not a #rrggbb color/);
  }
});
