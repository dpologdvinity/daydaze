// Player-input rules for the three existing spontaneous city events. The
// same deterministic timing and physical eligibility will be used by the room server.
import assert from "node:assert/strict";
import { test } from "node:test";
import { flashMobStart, flashMobSpot } from "./flashMob.ts";
import { blackoutStart, blackoutSlotFrom, SUBSTATION } from "./blackout.ts";
import { celebrityStart, celebrityWhere } from "./celebrity.ts";
import { cityEventAt } from "./cityEvents.ts";
import {
  admitChallenge,
  advanceChallenge,
  challengeInput,
  challengePrompt,
  challengeDirection,
  abortChallenge,
  type ChallengeRun,
} from "./challenges.ts";

const slot = 1000;
const flash = flashMobStart(slot);
const flashAt = flashMobSpot(slot);
const blackoutSlot = blackoutSlotFrom(slot);
const blackout = blackoutStart(blackoutSlot);
const star = celebrityStart(slot);
const event = (kind: "flashmob" | "blackout" | "celebrity", t: number) => {
  const value = cityEventAt(kind, t);
  assert.ok(value);
  return value;
};

test("entry requires the same active occurrence and the appropriate physical radius", () => {
  const offer = event("flashmob", flash);
  assert.equal(admitChallenge(offer, flashAt, flash - 1, false), null);
  assert.equal(admitChallenge(offer, [900, 900], flash, false), null);
  assert.equal(admitChallenge(offer, flashAt, flash + 85, false), null);
  assert.equal(
    admitChallenge({ ...offer, slot: slot + 1 }, flashAt, flash, false),
    null,
  );
  assert.equal(
    admitChallenge({ ...offer, kind: "heist" }, flashAt, flash, false),
    null,
  );
  assert.equal(admitChallenge(offer, [NaN, 0], flash, false), null);
  assert.equal(admitChallenge(offer, flashAt, Infinity, false), null);
  const run = admitChallenge(offer, flashAt, flash, true);
  assert.ok(run);
  assert.equal(run.preview, true);
  assert.equal(run.slot, slot);
  assert.equal(run.kind, "flashmob");
});

test("flash mob cues synchronize to occurrence time, score timing and reject repeated or wrong steps", () => {
  const offer = event("flashmob", flash);
  const admitted = admitChallenge(offer, flashAt, flash + 0.5, false);
  assert.ok(admitted);
  let run: ChallengeRun = admitted;
  const first = challengePrompt(run, flash + 0.5);
  assert.ok(first);
  assert.equal(first.ready, false);
  assert.equal(challengeInput(run, first.action, flashAt, flash + 0.5), run);
  for (let i = 0; i < 4; i++) {
    const now = flash + 4 + i * 4 + 0.2;
    const prompt = challengePrompt(run, now);
    assert.ok(prompt);
    assert.equal(prompt.ready, true);
    run = challengeInput(run, prompt.action, flashAt, now);
    assert.equal(run.score, (i + 1) * 2);
    assert.equal(challengeInput(run, prompt.action, flashAt, now), run);
  }
  assert.equal(run.state, "completed");
  assert.equal(run.state === "completed" && run.qualified, true);
  assert.equal(advanceChallenge(run, flashAt, flash + 200), run);
  assert.equal(abortChallenge(run, "left"), run);
  const other = admitChallenge(offer, flashAt, flash + 0.5, false);
  assert.ok(other);
  const afterMiss = advanceChallenge(other, flashAt, flash + 7.2);
  assert.equal(afterMiss.step, 1);
  const later = challengePrompt(afterMiss, flash + 9.7);
  assert.ok(later);
  const good = challengeInput(afterMiss, later.action, flashAt, flash + 9.7);
  assert.equal(good.score, 1);
  const wrong = challengeInput(
    good,
    later.action === "groove" ? "shimmy" : "groove",
    flashAt,
    flash + 12.2,
  );
  assert.ok(wrong.score <= 3);
  const missed = advanceChallenge(other, flashAt, flash + 19.1);
  assert.equal(missed.state, "completed");
  assert.equal(missed.state === "completed" && missed.qualified, false);
});

