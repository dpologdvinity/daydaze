// Tests for the eye-adaptation (auto-exposure) math.
import assert from "node:assert/strict";
import test from "node:test";
import {
  EXPOSURE_DEFAULTS,
  adaptLuminance,
  exposureForLuminance,
} from "./exposure.ts";

test("exposureForLuminance returns neutral 1.0 at middle gray", () => {
  assert.equal(exposureForLuminance(EXPOSURE_DEFAULTS.key), 1);
});

test("exposureForLuminance brightens dark scenes and clamps to max", () => {
  const dark = exposureForLuminance(0.09);
  assert.ok(dark > 1.5, `expected > 1.5, got ${dark}`);
  assert.equal(exposureForLuminance(0.0001), EXPOSURE_DEFAULTS.maxExposure);
  assert.equal(exposureForLuminance(0), EXPOSURE_DEFAULTS.maxExposure);
});

test("exposureForLuminance dims bright scenes and clamps to min", () => {
  const bright = exposureForLuminance(0.3);
  assert.ok(bright < 1, `expected < 1, got ${bright}`);
  assert.equal(exposureForLuminance(10), EXPOSURE_DEFAULTS.minExposure);
});

test("exposureForLuminance falls back to 1 on non-finite input", () => {
  assert.equal(exposureForLuminance(Number.NaN), 1);
  assert.equal(exposureForLuminance(Number.POSITIVE_INFINITY), 1);
  assert.equal(exposureForLuminance(-1), EXPOSURE_DEFAULTS.maxExposure);
});

test("adaptLuminance eases toward target and adapts faster to bright light", () => {
  const dt = 0.25;
  const brightening = adaptLuminance(0.05, 0.5, dt);
  const darkening = adaptLuminance(0.5, 0.05, dt);
  const fracBright = (brightening - 0.05) / (0.5 - 0.05);
  const fracDark = (0.5 - darkening) / (0.5 - 0.05);
  assert.ok(
    fracBright > fracDark,
    `expected light adaptation (${fracBright}) > dark adaptation (${fracDark})`,
  );
  assert.ok(brightening > 0.05 && brightening < 0.5);
  assert.ok(darkening < 0.5 && darkening > 0.05);
});

test("adaptLuminance holds steady on non-positive or non-finite dt", () => {
  assert.equal(adaptLuminance(0.2, 0.8, 0), 0.2);
  assert.equal(adaptLuminance(0.2, 0.8, -0.1), 0.2);
  assert.equal(adaptLuminance(0.2, 0.8, Number.NaN), 0.2);
});
