// Heritage clues only advance at the next venue and persist through a save reload.
import test from "node:test";
import assert from "node:assert/strict";
import {
  startTrail,
  advanceTrail,
  cleanTrailJournal,
  MUSEUM_TRAILS,
} from "./museumTrails.ts";
import { createDefaultSave, loadSave, serializeSave } from "./save.ts";

test("trails follow ordered venues and permanently complete once", () => {
  assert.equal(startTrail(undefined, "craft", "garden"), null);
  let journal = startTrail(undefined, "craft", "museum");
  assert.ok(journal);
  assert.equal(advanceTrail(journal, "gallery"), journal);
  for (const stop of MUSEUM_TRAILS.craft.stops) {
    journal = advanceTrail(journal, stop.venue);
    const save = loadSave(
      serializeSave({ ...createDefaultSave("Mango"), museumTrails: journal }),
      "Mango",
    );
    assert.deepEqual(save.museumTrails, journal);
  }
  assert.equal(journal.active, null);
  assert.equal(journal.steps.craft, MUSEUM_TRAILS.craft.stops.length);
  assert.equal(startTrail(journal, "craft", "museum"), null);
  assert.ok(startTrail(journal, "water", "museum"));
});

test("malformed trail saves cannot skip beyond a bounded route", () => {
  assert.deepEqual(
    cleanTrailJournal({ active: "water", steps: { craft: 100, water: "bad" } }),
    { active: "water", steps: { craft: 0, water: 0 } },
  );
  assert.equal(cleanTrailJournal(null), undefined);
});
