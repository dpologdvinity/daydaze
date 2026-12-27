// Heritage clues only advance at the next venue and persist through a save reload.
import test from "node:test";
import assert from "node:assert/strict";
import {
  startTrail,
  advanceTrail,
  advanceTrailSave,
  cleanTrailJournal,
  MUSEUM_TRAILS,
} from "./museumTrails.ts";
import { createDefaultSave, loadSave, serializeSave } from "./core/save.ts";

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

test("guest milestone rewards a completed route once and account journals grant no client XP", () => {
  const base = createDefaultSave("Mango");
  const journal = { active: "craft", steps: { craft: 3, water: 0 } } as const;
  const save: ReturnType<typeof createDefaultSave> = {
    ...base,
    museumTrails: journal,
  };
  const finished = advanceTrailSave(save, "museum", true);
  assert.equal(finished.progression.xp.fame, 25);
  assert.equal(advanceTrailSave(finished, "museum", true), finished);
  assert.equal(advanceTrailSave(save, "museum", false).progression.xp.fame, 0);
});

test("trail helpers handle a missing journal, bad steps and no active trail", () => {
  assert.equal(cleanTrailJournal("nope"), undefined);
  assert.deepEqual(cleanTrailJournal({ active: "craft", steps: "x" }), {
    active: "craft",
    steps: { craft: 0, water: 0 },
  });
  assert.equal(cleanTrailJournal({ active: "bogus" })?.active, null);
  assert.deepEqual(startTrail(undefined, "craft", "museum")?.steps, {
    craft: 0,
    water: 0,
  });
  const idle = { active: null, steps: { craft: 0, water: 0 } } as const;
  assert.equal(advanceTrail(idle, "museum"), idle);
  const save = createDefaultSave("Kai");
  assert.equal(advanceTrailSave(save, "museum", true), save);
});
