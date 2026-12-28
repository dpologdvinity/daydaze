// Tests for src/game/dance/idleWander.ts: where a standing NPC drifts while she waits.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  WANDER_SLOT_SECONDS,
  newWanderGoal,
  wanderGoal,
} from "./idleWander.ts";

test("a goal stays inside her radius and faces within a small turn", () => {
  const g = newWanderGoal();
  for (let seed = 0; seed < 40; seed++) {
    for (let t = 0; t < 200; t += 3) {
      wanderGoal(seed, t, 0.5, g);
      assert.ok(Math.hypot(g.x, g.z) <= 0.5 + 1e-9);
      assert.ok(Math.abs(g.yaw) <= 0.6 + 1e-9);
    }
  }
});

test("the same seed and time always give the same goal", () => {
  const a = wanderGoal(7, 42, 0.6, newWanderGoal());
  const b = wanderGoal(7, 42, 0.6, newWanderGoal());
  assert.deepEqual(a, b);
});

test("she holds one goal for a whole slot, and over time both steps out and comes home", () => {
  const g = newWanderGoal();
  let home = 0;
  let out = 0;
  let changes = 0;
  let last = "";
  for (let t = 0; t < 2000; t += 0.5) {
    wanderGoal(3, t, 0.6, g);
    const key = `${g.x},${g.z},${g.yaw}`;
    if (key !== last) changes++;
    last = key;
    if (g.x === 0 && g.z === 0) home++;
    else {
      out++;
      // a step out is a real step, not a shuffle
      assert.ok(Math.hypot(g.x, g.z) >= 0.6 * 0.4 - 1e-9);
    }
  }
  assert.ok(home > 0 && out > 0);
  // goals change at most once per (seed-stretched) slot
  assert.ok(changes <= 2000 / (WANDER_SLOT_SECONDS * 0.8) + 1);
});

test("different NPCs don't move in unison", () => {
  const a = newWanderGoal();
  const b = newWanderGoal();
  let same = 0;
  for (let t = 0; t < 300; t += 1) {
    wanderGoal(1, t, 0.6, a);
    wanderGoal(2, t, 0.6, b);
    if (a.x === b.x && a.z === b.z) same++;
  }
  assert.ok(same < 300);
});

test("a zero radius keeps her home", () => {
  const g = wanderGoal(5, 99, 0, newWanderGoal());
  assert.equal(Math.hypot(g.x, g.z), 0);
});
