// Timed, unarmed combat shared between NPC sparring and consensual challenges.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beginFight, chooseMove, stepFight } from "./combat.ts";

test("a jab lands at impact, while a timed guard or dodge prevents stagger", () => {
  const start = beginFight(0, "street");
  const jab = chooseMove(start, 0, "jab", 0);
  assert.equal(stepFight(jab, 249).fighters[1].stagger, 0);
  assert.equal(stepFight(jab, 250).fighters[1].stagger, 38);
  for (const move of ["guard", "dodge"] as const) {
    const defend = chooseMove(jab, 1, move, 150);
    assert.equal(stepFight(defend, 250).fighters[1].stagger, 0);
  }
  const early = chooseMove(beginFight(0, "street"), 1, "guard", 0);
  const late = chooseMove(early, 0, "jab", 401);
  assert.equal(stepFight(late, 651).fighters[1].stagger, 38);
});

test("recovery and stamina prevent spamming; idle stamina replenishes", () => {
  const start = beginFight(0, "sparring");
  const jab = chooseMove(start, 0, "jab", 0);
  assert.equal(jab.fighters[0].stamina, 80);
  assert.deepEqual(chooseMove(jab, 0, "jab", 100), stepFight(jab, 100));
  const rested = stepFight(jab, 2500);
  assert.equal(rested.fighters[0].stamina, 100);
});

test("two knockdowns end a fight; only street knockdowns incur injury", () => {
  for (const kind of ["street", "sparring"] as const) {
    let fight = beginFight(0, kind);
    let time = 0;
    for (let i = 0; i < 6; i++) {
      fight = chooseMove(fight, 0, "jab", time);
      fight = stepFight(fight, time + 250);
      if (i === 2) {
        assert.equal(fight.fighters[1].knockdowns, 1);
        assert.equal(fight.fighters[1].injuries, kind === "street" ? 1 : 0);
        assert.equal(fight.winner, null);
        assert.deepEqual(
          chooseMove(fight, 1, "jab", time + 400),
          stepFight(fight, time + 400),
        );
        time += 4000;
      } else time += 950;
    }
    assert.equal(fight.fighters[1].knockdowns, 2);
    assert.equal(fight.winner, 0);
    assert.equal(fight.fighters[1].injuries, kind === "street" ? 2 : 0);
  }
});

test("a miss is harmless and a shove staggers less than a jab", () => {
  const jab = chooseMove(beginFight(0, "street"), 0, "jab", 0);
  assert.equal(stepFight(jab, 250, false).fighters[1].stagger, 0);
  const shove = chooseMove(beginFight(0, "street"), 0, "shove", 0);
  assert.equal(stepFight(shove, 180).fighters[1].stagger, 24);
});

test("online sparring gives the defender time to react to a network cue", () => {
  const jab = chooseMove(beginFight(0, "sparring", true), 0, "jab", 0);
  assert.equal(stepFight(jab, 599).fighters[1].hit, 0);
  const guard = chooseMove(jab, 1, "guard", 350);
  assert.equal(stepFight(guard, 600).fighters[1].blocks, 1);
});

test("both peers resolve the same committed attack even if their current positions disagree", () => {
  for (const inRange of [true, false]) {
    const jab = chooseMove(
      beginFight(0, "sparring", true),
      0,
      "jab",
      0,
      inRange,
    );
    const near = stepFight(jab, 600, true);
    const far = stepFight(jab, 600, false);
    assert.deepEqual(near, far);
    assert.equal(near.fighters[1].hit, inRange ? 1 : 0);
  }
});

test("a simultaneous knockdown cancels the other fighter's queued impact", () => {
  let fight = beginFight(0, "sparring");
  fight = stepFight(chooseMove(fight, 0, "jab", 0), 250);
  fight = stepFight(chooseMove(fight, 0, "jab", 950), 1200);
  fight = chooseMove(fight, 0, "jab", 1900);
  fight = chooseMove(fight, 1, "jab", 1900);
  const outcome = stepFight(fight, 2150);
  assert.equal(outcome.fighters[1].knockdowns, 1);
  assert.equal(outcome.fighters[1].action, null);
  assert.equal(outcome.fighters[0].hit, 0);
  // The other side can land a jab after getting back up.
  const ready = outcome.fighters[1].downUntil + 100;
  const counter = stepFight(chooseMove(outcome, 1, "jab", ready), ready + 250);
  assert.equal(counter.fighters[0].hit, 1);
});

test("nonfinite or stale input cannot rewind a fight", () => {
  const fight = beginFight(1000, "sparring");
  for (const time of [Number.NaN, Infinity, 999]) {
    assert.equal(chooseMove(fight, 0, "jab", time), fight);
    assert.equal(stepFight(fight, time), fight);
  }
});
