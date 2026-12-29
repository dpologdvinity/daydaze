// A restoration project cannot skip work, double award furniture, spend twice,
// or lose valid provenance across saves and stage transitions.
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_RESTORATION_SOURCE,
  MAX_PROVENANCE_SOURCE_LEN,
  cleanRestoration,
  formatProvenance,
  formatRestorationStage,
  mergeRestorationProjects,
  restoreFurniture,
} from "./restoration.ts";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import { payHobbyMilestones } from "../progression/hobbyRewards.ts";

const ACQUIRED_AT = Date.UTC(2026, 10, 14, 15, 0, 0);
const CLEANED_AT = Date.UTC(2026, 10, 14, 16, 0, 0);
const SANDED_AT = Date.UTC(2026, 10, 14, 17, 0, 0);
const FINISHED_AT = Date.UTC(2026, 10, 15, 9, 30, 0);

test("buy, clean, sand and finish an antique with provenance and reload between stages", () => {
  const base = { ...createDefaultSave("Mango"), coins: 100 };
  const bought = restoreFurniture(base, "buy", ACQUIRED_AT);
  assert.ok(bought);
  assert.equal(bought.coins, 75);
  assert.deepEqual(bought.restoration, {
    stage: "worn",
    source: DEFAULT_RESTORATION_SOURCE,
    acquiredAt: ACQUIRED_AT,
  });
  assert.equal(restoreFurniture(bought, "buy", CLEANED_AT), null);
  assert.equal(restoreFurniture(bought, "walnut", CLEANED_AT), null);

  const cleaned = restoreFurniture(bought, "clean", CLEANED_AT);
  assert.ok(cleaned);
  assert.deepEqual(cleaned.restoration, {
    stage: "cleaned",
    source: DEFAULT_RESTORATION_SOURCE,
    acquiredAt: ACQUIRED_AT,
  });

  const sanded = restoreFurniture(
    loadSave(serializeSave(cleaned), "Mango"),
    "sand",
    SANDED_AT,
  );
  assert.ok(sanded);
  assert.deepEqual(sanded.restoration, {
    stage: "sanded",
    source: DEFAULT_RESTORATION_SOURCE,
    acquiredAt: ACQUIRED_AT,
  });

  const finished = restoreFurniture(sanded, "walnut", FINISHED_AT);
  assert.ok(finished);
  assert.equal(finished.stash["restored-walnut-table"], 1);
  assert.deepEqual(finished.restoration, {
    stage: "finished",
    finish: "walnut",
    source: DEFAULT_RESTORATION_SOURCE,
    acquiredAt: ACQUIRED_AT,
    finishedAt: FINISHED_AT,
  });
  assert.equal(restoreFurniture(finished, "walnut", FINISHED_AT + 1000), null);
  assert.deepEqual(
    loadSave(serializeSave(finished), "Mango").restoration,
    finished.restoration,
  );
});

test("invalid, unaffordable and malformed restoration projects are rejected", () => {
  assert.equal(
    restoreFurniture({ ...createDefaultSave("Mango"), coins: 0 }, "buy"),
    null,
  );
  assert.equal(
    cleanRestoration({ stage: "finished", finish: "forged" }),
    undefined,
  );
  assert.equal(cleanRestoration(null), undefined);
  assert.equal(cleanRestoration("worn"), undefined);
  assert.equal(cleanRestoration({}), undefined);
  assert.equal(cleanRestoration({ stage: "unknown" }), undefined);
});

