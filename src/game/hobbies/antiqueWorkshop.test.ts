// Fine finishes use the existing craft receipts, including the one-time
// material charge, stale-account replay and a validated commission claim.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createDefaultSave,
  loadSave,
  serializeSave,
  type SaveV1,
} from "../save.ts";
import {
  beginCraft,
  finishCraft,
  CRAFT_IDS,
  WORKSHOP_CRAFT_IDS,
  craftInputs,
  mergeCraftSave,
} from "./crafting.ts";
import {
  applyAntiqueAction,
  claimAntiqueCommission,
  commissionReady,
  displayAntique,
  restoredAntique,
} from "./antiqueWorkshop.ts";
import {
  mergeHobbyUpload,
  earnedHobbyMilestones,
} from "../progression/hobbyMilestones.ts";
import { payHobbyMilestones } from "../progression/hobbyRewards.ts";
import { ANTIQUES, antiqueStock, antiqueRecipeFor } from "./antiqueCatalog.ts";

function prepared(): SaveV1 {
  const base = createDefaultSave("Collector");
  return {
    ...base,
    antiqueJournal: {
      stages: {
        box: "prepared" as const,
        lamp: "prepared" as const,
        vase: "prepared" as const,
      },
      commissions: [],
    },
    farm: { ...base.farm, groceries: { ...base.farm.groceries, wheat: 5 } },
    garden: {
      ...base.garden,
      produce: { ...base.garden.produce, herb: 2, sunflower: 2 },
    },
  };
}

test("a restoration-only recipe requires prepared salvage and consumes its materials once", () => {
  const id = antiqueRecipeFor("box", "conserve");
  assert.ok(CRAFT_IDS.includes(id));
  assert.equal(WORKSHOP_CRAFT_IDS.includes(id), false);
  const save = prepared();
  const missing = createDefaultSave("Collector");
  assert.equal(beginCraft(missing, id, null, 0, "no-find"), null);
  assert.equal(
    beginCraft(save, antiqueRecipeFor("box", "refinish"), null, 0, "locked"),
    null,
  );
  const run = beginCraft(save, id, null, 0, "box-1");
  assert.ok(run);
  assert.equal(finishCraft(save, run, 2999), save);
  const done = finishCraft(save, run, 3000);
  assert.equal(done.crafts.records[id]?.crafted, 1);
  for (const [crop, amount] of craftInputs(id).farm)
    assert.equal(done.farm.groceries[crop], save.farm.groceries[crop] - amount);
  for (const [crop, amount] of craftInputs(id).garden)
    assert.equal(done.garden.produce[crop], save.garden.produce[crop] - amount);
  assert.equal(finishCraft(done, run, 3000), done);
  assert.equal(beginCraft(done, id, null, 4000, "duplicate"), null);
  assert.equal(
    beginCraft(
      done,
      antiqueRecipeFor("box", "refinish"),
      null,
      4000,
      "unlocked",
    ),
    null,
  );
  const replenished = {
    ...done,
    garden: { ...done.garden, produce: { ...done.garden.produce, herb: 2 } },
  };
  assert.ok(
    beginCraft(
      replenished,
      antiqueRecipeFor("box", "refinish"),
      null,
      4000,
      "unlocked",
    ),
  );
  assert.equal(
    loadSave(serializeSave(done), save.name).crafts.records[id]?.crafted,
    1,
  );
  assert.equal(mergeCraftSave(done, done.crafts), done);
});

test("commission and display require accepted restoration ownership; one claim pays once", () => {
  const base = prepared();
  const id = antiqueRecipeFor("box", "conserve");
  assert.equal(claimAntiqueCommission(base, "box"), base);
  assert.equal(displayAntique(base, id), base);
  const run = beginCraft(base, id, null, 0, "box-commission");
  assert.ok(run);
  const finished = finishCraft(base, run, 3000);
  assert.equal(restoredAntique(finished.crafts, id, false), true);
  assert.equal(commissionReady(finished.crafts, "box"), true);
  const shown = displayAntique(finished, id);
  assert.equal(shown.antiqueJournal?.display, id);
  assert.equal(displayAntique(shown, id), shown);
  const claimed = claimAntiqueCommission(shown, "box");
  assert.equal(claimed.antiqueJournal?.commissions.includes("box"), true);
  assert.equal(claimAntiqueCommission(claimed, "box"), claimed);
  assert.equal(
    earnedHobbyMilestones(claimed).filter(
      (x) => x.id === "antique-commission:box",
    ).length,
    1,
  );
  const paid = payHobbyMilestones(claimed);
  assert.equal(paid.progression.xp.fame, 20);
  assert.equal(payHobbyMilestones(paid), paid);
});

