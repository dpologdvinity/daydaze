// Pet care and show records survive reloads and reward practice over time.
import assert from "node:assert/strict";
import test from "node:test";
import {
  historyFull,
  confirmEveryReceipt,
} from "../progression/hobbyHistory.ts";
import { adopt, feed, validatePet } from "../venues/outdoors/pet.ts";
import {
  beginPetShow,
  cleanPetTraining,
  EMPTY_TRAINING,
  mergePetTraining,
  mergePetRecords,
  mergeUploadedPet,
  petRibbon,
  practiceTrick,
  answerShowCue,
  recordPetShow,
  TRICKS,
} from "./petTraining.ts";

test("old pets start with empty training and valid care increases bond", () => {
  const pet = validatePet({
    kind: "cat",
    name: "Mochi",
    adoptedAt: 1,
    fedAt: 1,
  });
  assert.ok(pet);
  assert.deepEqual(pet.training, EMPTY_TRAINING);
  assert.equal(feed(pet, 30).training.bond, 0);
  assert.equal(feed(pet, 60_001).training.bond, 1);
});

test("training is bounded and repeated rapid practice does not add skill", () => {
  const pet = adopt("cat", "Mochi", 1);
  assert.ok(pet);
  const trained = practiceTrick(pet.training, "sit", 10_000);
  assert.equal(trained.skills.sit, 1);
  assert.equal(trained.bond, 1);
  assert.equal(practiceTrick(trained, "sit", 10_001), trained);
  let next = trained;
  for (let i = 1; i < 100; i++)
    next = practiceTrick(next, "sit", 10_000 + i * 3_000);
  assert.equal(next.skills.sit, 10);
  assert.equal(next.bond, 100);
});

test("show judging is deterministic and rewards skill and correct cues", () => {
  const beginner = beginPetShow(EMPTY_TRAINING, 42);
  assert.equal(beginner.cues.length, 5);
  let result = beginner;
  for (const cue of beginner.cues) result = answerShowCue(result, cue);
  assert.equal(result.score, 60);
  assert.equal(petRibbon(result.score), "Bronze");
  assert.equal(answerShowCue(result, "sit"), result);
  const wrong = TRICKS.find((trick) => trick !== beginner.cues[0]);
  assert.ok(wrong);
  assert.equal(answerShowCue(beginner, wrong).score, 0);
  const expert = beginPetShow(
    { ...EMPTY_TRAINING, skills: { sit: 10, stay: 10, come: 10 } },
    42,
  );
  let best = expert;
  for (const cue of expert.cues) best = answerShowCue(best, cue);
  assert.equal(best.score, 100);
  assert.equal(petRibbon(best.score), "Gold");
  assert.equal(recordPetShow(EMPTY_TRAINING, beginner), EMPTY_TRAINING);
  assert.equal(recordPetShow(EMPTY_TRAINING, best).bestShow, 100);
});

test("training validation bounds counts and merging preserves personal records", () => {
  const invalid = cleanPetTraining({
    bond: -1,
    skills: { sit: 999, stay: 4, come: "5" },
    lastPractice: Infinity,
    bestShow: 101,
    shows: 3,
  });
  assert.deepEqual(invalid, {
    ...EMPTY_TRAINING,
    skills: { sit: 0, stay: 4, come: 0 },
    shows: 3,
  });
  const one = {
    ...EMPTY_TRAINING,
    bond: 6,
    skills: { sit: 2, stay: 0, come: 0 },
  };
  const two = {
    ...EMPTY_TRAINING,
    bond: 3,
    skills: { sit: 1, stay: 5, come: 0 },
    bestShow: 80,
  };
  assert.deepEqual(mergePetTraining(one, two), {
    ...one,
    skills: { sit: 2, stay: 5, come: 0 },
    bestShow: 80,
  });
});

test("a first adoption and its training survive a journal retry", () => {
  const pet = adopt("cat", "Mochi", 1);
  assert.ok(pet);
  const trained = {
    ...pet,
    training: practiceTrick(pet.training, "sit", 10_000),
  };
  assert.deepEqual(mergePetRecords(null, trained), trained);
});

