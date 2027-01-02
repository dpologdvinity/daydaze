// Unit tests for the pure rhythm safe-cracking engine (safecrack.ts).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_TUMBLER_PERIOD_MS,
  MAX_CONSECUTIVE_MISSES,
  TUMBLER_COUNT,
  createSafeCrack,
  nearestBeatOffset,
  pressTumbler,
  safeReward,
  tumblerAngle,
  tumblerProgress,
} from "./safecrack.ts";

describe("safecrack", () => {
  it("creates a fresh cracking state with defaults", () => {
    const state = createSafeCrack(1000);
    assert.equal(state.startedAtMs, 1000);
    assert.equal(state.periodMs, DEFAULT_TUMBLER_PERIOD_MS);
    assert.equal(state.tumbler, 0);
    assert.equal(state.misses, 0);
    assert.equal(state.consecutiveMisses, 0);
    assert.equal(state.lastJudgment, null);
    assert.deepEqual(state.judgments, []);
    assert.equal(state.status, "cracking");
  });

  it("computes nearest beat offset before and after the click mark", () => {
    assert.equal(nearestBeatOffset(1200, 1200), 0);
    assert.equal(nearestBeatOffset(1170, 1200), -30);
    assert.equal(nearestBeatOffset(1240, 1200), 40);
    assert.equal(nearestBeatOffset(2400, 1200), 0);
    // Before the first beat wraps against beat 1, not beat 0.
    assert.equal(nearestBeatOffset(500, 1200), -700);
    assert.equal(nearestBeatOffset(-50, 1200), -1250);
    assert.equal(nearestBeatOffset(100, 0), 0);
  });

  it("computes tumbler progress and angle cleanly in [0, 1) and [0, 2pi)", () => {
    const state = createSafeCrack(1000, 1000);
    assert.equal(tumblerProgress(state, 1000), 0);
    assert.equal(tumblerProgress(state, 1250), 0.25);
    assert.equal(tumblerProgress(state, 2500), 0.5);
    assert.equal(tumblerProgress(state, 800), 0);
    assert.ok(Math.abs(tumblerAngle(500, 1000) - Math.PI) < 1e-9);
    assert.equal(tumblerAngle(0, 1000), 0);
    assert.equal(tumblerAngle(100, 0), 0);
  });

  it("cracks the safe after TUMBLER_COUNT clean hits using Bassline judgment windows", () => {
    let state = createSafeCrack(0, 1000);
    const hit1 = pressTumbler(state, 1000);
    assert.equal(hit1.judgment, "perfect");
    assert.equal(hit1.offsetMs, 0);
    assert.equal(hit1.state.tumbler, 1);
    assert.equal(hit1.state.status, "cracking");
    state = hit1.state;

    // 70 ms early -> "great" in Bassline engine (window 45 / 90 / 140 ms).
    const hit2 = pressTumbler(state, 1930);
    assert.equal(hit2.judgment, "great");
    assert.equal(hit2.state.tumbler, 2);
    assert.equal(hit2.state.status, "cracking");
    state = hit2.state;

    // 130 ms late -> "good".
    const hit3 = pressTumbler(state, 3130);
    assert.equal(hit3.judgment, "good");
    assert.equal(hit3.state.tumbler, TUMBLER_COUNT);
    assert.equal(hit3.state.status, "cracked");
    state = hit3.state;

    // Further presses after cracking are no-ops.
    const extra = pressTumbler(state, 4000);
    assert.equal(extra.state, state);
    assert.equal(extra.judgment, "miss");
    assert.equal(extra.offsetMs, 0);
  });

  it("resets consecutive misses on a clean hit and trips silent alarm after 2 straight misses", () => {
    let state = createSafeCrack(0, 1000);
    const miss1 = pressTumbler(state, 500);
    assert.equal(miss1.judgment, "miss");
    assert.equal(miss1.state.misses, 1);
    assert.equal(miss1.state.consecutiveMisses, 1);
    assert.equal(miss1.state.status, "cracking");
    state = miss1.state;

    // A clean hit resets the consecutive miss streak.
    const hit = pressTumbler(state, 1010);
    assert.equal(hit.judgment, "perfect");
    assert.equal(hit.state.consecutiveMisses, 0);
    assert.equal(hit.state.misses, 1);
    state = hit.state;

    // Now two consecutive misses trip the alarm.
    state = pressTumbler(state, 1500).state;
    assert.equal(state.status, "cracking");
    const tripped = pressTumbler(state, 2500);
    assert.equal(tripped.state.consecutiveMisses, MAX_CONSECUTIVE_MISSES);
    assert.equal(tripped.state.status, "alarm");

    // Further presses after alarm are no-ops.
    const after = pressTumbler(tripped.state, 3000);
    assert.equal(after.state, tripped.state);
  });

  it("widens timing windows when assist is supplied", () => {
    const state = createSafeCrack(0, 1000);
    // 160 ms off is a miss without assist, but "good" at assist=1 (175 ms).
    assert.equal(pressTumbler(state, 1160, 0).judgment, "miss");
    assert.equal(pressTumbler(state, 1160, 1).judgment, "good");
  });

  it("awards a perfect-run bonus only when all tumblers are perfect", () => {
    assert.equal(safeReward(300, ["perfect", "perfect", "perfect"]), 350);
    assert.equal(safeReward(300, ["perfect", "great", "perfect"]), 300);
    assert.equal(safeReward(300, ["perfect", "perfect"]), 300);
    assert.equal(safeReward(300, []), 300);
  });
});
