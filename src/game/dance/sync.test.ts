// Dolls on one dance clip share a place in the loop: the same at any instant,
// advancing in step, anchored to the beat clock when there is one.

import assert from "node:assert/strict";
import { test } from "node:test";
import { danceBpm, danceRate, danceTime, syncOffset } from "./sync.ts";

const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test("two dolls starting at the same instant take the same place in the loop", () => {
  for (const period of [0.8333, 2.2, 5.3333])
    assert.equal(
      syncOffset(1234.5, null, period),
      syncOffset(1234.5, null, period),
    );
});

test("a doll that starts later is where the loop has got to, not back at the start", () => {
  const period = 2.2667;
  const first = syncOffset(100, null, period);
  const later = syncOffset(107.3, null, period);
  assert.ok(close((first + 7.3) % period, later));
});

test("with a tempo, the loop's first frame falls on the track's first beat and each turn after", () => {
  const tempo = { bpm: 120, startedAt: 40.25 };
  assert.ok(close(syncOffset(40.25, tempo, 2), 0));
  assert.ok(close(syncOffset(40.25 + 6, tempo, 2), 0));
  assert.ok(close(syncOffset(40.25 + 0.5, tempo, 2), 0.5));
});

test("the offset stays inside the loop, also before the track's first beat", () => {
  const tempo = { bpm: 128, startedAt: 10 };
  for (const now of [0, 9.9, 10, 10.1, 5000.77]) {
    const o = syncOffset(now, tempo, 3.1667);
    assert.ok(o >= 0 && o < 3.1667, `${now}: ${o}`);
  }
  assert.ok(close(syncOffset(9, tempo, 2), 1));
});

test("a loop with no length starts at its first frame", () => {
  assert.equal(syncOffset(55, null, 0), 0);
});

test("danceBpm folds fast tempos above 160 BPM to half-time", () => {
  assert.equal(danceBpm(128), 128);
  assert.equal(danceBpm(160), 160);
  assert.equal(danceBpm(190), 95);
  assert.equal(danceBpm(82), 82);
});

test("danceRate is 1 without a tempo or valid period", () => {
  assert.equal(danceRate(null, 2.2667), 1);
  assert.equal(danceRate({ bpm: 128, startedAt: 0 }, 0), 1);
  assert.equal(danceRate({ bpm: 0, startedAt: 0 }, 2), 1);
});

test("danceRate locks a clip period to an integer number of beats and syncOffset stays on-grid", () => {
  const tempo = { bpm: 128, startedAt: 10 };
  const period = 2.2667;
  const rate = danceRate(tempo, period);
  const beatSec = 60 / 128;
  const targetPeriod = period / rate;
  const beats = targetPeriod / beatSec;
  assert.ok(Math.abs(beats - Math.round(beats)) < 1e-9);
  // After one full targetPeriod, syncOffset with rate wraps back to 0 on the beat
  assert.ok(close(syncOffset(10, tempo, period, rate), 0));
  assert.ok(close(syncOffset(10 + targetPeriod, tempo, period, rate), 0));
  assert.ok(
    close(syncOffset(10 + targetPeriod * 0.5, tempo, period, rate), period / 2),
  );
});

test("danceRate scales a 4-beat 120 BPM clip proportionally to 128 BPM", () => {
  const rate = danceRate({ bpm: 128, startedAt: 0 }, 2);
  assert.ok(close(rate, 128 / 120));
});

test("danceRate keeps 190 BPM half-time in a natural speed range", () => {
  const rate = danceRate({ bpm: 190, startedAt: 0 }, 2.2667);
  assert.ok(rate > 0.7 && rate < 1.3, `unexpected rate ${rate}`);
});

test("danceTime falls back without a tempo and scales to 120-BPM seconds with one", () => {
  assert.equal(danceTime(50, null, 12.34), 12.34);
  assert.equal(danceTime(50, { bpm: 0, startedAt: 0 }, 12.34), 12.34);
  const tempo = { bpm: 128, startedAt: 10 };
  assert.equal(danceTime(10, tempo, 99), 0);
  // One beat at 128 BPM advances danceTime by 0.5s (one 120-BPM beat)
  assert.ok(close(danceTime(10 + 60 / 128, tempo, 99), 0.5));
  // 190 BPM folds to 95 BPM half-time
  const fast = { bpm: 190, startedAt: 4 };
  assert.ok(close(danceTime(4 + 60 / 95, fast, 99), 0.5));
});
