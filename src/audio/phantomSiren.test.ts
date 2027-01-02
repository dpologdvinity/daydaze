// Tests for the phantom distant police siren parameter mapper.
import { test } from "node:test";
import assert from "node:assert/strict";
import { phantomSirenParams } from "./phantomSiren.ts";

test("phantomSirenParams is silent when sober or invalid", () => {
  assert.deepEqual(phantomSirenParams(0, 1.2), {
    gain: 0,
    freqHz: 600,
    cutoffHz: 450,
  });
  assert.deepEqual(phantomSirenParams(Number.NaN, 1), {
    gain: 0,
    freqHz: 600,
    cutoffHz: 450,
  });
  assert.deepEqual(phantomSirenParams(-0.5, 1), {
    gain: 0,
    freqHz: 600,
    cutoffHz: 450,
  });
});

test("phantomSirenParams produces a soft muffled Doppler sweep when active", () => {
  const a = phantomSirenParams(1, 0);
  const b = phantomSirenParams(1, 1.2);
  assert.ok(a.gain > 0 && a.gain <= 0.08);
  assert.ok(a.freqHz >= 450 && a.freqHz <= 900);
  assert.ok(b.freqHz >= 450 && b.freqHz <= 900);
  assert.notEqual(a.freqHz, b.freqHz);
  assert.ok(a.cutoffHz > 400 && a.cutoffHz < 1200);
});
