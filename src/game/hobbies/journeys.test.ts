// Connected hobby journeys read real activity evidence and never pay twice.
import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultSave,
  loadSave,
  serializeSave,
  adoptStoredSave,
} from "../save.ts";
import {
  cleanJourneyJournal,
  finishJourney,
  journeySteps,
  selectJourney,
  mergeJourneyJournals,
  JOURNEY_IDS,
} from "./journeys.ts";
import { MUSEUM_TRAILS } from "./museumTrails.ts";
import { ROOMS } from "../rooms.ts";

const fresh = () => structuredClone(createDefaultSave("Mango"));
const done = (...values: boolean[]) => values;
function checks(
  save: ReturnType<typeof fresh>,
  id: (typeof JOURNEY_IDS)[number],
  frames: readonly string[] = [],
) {
  return journeySteps(save, id, frames).map((step) => step.done);
}

test("food journey connects real harvest ingredients to a successful recipe", () => {
  const save = fresh();
  assert.deepEqual(checks(save, "garden-table"), done(false, false));
  save.garden.produce.tomato = 2;
  save.garden.produce.herb = 1;
  assert.deepEqual(checks(save, "garden-table"), done(true, false));
  save.cooking.records["tomato-salad"] = { completed: 1, best: 25 };
  assert.deepEqual(checks(save, "garden-table"), done(true, false));
  save.cooking.records["garden-salsa"] = { completed: 1, best: 75 };
  save.garden.produce.tomato = 0;
  save.garden.produce.herb = 0;
  assert.deepEqual(checks(save, "garden-table"), done(true, true));
});

test("restoring a matching placed piece, not any furniture, completes second life", () => {
  const save = fresh();
  assert.deepEqual(checks(save, "second-life"), done(false, false, false));
  save.restoration = { stage: "worn" };
  assert.deepEqual(checks(save, "second-life"), done(true, false, false));
  save.cabinetRestoration = { stage: "finished", finish: "walnut" };
  assert.deepEqual(checks(save, "second-life"), done(true, true, false));
  save.home.furniture = [
    { id: "restored-natural-cabinet", cell: [0, 0], rotation: 0 },
  ];
  assert.deepEqual(checks(save, "second-life"), done(true, true, false));
  save.home.furniture = [
    { id: "restored-walnut-cabinet", cell: [0, 0], rotation: 0 },
  ];
  assert.deepEqual(checks(save, "second-life"), done(true, true, true));
  save.restoration = { stage: "finished", finish: "natural" };
  save.home.furniture = [
    { id: "restored-natural-table", cell: [0, 0], rotation: 0 },
  ];
  assert.deepEqual(checks(save, "second-life"), done(true, true, true));
});

test("a matching assignment and explicitly framed print complete the photo journey", () => {
  const save = fresh();
  assert.deepEqual(
    checks(save, "photo-wall", [ROOMS.museum.name]),
    done(false, false),
  );
  save.photoAssignments = ["museum-archive"];
  assert.deepEqual(
    checks(save, "photo-wall", [ROOMS.garden.name]),
    done(true, false),
  );
  assert.deepEqual(
    checks(save, "photo-wall", [ROOMS.museum.name]),
    done(true, true),
  );
  save.photoAssignments = ["garden-rows"];
  assert.deepEqual(
    checks(save, "photo-wall", [ROOMS.garden.name]),
    done(true, true),
  );
  save.photoAssignments = ["pottery-studio"];
  assert.deepEqual(
    checks(save, "photo-wall", [ROOMS.pottery.name]),
    done(true, true),
  );
});

test("water journey accepts a catch and completed museum field trail or eligible donated catch", () => {
  const save = fresh();
  assert.deepEqual(checks(save, "water-stories"), done(false, false));
  save.fishJournal = { marina: { Sardine: 0.2 } };
  assert.deepEqual(checks(save, "water-stories"), done(true, false));
  save.museumTrails = {
    active: null,
    steps: { craft: 0, water: MUSEUM_TRAILS.water.stops.length },
  };
  assert.deepEqual(checks(save, "water-stories"), done(true, true));
  delete save.museumTrails;
  save.donations = ["fish:marina:Sunset marlin"];
  assert.deepEqual(checks(save, "water-stories"), done(true, false));
  save.fishJournal.marina = { "Sunset marlin": 21.4 };
  assert.deepEqual(checks(save, "water-stories"), done(true, true));
});

test("select, abandon, reopen and complete a journey without any additional payout", () => {
  const original = fresh();
  assert.equal(original.hobbyJourneys, undefined);
  assert.equal(finishJourney(original, []), original);
  let save = selectJourney(original, "garden-table");
  assert.equal(save.hobbyJourneys?.active, "garden-table");
  assert.equal(selectJourney(save, "garden-table"), save);
  assert.equal(finishJourney(save, []), save);
  save = selectJourney(save, null);
  assert.equal(save.hobbyJourneys?.active, null);
  save = loadSave(serializeSave(save), "Guest");
  assert.equal(save.hobbyJourneys?.active, null);
  save = selectJourney(save, "garden-table");
  save.cooking.records["tomato-salad"] = { completed: 1, best: 100 };
  const finished = finishJourney(save, []);
  assert.deepEqual(finished.hobbyJourneys, {
    active: null,
    completed: ["garden-table"],
    started: ["garden-table"],
  });
  assert.equal(finished.coins, save.coins);
  assert.equal(finished.progression, save.progression);
  assert.equal(finishJourney(finished, []), finished);
  assert.equal(selectJourney(finished, "garden-table"), finished);
  assert.deepEqual(
    loadSave(serializeSave(finished), "Guest").hobbyJourneys,
    finished.hobbyJourneys,
  );
});

test("invalid journals are cleaned, selections stay private and distinct completions merge", () => {
  for (const invalid of [null, {}, 42, []])
    assert.equal(cleanJourneyJournal(invalid), undefined);
  assert.deepEqual(
    cleanJourneyJournal({
      active: "photo-wall",
      started: ["bogus", "second-life", "second-life"],
    }),
    {
      active: "photo-wall",
      completed: [],
      started: ["second-life", "photo-wall"],
    },
  );
  assert.deepEqual(
    cleanJourneyJournal({
      active: "garden-table",
      completed: ["invalid", "garden-table", "garden-table"],
    }),
    { active: null, completed: ["garden-table"], started: ["garden-table"] },
  );
  assert.deepEqual(
    cleanJourneyJournal({ active: "invalid", completed: ["photo-wall"] }),
    { active: null, completed: ["photo-wall"], started: ["photo-wall"] },
  );
  const first = {
    active: "photo-wall",
    completed: ["garden-table"],
    started: ["garden-table", "photo-wall"],
  } as const;
  const other = {
    active: null,
    completed: ["water-stories"],
    started: ["water-stories"],
  } as const;
  assert.deepEqual(mergeJourneyJournals(first, other), {
    active: "photo-wall",
    completed: ["garden-table", "water-stories"],
    started: ["garden-table", "photo-wall", "water-stories"],
  });
  assert.equal(mergeJourneyJournals(first, undefined), first);
  assert.equal(mergeJourneyJournals(undefined, other), other);
  assert.equal(mergeJourneyJournals(first, first), first);
  const current = { ...fresh(), hobbyJourneys: first };
  const stored = { ...current, hobbyJourneys: other };
  assert.deepEqual(
    adoptStoredSave(current, serializeSave(stored), "Guest")?.hobbyJourneys,
    {
      active: null,
      completed: ["garden-table", "water-stories"],
      started: ["garden-table", "photo-wall", "water-stories"],
    },
  );
});
