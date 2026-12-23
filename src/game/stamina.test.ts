// Stamina and energy: running lasts 30+ seconds and sprinting 15+ seconds on
// fresh stamina, exhaustion blocks both until recovered past RECOVER_AT,
// standing recovers faster than walking, jumping costs stamina and energy, and
// hunger, thirst and low energy reduce the cap and recovery rate.
import assert from "node:assert/strict";
import { test } from "node:test";
import { freshNeeds } from "./food/needs.ts";
import {
  canJump,
  canSprint,
  drainMultiplier,
  freshStamina,
  maxStamina,
  RECOVER_AT,
  recoveryMultiplier,
  restoreEnergy,
  RUN_SPEED,
  spendJump,
  SPRINT_SPEED,
  stepStamina,
} from "./stamina.ts";

test("running lasts at least 30 seconds straight, then exhausts and blocks until recovered", () => {
  let s = freshStamina();
  const needs = freshNeeds();
  const dt = 0.05;
  let elapsed = 0;
  let active = true;
  for (let i = 0; i < 1200; i++) {
    const res = stepStamina(s, { mode: "run", moving: true, needs }, dt);
    s = res.state;
    if (res.mode === "run") elapsed += dt;
    if (s.exhausted) {
      active = false;
      break;
    }
  }
  assert.equal(active, false, "cannot run forever");
  assert.ok(elapsed >= 30, `expected >= 30s run, got ${elapsed.toFixed(2)}s`);
  assert.equal(s.exhausted, true);
  assert.equal(s.level, 0);
  assert.equal(canSprint(s, needs), false);

  // Brief recovery below RECOVER_AT keeps exhausted flag set (no flicker).
  const brief = stepStamina(s, { mode: "walk", moving: false, needs }, 0.3);
  assert.ok(brief.state.level > 0 && brief.state.level < RECOVER_AT);
  assert.equal(brief.state.exhausted, true);
  assert.equal(canSprint(brief.state, needs), false);

  // Full pause recovers past RECOVER_AT and clears exhaustion.
  let rec = brief.state;
  for (let i = 0; i < 60; i++) {
    rec = stepStamina(rec, { mode: "walk", moving: false, needs }, 0.1).state;
  }
  assert.equal(rec.exhausted, false);
  assert.equal(canSprint(rec, needs), true);
  assert.ok(rec.level > 0.8);
});

test("sprinting is faster than running and lasts at least 15 seconds straight", () => {
  assert.ok(SPRINT_SPEED > RUN_SPEED);
  let s = freshStamina();
  const needs = freshNeeds();
  const dt = 0.05;
  let elapsed = 0;
  for (let i = 0; i < 800; i++) {
    const res = stepStamina(s, { mode: "sprint", moving: true, needs }, dt);
    s = res.state;
    if (res.mode === "sprint") elapsed += dt;
    if (s.exhausted) break;
  }
  assert.equal(s.exhausted, true, "cannot sprint forever");
  assert.ok(
    elapsed >= 15 && elapsed < 25,
    `expected ~15-25s sprint, got ${elapsed.toFixed(2)}s`,
  );
});

test("standing recovers stamina faster than walking", () => {
  const needs = freshNeeds();
  const low = { level: 0.2, energy: 1, exhausted: false };
  const idle = stepStamina(
    low,
    { mode: "walk", moving: false, needs },
    1,
  ).state;
  const walk = stepStamina(low, { mode: "walk", moving: true, needs }, 1).state;
  assert.ok(idle.level > walk.level);
});

test("holding Shift while standing still does not drain stamina", () => {
  const needs = freshNeeds();
  const s = freshStamina();
  const runIdle = stepStamina(s, { mode: "run", moving: false, needs }, 2);
  const sprintIdle = stepStamina(
    s,
    { mode: "sprint", moving: false, needs },
    2,
  );
  assert.equal(runIdle.mode, "walk");
  assert.equal(runIdle.state.level, 1);
  assert.equal(sprintIdle.mode, "walk");
  assert.equal(sprintIdle.state.level, 1);
});

test("hunger, thirst and low energy lower stamina cap, slow recovery and raise drain", () => {
  const fed = freshNeeds();
  const hungry = { hunger: 1, thirst: 0 };
  const thirsty = { hunger: 0, thirst: 1 };
  assert.equal(maxStamina(1, fed), 1);
  assert.ok(maxStamina(1, hungry) < 1);
  assert.ok(maxStamina(1, thirsty) < 1);
  assert.ok(maxStamina(0, fed) < maxStamina(0.5, fed));
  assert.ok(maxStamina(0, { hunger: 1, thirst: 1 }) >= 0.25);

  assert.ok(drainMultiplier(0, fed) > drainMultiplier(1, fed));
  assert.ok(drainMultiplier(1, hungry) > drainMultiplier(1, fed));
  assert.ok(recoveryMultiplier(0, fed) < recoveryMultiplier(1, fed));
  assert.ok(recoveryMultiplier(1, thirsty) < recoveryMultiplier(1, fed));

  // Recovery caps at the lowered maxStamina when hungry/thirsty.
  const low = { level: 0.1, energy: 0.4, exhausted: false };
  const after = stepStamina(
    low,
    { mode: "walk", moving: false, needs: hungry },
    20,
  ).state;
  const cap = maxStamina(after.energy, hungry);
  assert.ok(after.level <= cap + 1e-9);
  assert.ok(after.level < maxStamina(after.energy, fed));
});

test("jumping spends stamina and energy and is blocked when exhausted", () => {
  const needs = freshNeeds();
  let s = freshStamina();
  let jumps = 0;
  while (canJump(s, needs) && jumps < 20) {
    const next = spendJump(s, needs);
    assert.ok(next !== null);
    assert.ok(next.level < s.level);
    assert.ok(next.energy < s.energy);
    s = next;
    jumps += 1;
  }
  assert.ok(
    jumps >= 3 && jumps <= 6,
    `unexpected jumps before empty: ${jumps}`,
  );
  assert.equal(spendJump(s, needs), null);
});

test("restoreEnergy raises energy without exceeding 1 and ignores bad input", () => {
  const needs = freshNeeds();
  const tired = { level: 0.4, energy: 0.3, exhausted: false };
  const restored = restoreEnergy(tired, 0.25, needs);
  assert.equal(restored.energy, 0.55);
  assert.equal(restoreEnergy(tired, 5, needs).energy, 1);
  assert.deepEqual(restoreEnergy(tired, -1, needs), tired);
  assert.deepEqual(restoreEnergy(tired, NaN, needs), tired);
});

test("invalid elapsed time leaves stamina state unchanged", () => {
  const s = { level: 0.5, energy: 0.8, exhausted: false };
  const needs = freshNeeds();
  for (const dt of [-1, 0, NaN, Infinity]) {
    const res = stepStamina(s, { mode: "sprint", moving: true, needs }, dt);
    assert.deepEqual(res.state, s);
    assert.equal(res.mode, "walk");
  }
});
