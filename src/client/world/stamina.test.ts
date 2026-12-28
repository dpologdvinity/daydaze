// Player stamina store: throttles listener updates to visible steps, exposes
// running/sprinting modes, deducts jumps, restores energy, and resets cleanly.
import assert from "node:assert/strict";
import { test } from "node:test";
import { freshNeeds } from "../../game/food/needs.ts";
import { JUMP_MIN_STAMINA } from "../../game/dance/stamina.ts";
import {
  getStaminaSnapshot,
  onStaminaChange,
  resetStamina,
  restorePlayerEnergy,
  spendJumpStamina,
  tickStamina,
} from "./stamina.ts";

test("tickStamina tracks run and sprint modes and notifies listeners on visible changes", () => {
  resetStamina();
  let calls = 0;
  const off = onStaminaChange(() => {
    calls += 1;
  });
  try {
    const needs = freshNeeds();
    assert.equal(tickStamina({ mode: "run", moving: true, needs }, 1), "run");
    assert.equal(getStaminaSnapshot().mode, "run");
    assert.ok(getStaminaSnapshot().level < 1);
    assert.ok(calls >= 1);

    const beforeSprint = calls;
    assert.equal(
      tickStamina({ mode: "sprint", moving: true, needs }, 1),
      "sprint",
    );
    assert.equal(getStaminaSnapshot().mode, "sprint");
    assert.ok(calls > beforeSprint);

    // Tiny step that does not change rounded percent or mode does not re-notify.
    const beforeTiny = calls;
    tickStamina({ mode: "sprint", moving: true, needs }, 0.001);
    assert.equal(calls, beforeTiny);
  } finally {
    off();
    resetStamina();
  }
});

test("spendJumpStamina deducts stamina/energy and blocks when exhausted", () => {
  resetStamina();
  const needs = freshNeeds();
  let jumps = 0;
  while (spendJumpStamina(needs) && jumps < 10) {
    jumps += 1;
  }
  assert.ok(jumps >= 3 && jumps <= 6);
  assert.equal(spendJumpStamina(needs), false);
  assert.ok(
    getStaminaSnapshot().exhausted ||
      getStaminaSnapshot().level < JUMP_MIN_STAMINA,
  );
  resetStamina();
  assert.equal(getStaminaSnapshot().level, 1);
  assert.equal(getStaminaSnapshot().exhausted, false);
});

test("restorePlayerEnergy raises depleted energy without exceeding 1", () => {
  resetStamina();
  const needs = freshNeeds();
  tickStamina({ mode: "sprint", moving: true, needs }, 10);
  const before = getStaminaSnapshot().energy;
  assert.ok(before < 1);
  restorePlayerEnergy(0.25, needs);
  assert.ok(getStaminaSnapshot().energy > before);
  restorePlayerEnergy(5, needs);
  assert.equal(getStaminaSnapshot().energy, 1);
  resetStamina();
});
