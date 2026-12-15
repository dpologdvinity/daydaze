// The overlay's text must stay readable on glass over the brightest scene.
import assert from "node:assert/strict";
import { test } from "node:test";
import { composite, contrastRatio, parseHex } from "./contrast.ts";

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

test("contrastRatio matches the WCAG extremes", () => {
  assert.ok(Math.abs(contrastRatio([0, 0, 0], WHITE) - 21) < 1e-9);
  assert.equal(contrastRatio(WHITE, WHITE), 1);
});

test("parseHex rejects malformed colors", () => {
  assert.throws(() => parseHex("#fff"));
});
