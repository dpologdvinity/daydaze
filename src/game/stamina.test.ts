// Stamina and energy: sprinting drains stamina until exhaustion, standing or
// walking recovers it with hysteresis, jumping costs stamina and energy, and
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
  spendJump,
  stepStamina,
} from "./stamina.ts";

test("sprinting drains stamina until exhausted, then blocks sprinting until recovered", () => {
  let s = freshStamina();
  const needs = freshNeeds();
  let running = true;
  for (let i = 0; i < 600; i++) {
    const res = stepStamina(s, { sprinting: true, moving: true, needs }, 0.05);
    s = res.state;
    if (s.exhausted) {
      running = false;
      break;
    }
  }
  assert.equal(running, false, "cannot sprint forever");
  assert.equal(s.exhausted, true);
  assert.equal(s.level, 0);
  assert.equal(canSprint(s, needs), false);

  // Brief recovery below RECOVER_AT keeps exhausted flag set (no flicker).
  const brief = stepStamina(s, { sprinting: false, moving: false, needs }, 0.3);
  assert.ok(brief.state.level > 0 && brief.state.level < RECOVER_AT);
  assert.equal(brief.state.exhausted, true);
  assert.equal(canSprint(brief.state, needs), false);

  // Full pause recovers past RECOVER_AT and clears exhaustion.
  let rec = brief.state;
  for (let i = 0; i < 60; i++) {
    rec = stepStamina(
      rec,
      { sprinting: false, moving: false, needs },
      0.1,
    ).state;
  }
  assert.equal(rec.exhausted, false);
  assert.equal(canSprint(rec, needs), true);
  assert.ok(rec.level > 0.9);
});

test("standing recovers stamina faster than walking", () => {
  const needs = freshNeeds();
  const low = { level: 0.2, energy: 1, exhausted: false };
  const idle = stepStamina(
    low,
    { sprinting: false, moving: false, needs },
    1,
  ).state;
  const walk = stepStamina(
    low,
    { sprinting: false, moving: true, needs },
    1,
  ).state;
  assert.ok(idle.level > walk.level);
});

test("holding Shift while standing still does not drain stamina", () => {
  const needs = freshNeeds();
  const s = freshStamina();
  const res = stepStamina(s, { sprinting: true, moving: false, needs }, 2);
  assert.equal(res.sprinting, false);
  assert.equal(res.state.level, 1);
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
    { sprinting: false, moving: false, needs: hungry },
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
    const res = stepStamina(s, { sprinting: true, moving: true, needs }, dt);
    assert.deepEqual(res.state, s);
    assert.equal(res.sprinting, false);
  }
});
