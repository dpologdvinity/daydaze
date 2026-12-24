// Sneeze arguments: handwritten line banks and branching outcomes for both
// sides (calm, escalate -> walk away, escalate -> hit).
import assert from "node:assert/strict";
import test from "node:test";
import {
  NPC_CALM_REPLIES,
  NPC_DEFENSIVE_OPENERS,
  NPC_ESCALATE_REPLIES,
  NPC_HIT_REPLIES,
  NPC_UPSET_OPENERS,
  NPC_WALK_REPLIES,
  startSneezeArg,
  stepSneezeArg,
} from "./coldArgs.ts";

test("all sneeze argument line banks have 10+ handwritten entries", () => {
  for (const bank of [
    NPC_UPSET_OPENERS,
    NPC_DEFENSIVE_OPENERS,
    NPC_CALM_REPLIES,
    NPC_ESCALATE_REPLIES,
    NPC_WALK_REPLIES,
    NPC_HIT_REPLIES,
  ]) {
    assert.ok(bank.length >= 10, `expected >=10 lines, got ${bank.length}`);
  }
});

test("player-sneezed argument branches to calm, walk-away, or hit", () => {
  const open = startSneezeArg("player-sneezed", [1, 2], true, "flu", 0.1);
  assert.equal(open.stage, 1);
  assert.equal(open.done, null);
  assert.equal(open.choices.length, 3);

  const calm = stepSneezeArg(open, "calm", 0.1);
  assert.equal(calm.done, "calm");

  const walked = stepSneezeArg(open, "firm", 0.1);
  assert.equal(walked.done, "walk");

  const esc = stepSneezeArg(open, "firm", 0.9);
  assert.equal(esc.stage, 2);
  assert.equal(esc.done, null);

  const hit = stepSneezeArg(esc, "heated", 0.1);
  assert.equal(hit.done, "hit");
  // Already-finished args stay unchanged.
  assert.equal(stepSneezeArg(hit, "calm", 0.1), hit);
});

test("npc-sneezed argument can escalate straight to a hit or end calmly", () => {
  const open = startSneezeArg("npc-sneezed", [3, 4], false, "mild", 0.2);
  assert.equal(open.side, "npc-sneezed");
  const hitNow = stepSneezeArg(open, "heated", 0.1);
  assert.equal(hitNow.done, "hit");
  const esc = stepSneezeArg(open, "heated", 0.9);
  assert.equal(esc.stage, 2);
  const walk = stepSneezeArg(esc, "firm", 0.9);
  assert.equal(walk.done, "walk");
});