test("legacy saves without provenance load cleanly and keep honest provenance", () => {
  for (const stage of ["worn", "cleaned", "sanded"] as const) {
    const cleaned = cleanRestoration({ stage });
    assert.deepEqual(cleaned, { stage });
    assert.equal(formatProvenance(cleaned), "");
  }
  const legacyFinished = cleanRestoration({
    stage: "finished",
    finish: "natural",
  });
  assert.deepEqual(legacyFinished, { stage: "finished", finish: "natural" });
  assert.equal(formatProvenance(legacyFinished), "");

  const save = {
    ...createDefaultSave("Mango"),
    restoration: { stage: "sanded" } as const,
    stash: { "restored-natural-table": 1 },
  };
  const finished = restoreFurniture(save, "natural", FINISHED_AT);
  assert.ok(finished);
  assert.deepEqual(finished.stash, { "restored-natural-table": 2 });
  assert.deepEqual(finished.restoration, {
    stage: "finished",
    finish: "natural",
    finishedAt: FINISHED_AT,
  });
  assert.equal(restoreFurniture(save, "clean"), null);
});

test("malformed provenance fields are dropped while valid fields survive", () => {
  assert.deepEqual(
    cleanRestoration({
      stage: "worn",
      source: "  Thrift Temple  ",
      acquiredAt: ACQUIRED_AT,
      finishedAt: FINISHED_AT,
      extra: "ignored",
    }),
    {
      stage: "worn",
      source: "Thrift Temple",
      acquiredAt: ACQUIRED_AT,
    },
  );

  for (const badSource of [
    "",
    "   ",
    "x".repeat(MAX_PROVENANCE_SOURCE_LEN + 1),
    "Thrift\nTemple",
    "Thrift\x7fTemple",
    123,
    null,
  ]) {
    assert.deepEqual(
      cleanRestoration({ stage: "cleaned", source: badSource }),
      { stage: "cleaned" },
    );
  }

  for (const badTime of [
    0,
    -100,
    12.5,
    8_640_000_000_000_001,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    "123",
    null,
  ]) {
    assert.deepEqual(
      cleanRestoration({
        stage: "finished",
        finish: "walnut",
        acquiredAt: badTime,
        finishedAt: badTime,
      }),
      { stage: "finished", finish: "walnut" },
    );
  }

  assert.deepEqual(
    cleanRestoration({
      stage: "finished",
      finish: "walnut",
      source: "x".repeat(MAX_PROVENANCE_SOURCE_LEN),
      acquiredAt: FINISHED_AT,
      finishedAt: ACQUIRED_AT,
    }),
    {
      stage: "finished",
      finish: "walnut",
      source: "x".repeat(MAX_PROVENANCE_SOURCE_LEN),
      acquiredAt: FINISHED_AT,
    },
  );
});

test("restoreFurniture omits invalid timestamps and clock-skewed finish dates", () => {
  const base = { ...createDefaultSave("Mango"), coins: 50 };
  const bought = restoreFurniture(base, "buy", Number.NaN);
  assert.ok(bought);
  assert.deepEqual(bought.restoration, {
    stage: "worn",
    source: DEFAULT_RESTORATION_SOURCE,
  });

  const sanded = {
    ...createDefaultSave("Mango"),
    restoration: {
      stage: "sanded" as const,
      source: DEFAULT_RESTORATION_SOURCE,
      acquiredAt: FINISHED_AT,
    },
  };
  const finished = restoreFurniture(sanded, "walnut", ACQUIRED_AT);
  assert.ok(finished);
  assert.deepEqual(finished.restoration, {
    stage: "finished",
    finish: "walnut",
    source: DEFAULT_RESTORATION_SOURCE,
    acquiredAt: FINISHED_AT,
  });
});

