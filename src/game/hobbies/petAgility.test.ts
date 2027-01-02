// Pet routine selection, obstacle steering and scoring use the existing show ledger.
import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_TRAINING, recordPetShow } from "./petTraining.ts";
import {
  startPetRoutine,
  steerPetRoutine,
  performPetRoutineCue,
  gateFor,
  ROUTINE_IDS,
} from "./petAgility.ts";

test("every selectable routine has five cues and classic retains the original show", () => {
  for (const id of ROUTINE_IDS) {
    const run = startPetRoutine(EMPTY_TRAINING, id, 4, `run-${id}`);
    assert.equal(run.show.cues.length, 5);
    assert.equal(run.show.id, `run-${id}`);
    assert.equal(run.show.step, 0);
    assert.equal(run.show.score, 0);
    assert.equal(!!gateFor(run), id === "agility");
  }
});

test("agility takes a lane and the trained command for each safe gate", () => {
  const trained = {
    ...EMPTY_TRAINING,
    skills: { sit: 10, stay: 10, come: 10 },
  };
  let run = startPetRoutine(trained, "agility", 4, "course-1");
  for (let step = 0; step < 5; step++) {
    const gate = gateFor(run);
    assert.ok(gate);
    while (run.lane !== gate.lane)
      run = steerPetRoutine(run, gate.lane > run.lane ? 1 : -1);
    run = performPetRoutineCue(run, gate.trick);
    assert.equal(run.show.score, (step + 1) * 20);
  }
  assert.equal(gateFor(run), undefined);
  assert.equal(steerPetRoutine(run, 1), run);
  assert.equal(performPetRoutineCue(run, "sit"), run);
  const booked = recordPetShow(trained, run.show);
  assert.equal(booked.shows, 1);
  assert.equal(booked.bestShow, 100);
  assert.equal(recordPetShow(booked, run.show), booked);
});

test("a missed lane or cue is a gentle pass, and lanes cannot go beyond the course", () => {
  let run = startPetRoutine(EMPTY_TRAINING, "agility", 3, "course-2");
  const first = gateFor(run);
  assert.ok(first);
  const wrongLane = first.lane === 0 ? 2 : 0;
  while (run.lane !== wrongLane)
    run = steerPetRoutine(run, wrongLane > run.lane ? 1 : -1);
  assert.equal(steerPetRoutine(run, wrongLane === 0 ? -1 : 1), run);
  run = performPetRoutineCue(run, first.trick);
  assert.equal(run.show.score, 0);
  const second = gateFor(run);
  assert.ok(second);
  while (run.lane !== second.lane)
    run = steerPetRoutine(run, second.lane > run.lane ? 1 : -1);
  run = performPetRoutineCue(run, second.trick === "sit" ? "stay" : "sit");
  assert.equal(run.show.score, 0);
  const third = gateFor(run);
  assert.ok(third);
  while (run.lane !== third.lane)
    run = steerPetRoutine(run, third.lane > run.lane ? 1 : -1);
  run = performPetRoutineCue(run, third.trick);
  assert.equal(run.show.score, 12);
  const routine = startPetRoutine(EMPTY_TRAINING, "focus", 7, "routine");
  assert.equal(steerPetRoutine(routine, 1), routine);
  assert.equal(
    performPetRoutineCue(routine, routine.show.cues[0] ?? "sit").show.score,
    12,
  );
});
