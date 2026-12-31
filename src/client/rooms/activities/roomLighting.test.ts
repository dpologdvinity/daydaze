// Timing regressions for the haunted corridor and runway photographers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraFlashSlot, hauntGreenIntensity } from "./roomLighting.ts";

test("the entire runway shares at most two flash onsets per second", () => {
  for (let start = 0; start < 1000; start += 7) {
    let count = 0;
    let previous = cameraFlashSlot((start - 1) / 1000);
    for (let ms = start; ms < start + 1000; ms++) {
      const current = cameraFlashSlot(ms / 1000);
      if (current !== null && current !== previous) count++;
      previous = current;
    }
    assert.ok(count <= 2);
  }
  assert.equal(cameraFlashSlot(0.5), 1);
  assert.equal(cameraFlashSlot(0.6), null);
});

test("the haunted light eases through one pulse per second and can hold steady", () => {
  assert.equal(hauntGreenIntensity(0, false), hauntGreenIntensity(1, false));
  assert.ok(hauntGreenIntensity(0, false) < hauntGreenIntensity(0.25, false));
  assert.ok(hauntGreenIntensity(0.25, false) < hauntGreenIntensity(0.5, false));
  assert.ok(hauntGreenIntensity(0.5, false) > hauntGreenIntensity(0.75, false));
  assert.equal(hauntGreenIntensity(0, true), hauntGreenIntensity(0.5, true));
});
