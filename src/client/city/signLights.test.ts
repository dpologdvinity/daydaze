// Regression tests for updateSignLights: signs must turn on when a daytime
// storm or dusk begins even when the player remains stationary (lightBase === 0).
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIGHT_INTENSITY } from "../../game/city/tuning.ts";
import { updateSignLights } from "./signLights.ts";

test("updateSignLights illuminates planned signs starting from zero daytime intensity", () => {
  const first = { intensity: 0 };
  const second = { intensity: 0 };
  const lights = [first, second, null];
  const signs = [{ color: "#ff88cc" }, undefined, { color: "#88ccff" }];
  const lightBase = [0, 0, 0];

  // Daytime storm begins while stationary: planned sign turns on; empty slot stays off.
  updateSignLights(lights, signs, lightBase, 0.42, 1);
  assert.equal(lightBase[0], LIGHT_INTENSITY * 0.42);
  assert.equal(first.intensity, LIGHT_INTENSITY * 0.42);
  assert.equal(lightBase[1], 0);
  assert.equal(second.intensity, 0);
  assert.equal(lightBase[2], 0);

  // Blackout scales active sign lights by grid power.
  updateSignLights(lights, signs, lightBase, 0.42, 0.25);
  assert.equal(first.intensity, LIGHT_INTENSITY * 0.42 * 0.25);

  // Storm clears in full daylight: sign lights return cleanly to zero.
  updateSignLights(lights, signs, lightBase, 0, 1);
  assert.equal(lightBase[0], 0);
  assert.equal(first.intensity, 0);
});