test("ordinary and hobby-only stale uploads cannot spend the same stock or mint an aggregate antique", () => {
  const base = prepared();
  const box = antiqueRecipeFor("box", "conserve");
  const lamp = antiqueRecipeFor("lamp", "conserve");
  const one = beginCraft(base, box, null, 0, "box-1");
  const two = beginCraft(base, lamp, null, 0, "lamp-1");
  assert.ok(one && two);
  const first = finishCraft(base, one, 3000);
  const second = finishCraft(base, two, 3000);
  for (const hobbiesOnly of [true, false]) {
    const merged = mergeHobbyUpload(first, second, hobbiesOnly, () => false);
    assert.equal(merged.crafts.records[box]?.crafted, 1);
    assert.equal(merged.crafts.records[lamp], undefined);
    assert.equal(merged.garden.produce.herb, 1);
  }
  const forged = {
    ...base,
    crafts: {
      ...base.crafts,
      records: { [box]: { crafted: 1, owned: 1, best: 85 } },
      sequence: 1,
    },
  };
  assert.equal(
    mergeHobbyUpload(base, forged, false, () => false).crafts.records[box],
    undefined,
  );
});

test("venue interactions reject closed, expired and out-of-order actions", () => {
  const base = createDefaultSave("Collector");
  const day = [0, 1, 2].find((d) => antiqueStock(d).includes("box")) ?? 0;
  const answer = {
    kind: "appraise",
    id: "box",
    answer: ANTIQUES.box.correct,
  } as const;
  const acquire = { kind: "acquire", id: "box" } as const;
  const clean = { kind: "clean", id: "box" } as const;
  assert.equal(applyAntiqueAction(base, answer, day, true, false), base);
  assert.equal(applyAntiqueAction(base, clean, day, true, true), base);
  assert.equal(applyAntiqueAction(base, acquire, day, false, true), base);
  assert.equal(applyAntiqueAction(base, clean, day, false, true), base);
  assert.equal(applyAntiqueAction(base, answer, day, false, true), base);
  const appraised = applyAntiqueAction(base, answer, day, true, true);
  assert.equal(appraised.antiqueJournal?.stages.box, "appraised");
  assert.equal(
    applyAntiqueAction(appraised, answer, day, true, true),
    appraised,
  );
  const owned = applyAntiqueAction(appraised, acquire, day, true, true);
  const cleaned = applyAntiqueAction(owned, clean, day, false, true);
  assert.equal(cleaned.antiqueJournal?.stages.box, "cleaned");
  assert.equal(applyAntiqueAction(cleaned, clean, day, false, true), cleaned);
  assert.equal(
    applyAntiqueAction(
      cleaned,
      { kind: "prepare", id: "box" },
      day,
      false,
      true,
    ).antiqueJournal?.stages.box,
    "prepared",
  );
  const id = antiqueRecipeFor("box", "conserve");
  assert.equal(
    applyAntiqueAction(base, { kind: "display", recipe: id }, day, false, true),
    base,
  );
  assert.equal(
    applyAntiqueAction(
      base,
      { kind: "commission", id: "box" },
      day,
      false,
      true,
    ),
    base,
  );
});

test("a pending account restoration cannot display or claim a reward", () => {
  const base = prepared();
  const id = antiqueRecipeFor("box", "conserve");
  const run = beginCraft(base, id, null, 0, "pending");
  assert.ok(run);
  const done = finishCraft(base, { ...run, accountPending: true }, 3000);
  assert.equal(restoredAntique(done.crafts, id, true), false);
  assert.equal(displayAntique(done, id, true), done);
  assert.equal(claimAntiqueCommission(done, "box", true), done);
});

test("a newly harvested ingredient can be spent in the same upload once", () => {
  const initial = prepared();
  const base = {
    ...initial,
    garden: {
      ...initial.garden,
      produce: { ...initial.garden.produce, herb: 0 },
    },
  };
  const harvested = {
    ...base,
    garden: {
      ...base.garden,
      produce: { ...base.garden.produce, herb: 1 },
      harvests: [{ plot: 0, plantedAt: 1000, crop: "herb" as const, yield: 1 }],
    },
  };
  const id = antiqueRecipeFor("box", "conserve");
  const run = beginCraft(harvested, id, null, 0, "new-herb");
  assert.ok(run);
  const spent = finishCraft(harvested, run, 3000);
  for (const hobbiesOnly of [true, false]) {
    const merged = mergeHobbyUpload(base, spent, hobbiesOnly, () => false);
    assert.equal(merged.crafts.records[id]?.crafted, 1);
    assert.equal(merged.garden.produce.herb, 0);
    assert.equal(
      mergeHobbyUpload(merged, spent, hobbiesOnly, () => false).garden.produce
        .herb,
      0,
    );
  }
});