test("distinct practice sessions for the same trick count once each", () => {
  const a = practiceTrick(EMPTY_TRAINING, "sit", 10_000);
  const b = practiceTrick(EMPTY_TRAINING, "sit", 20_000);
  const merged = mergePetTraining(a, b);
  assert.equal(merged.skills.sit, 2);
  assert.equal(mergePetTraining(merged, b), merged);
});

test("evicted show receipts cannot be counted repeatedly by a stale snapshot", () => {
  let training = EMPTY_TRAINING;
  let stale = training;
  for (let i = 1; i <= 129; i++) {
    let show = beginPetShow(training, i);
    for (const cue of show.cues) show = answerShowCue(show, cue);
    training = recordPetShow(training, show);
    if (i === 128) stale = training;
  }
  assert.equal(training.shows, 129);
  assert.equal(mergePetTraining(training, stale), training);
});

test("an account's full unconfirmed show history waits for sync before another show", () => {
  let training = EMPTY_TRAINING;
  for (let i = 1; i <= 128; i++) {
    let show = { ...beginPetShow(training, i), accountPending: true as const };
    for (const cue of show.cues)
      show = { ...answerShowCue(show, cue), accountPending: true };
    training = recordPetShow(training, show);
  }
  assert.equal(historyFull(training.showHistory, true), true);
  assert.equal(historyFull(training.showHistory, false), false);
  const acknowledged = {
    ...training,
    showHistory: confirmEveryReceipt(training.showHistory) ?? [],
  };
  const merged = mergePetTraining(training, acknowledged);
  assert.equal(historyFull(merged.showHistory, true), false);
});

test("saved training rejects malformed or duplicate practice and show receipts", () => {
  const training = cleanPetTraining({
    ...EMPTY_TRAINING,
    practiceIds: { sit: [1, 1, -1, "2", 2], stay: [3] },
    shows: 2,
    showHistory: [
      { id: "show-1", score: 80, sequence: 1, accountPending: true },
      { id: "show-1", score: 90, sequence: 2 },
      { id: "show-2", score: 101, sequence: 2 },
      { id: "show-3", score: 80, sequence: 3 },
      { id: "show-4", score: 90, sequence: 2, confirmed: true },
    ],
    lastShow: { id: "show-4" },
  });
  assert.deepEqual(training.practiceIds, { sit: [1, 2], stay: [3] });
  assert.deepEqual(training.showHistory, [
    { id: "show-1", score: 80, sequence: 1, accountPending: true },
    { id: "show-4", score: 90, sequence: 2, confirmed: true },
  ]);
  assert.deepEqual(training.lastShow, { id: "show-4", score: 90 });
});

test("the cloud preserves its adopted pet and combines training with valid local edits", () => {
  const pet = adopt("cat", "Mochi", 1);
  const other = adopt("labrador", "Buddy", 2);
  assert.ok(pet && other);
  const stored = {
    ...pet,
    training: practiceTrick(pet.training, "sit", 10_000),
  };
  const incoming = {
    ...pet,
    name: "Bean",
    training: practiceTrick(pet.training, "stay", 20_000),
  };
  const known = () => false;
  assert.equal(mergeUploadedPet(null, stored, known), stored);
  assert.equal(mergeUploadedPet(stored, null, known), stored);
  assert.equal(mergeUploadedPet(stored, other, known), stored);
  const merged = mergeUploadedPet(stored, incoming, known);
  assert.ok(merged);
  assert.equal(merged.name, "Bean");
  assert.equal(merged.training.skills.sit, 1);
  assert.equal(merged.training.skills.stay, 1);
  assert.equal(mergePetRecords(stored, other), stored);
  assert.equal(mergePetRecords(stored, null), stored);
});

test("ribbons cover every score band and malformed training falls back to empty", () => {
  assert.equal(petRibbon(95), "Gold");
  assert.equal(petRibbon(80), "Silver");
  assert.equal(petRibbon(60), "Bronze");
  assert.equal(petRibbon(59), "Participation");
  assert.equal(cleanPetTraining("nope"), EMPTY_TRAINING);
  assert.equal(
    cleanPetTraining({ practiceIds: { sit: "x" } }).practiceIds,
    undefined,
  );
  assert.deepEqual(
    cleanPetTraining({ practiceIds: { sit: [1, -1, "x", 1] } }).practiceIds,
    { sit: [1] },
  );
  assert.equal(cleanPetTraining({ practiceIds: 3 }).practiceIds, undefined);
});