test("blackout restoration requires sequenced ready relays, counts faults and expires safely", () => {
  const offer = event("blackout", blackout);
  const admitted = admitChallenge(offer, SUBSTATION, blackout, false);
  assert.ok(admitted);
  let run: ChallengeRun = admitted;
  const wait = challengePrompt(run, blackout);
  assert.ok(wait);
  assert.equal(wait.ready, false);
  assert.equal(challengeInput(run, wait.action, SUBSTATION, blackout), run);
  const wrong = wait.action === "relay-a" ? "relay-b" : "relay-a";
  run = challengeInput(run, wrong, SUBSTATION, blackout + 2);
  assert.equal(run.faults, 1);
  assert.equal(run.step, 0);
  for (let i = 0; i < 3; i++) {
    const t = blackout + 4 + i * 2;
    const cue = challengePrompt(run, t);
    assert.ok(cue);
    assert.equal(cue.ready, true);
    run = challengeInput(run, cue.action, SUBSTATION, t);
  }
  assert.equal(run.state, "completed");
  assert.equal(run.score, 3);
  assert.equal(run.state === "completed" && run.qualified, true);
  assert.equal(
    advanceChallenge(admitted, [100, 100], blackout + 1).state,
    "aborted",
  );
  assert.equal(
    advanceChallenge(admitted, SUBSTATION, blackout + 25).state,
    "aborted",
  );
  assert.equal(
    challengeInput(admitted, "photo", SUBSTATION, blackout + 2),
    admitted,
  );
  assert.equal(admitChallenge(offer, SUBSTATION, blackout + 299, false), null);
});

test("celebrity discovery follows the live route and only a nearby captured photo finishes", () => {
  const offer = event("celebrity", star);
  const at = celebrityWhere(slot, 0);
  const admitted = admitChallenge(offer, at, star, false);
  assert.ok(admitted);
  assert.equal(challengeInput(admitted, "photo", at, star + 1), admitted);
  assert.equal(
    challengeInput(admitted, "discover", [at[0] + 20, at[1]], star + 1),
    admitted,
  );
  const found = challengeInput(
    admitted,
    "discover",
    celebrityWhere(slot, 2),
    star + 2,
  );
  assert.equal(found.step, 1);
  assert.equal(challengePrompt(found, star + 2)?.action, "photo");
  assert.equal(
    challengeInput(found, "photo", [at[0] + 20, at[1]], star + 3),
    found,
  );
  const result = challengeInput(
    found,
    "photo",
    celebrityWhere(slot, 4),
    star + 4,
  );
  assert.equal(result.state, "completed");
  assert.equal(result.state === "completed" && result.qualified, true);
  assert.equal(challengeInput(found, "photo", at, star + 150).state, "aborted");
  assert.equal(challengePrompt(result, star + 5), null);
  assert.equal(abortChallenge(admitted, "cancelled").state, "aborted");
});

test("directions use city axes and remain concise when already nearby", () => {
  assert.equal(challengeDirection([0, 0], [0, -1]), "north");
  assert.equal(challengeDirection([0, 0], [1, 0]), "east");
  assert.equal(challengeDirection([0, 0], [-1, 1]), "southwest");
  assert.equal(challengeDirection([2, 2], [2, 2]), "here");
});

test("wrong or expired cues, invalid time and session interruption never create a qualified result", () => {
  const mob = admitChallenge(event("flashmob", flash), flashAt, flash, false);
  assert.ok(mob);
  assert.equal(advanceChallenge(mob, flashAt, NaN).state, "aborted");
  assert.equal(advanceChallenge(mob, flashAt, flash - 1).state, "aborted");
  assert.equal(advanceChallenge(mob, [900, 900], flash + 1).state, "aborted");
  assert.equal(challengeInput(mob, "relay-a", flashAt, flash + 1), mob);
  assert.equal(challengePrompt(mob, flash + 3.1)?.ready, false);
  const cue = challengePrompt(mob, flash + 0.2);
  assert.ok(cue);
  const wrong = challengeInput(
    mob,
    cue.action === "groove" ? "shimmy" : "groove",
    flashAt,
    flash + 0.2,
  );
  assert.equal(wrong.score, 0);
  assert.equal(wrong.faults, 1);
  assert.equal(
    advanceChallenge(wrong, flashAt, wrong.deadline).state,
    "aborted",
  );

  const admitted = admitChallenge(
    event("blackout", blackout),
    SUBSTATION,
    blackout,
    false,
  );
  assert.ok(admitted);
  let relay: ChallengeRun = admitted;
  for (let i = 0; i < 3; i++) {
    const prompt = challengePrompt(relay, blackout + 2 + i * 2);
    assert.ok(prompt);
    relay = challengeInput(
      relay,
      prompt.action === "relay-a" ? "relay-b" : "relay-a",
      SUBSTATION,
      blackout + 2 + i * 2,
    );
  }
  for (let i = 0; i < 3; i++) {
    const t = blackout + 8 + i * 2;
    const prompt = challengePrompt(relay, t);
    assert.ok(prompt);
    relay = challengeInput(relay, prompt.action, SUBSTATION, t);
  }
  assert.equal(relay.state === "completed" && relay.qualified, false);
  assert.equal(abortChallenge(relay, "cancelled"), relay);
  assert.equal(challengeDirection([NaN, 0], [0, 0]), "here");
});