test("formatProvenance and formatRestorationStage produce clear deterministic labels", () => {
  assert.equal(
    formatProvenance({ stage: "worn", source: "Thrift Temple" }),
    "From Thrift Temple",
  );
  assert.equal(
    formatProvenance({
      stage: "cleaned",
      source: "Thrift Temple",
      acquiredAt: ACQUIRED_AT,
    }),
    "From Thrift Temple · Acquired Nov 14, 2026",
  );
  assert.equal(
    formatProvenance({
      stage: "sanded",
      acquiredAt: ACQUIRED_AT,
      finishedAt: FINISHED_AT,
    }),
    "Acquired Nov 14, 2026",
  );
  assert.equal(
    formatProvenance({
      stage: "finished",
      finish: "walnut",
      source: "Thrift Temple",
      acquiredAt: ACQUIRED_AT,
      finishedAt: FINISHED_AT,
    }),
    "From Thrift Temple · Acquired Nov 14, 2026 · Restored Nov 15, 2026",
  );
  assert.equal(
    formatProvenance({
      stage: "finished",
      finish: "natural",
      finishedAt: FINISHED_AT,
    }),
    "Restored Nov 15, 2026",
  );
  assert.equal(
    formatProvenance({
      stage: "finished",
      finish: "walnut",
      acquiredAt: FINISHED_AT,
      finishedAt: ACQUIRED_AT,
    }),
    "Acquired Nov 15, 2026",
  );

  assert.equal(
    formatProvenance({
      stage: "finished",
      finish: "walnut",
      acquiredAt: 8_640_000_000_000_001,
      finishedAt: 8_640_000_000_000_001,
    }),
    "",
  );
  assert.equal(
    formatProvenance({
      stage: "worn",
      acquiredAt: 8_640_000_000_000_000,
    }),
    "Acquired Sep 13, 275760",
  );
  assert.equal(formatRestorationStage({ stage: "worn" }), "Stage 1/4 · Worn");
  assert.equal(
    formatRestorationStage({ stage: "cleaned" }),
    "Stage 2/4 · Cleaned",
  );
  assert.equal(
    formatRestorationStage({ stage: "sanded" }),
    "Stage 3/4 · Sanded",
  );
  assert.equal(
    formatRestorationStage({ stage: "finished", finish: "natural" }),
    "Stage 4/4 · Finished",
  );
});

test("the vintage cabinet restores independently of the table and retains its own provenance", () => {
  const start = createDefaultSave("Restorer");
  start.coins = 100;
  const table = restoreFurniture(start, "buy", 100);
  assert.ok(table);
  const cabinet = restoreFurniture(table, "buy", 200, "cabinet");
  assert.ok(cabinet);
  assert.equal(cabinet.restoration?.stage, "worn");
  assert.equal(cabinet.cabinetRestoration?.acquiredAt, 200);
  const cleaned = restoreFurniture(cabinet, "clean", 300, "cabinet");
  assert.ok(cleaned);
  const sanded = restoreFurniture(cleaned, "sand", 400, "cabinet");
  assert.ok(sanded);
  const finished = restoreFurniture(sanded, "walnut", 500, "cabinet");
  assert.ok(finished);
  const reloaded = loadSave(serializeSave(finished), start.name);
  assert.deepEqual(reloaded.cabinetRestoration, {
    stage: "finished",
    finish: "walnut",
    source: "Thrift Temple",
    acquiredAt: 200,
    finishedAt: 500,
  });
  assert.equal(reloaded.stash["restored-walnut-cabinet"], 1);
  assert.equal(reloaded.restoration?.stage, "worn");
  assert.equal(restoreFurniture(reloaded, "natural", 600, "cabinet"), null);
});

test("combining devices keeps a finished cabinet, its stash grant, and one Hustle award", () => {
  const current = createDefaultSave("Restorer");
  current.restoration = { stage: "finished", finish: "natural" };
  const other = createDefaultSave("Restorer");
  other.cabinetRestoration = { stage: "finished", finish: "walnut" };
  other.stash = { "restored-walnut-cabinet": 1 };
  const combined = mergeRestorationProjects(current, other);
  assert.deepEqual(combined.cabinetRestoration, other.cabinetRestoration);
  assert.equal(combined.stash["restored-walnut-cabinet"], 1);
  assert.equal(mergeRestorationProjects(combined, other), combined);
  const paid = payHobbyMilestones(combined);
  assert.equal(paid.progression.xp.hustle, 40);
  assert.equal(payHobbyMilestones(paid), paid);
});

test("unfinished remote projects do not carry over an unrecorded purchase", () => {
  const current = createDefaultSave("Restorer");
  const other = createDefaultSave("Restorer");
  other.cabinetRestoration = { stage: "sanded" };
  assert.equal(mergeRestorationProjects(current, other), current);
});
