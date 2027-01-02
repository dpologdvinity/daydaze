// Unit tests for rare houseplants, propagation, fair recovery growth,
// botanical journal, plant club show, duplicate-cutting exchange, and save
// validation (src/game/hobbies/houseplants.ts).

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  HOUSEPLANT_SPECIES,
  HOUSEPLANT_SPECIES_IDS,
  HOUSEPLANT_POTS,
  HOUSEPLANT_LIGHTS,
  MAX_SHELF_PLANTS,
  MAX_CUTTINGS,
  PLANT_MOIST_MS,
  createDefaultHouseplants,
  cleanHouseplants,
  plantGrowth,
  waterPlant,
  changePlantPot,
  changePlantLight,
  canPropagate,
  takeCutting,
  potCutting,
  exchangeCutting,
  acquirePlant,
  submitPlantShowEntry,
  journalProgress,
  houseplantMilestones,
  evaluateRareVariant,
  type HouseplantSave,
} from "./houseplants.ts";

const T0 = 1_700_000_000_000;
const HOUR = 60 * 60 * 1000;

describe("houseplants defaults and validation", () => {
  it("defines 6 distinct species with rare cultivars and conditions", () => {
    assert.equal(HOUSEPLANT_SPECIES_IDS.length, 6);
    const rareNames = new Set<string>();
    for (const id of HOUSEPLANT_SPECIES_IDS) {
      const def = HOUSEPLANT_SPECIES[id];
      assert.ok(def.name.length > 0);
      assert.ok(def.rareName.length > 0);
      assert.ok(def.rareCondition.length > 0);
      assert.ok(def.growthDurationMs > 0);
      assert.ok(def.cost >= 0);
      assert.ok(!rareNames.has(def.rareName));
      rareNames.add(def.rareName);
    }
  });

  it("creates a starter save with one potted monstera on the sunny window", () => {
    const state = createDefaultHouseplants(T0);
    assert.equal(state.plants.length, 1);
    assert.equal(state.plants[0].species, "monstera");
    assert.equal(state.plants[0].pot, "terracotta");
    assert.equal(state.plants[0].light, "bright");
    assert.equal(state.cuttings.length, 0);
    assert.equal(state.journal.monstera?.discovered, true);
  });

  it("sanitizes corrupt or legacy saves safely", () => {
    assert.deepEqual(cleanHouseplants(null).plants.length, 1);
    assert.deepEqual(cleanHouseplants(undefined).plants.length, 1);
    const cleaned = cleanHouseplants({
      plants: [
        {
          id: "p1",
          species: "bogus",
          pot: "plastic",
          light: "laser",
          plantedAt: -10,
          wateredAt: "nope",
          growthMs: -5,
          waterings: -1,
          rare: true,
        },
        {
          id: "p2",
          species: "pothos",
          pot: "glass",
          light: "shade",
          plantedAt: T0,
          wateredAt: T0,
          growthMs: 1200,
          waterings: 3,
          rare: false,
          propagated: true,
        },
        // duplicate id should be dropped
        {
          id: "p2",
          species: "calathea",
          pot: "ceramic",
          light: "filtered",
          plantedAt: T0,
          wateredAt: T0,
          growthMs: 0,
          waterings: 0,
          rare: false,
        },
      ],
      cuttings: [
        {
          id: "c1",
          species: "calathea",
          pot: "ceramic",
          light: "filtered",
          parentRare: false,
          createdAt: T0,
        },
        {
          id: "c1",
          species: "calathea",
          pot: "ceramic",
          light: "filtered",
          parentRare: false,
          createdAt: T0,
        },
        {
          id: "c-bad",
          species: "unknown",
          pot: "ceramic",
          light: "filtered",
          parentRare: false,
          createdAt: T0,
        },
      ],
      journal: {
        pothos: { discovered: true, rareDiscovered: true, timesGrown: 2 },
        badSpecies: { discovered: true, timesGrown: 99 },
      },
      propagationReceipts: ["r1", "r1", 42, ""],
      showEntries: [
        {
          plantId: "p2",
          species: "pothos",
          rare: false,
          pot: "glass",
          score: 75,
          enteredAt: T0,
        },
        {
          plantId: "p2",
          species: "pothos",
          rare: false,
          pot: "glass",
          score: 90,
          enteredAt: T0,
        },
      ],
    });
    assert.equal(cleaned.plants.length, 1);
    assert.equal(cleaned.plants[0].id, "p2");
    assert.equal(cleaned.plants[0].species, "pothos");
    assert.equal(cleaned.cuttings.length, 1);
    assert.equal(cleaned.cuttings[0].id, "c1");
    assert.equal(cleaned.journal.pothos?.rareDiscovered, true);
    assert.equal("badSpecies" in cleaned.journal, false);
    assert.deepEqual(cleaned.propagationReceipts, ["r1"]);
    assert.equal(cleaned.showEntries.length, 1);
  });

  it("caps shelf plants and cuttings on untrusted oversized saves", () => {
    const manyPlants = Array.from({ length: 20 }, (_, i) => ({
      id: `p-${i}`,
      species: "pothos",
      pot: "terracotta",
      light: "shade",
      plantedAt: T0,
      wateredAt: T0,
      growthMs: 0,
      waterings: 0,
      rare: false,
    }));
    const manyCuttings = Array.from({ length: 25 }, (_, i) => ({
      id: `c-${i}`,
      species: "pothos",
      pot: "terracotta",
      light: "shade",
      parentRare: false,
      createdAt: T0,
    }));
    const cleaned = cleanHouseplants({
      plants: manyPlants,
      cuttings: manyCuttings,
    });
    assert.equal(cleaned.plants.length, MAX_SHELF_PLANTS);
    assert.equal(cleaned.cuttings.length, MAX_CUTTINGS);
  });
});

describe("houseplants growth and fair recovery (no absence punishment)", () => {
  it("advances smoothly through stages 0..4 while moist", () => {
    const state = createDefaultHouseplants(T0);
    const plant = state.plants[0];
    const dur = HOUSEPLANT_SPECIES[plant.species].growthDurationMs;

    assert.equal(plantGrowth(plant, T0).stage, 0);
    assert.equal(plantGrowth(plant, T0 + dur * 0.1).stage, 1);
    assert.equal(plantGrowth(plant, T0 + dur * 0.4).stage, 2);
    assert.equal(plantGrowth(plant, T0 + dur * 0.75).stage, 3);
    const mature = plantGrowth(plant, T0 + dur);
    assert.equal(mature.stage, 4);
    assert.equal(mature.mature, true);
  });

  it("never kills or loses progress when the player is away for weeks", () => {
    const state = createDefaultHouseplants(T0);
    const plant = state.plants[0];
    const afterTwoWeeks = plantGrowth(plant, T0 + 14 * 24 * HOUR);
    assert.equal(afterTwoWeeks.dry, true);
    // Growth stops at moist window, never reverses or dies
    assert.equal(afterTwoWeeks.stage, 4);
    assert.equal(afterTwoWeeks.progress, 1);
    assert.equal("dead" in afterTwoWeeks, false);
  });

  it("handles clock moving backwards without negative growth", () => {
    const state = createDefaultHouseplants(T0);
    const g = plantGrowth(state.plants[0], T0 - 5000);
    assert.equal(g.progress, 0);
    assert.equal(g.stage, 0);
  });

  it("pauses growth after moist window and resumes cleanly on watering", () => {
    const slow = cleanHouseplants({
      plants: [
        {
          id: "slow-1",
          species: "fiddle-leaf",
          pot: "terracotta",
          light: "bright",
          plantedAt: T0,
          wateredAt: T0,
          growthMs: 0,
          waterings: 1,
          rare: false,
        },
      ],
    });
    const dur = HOUSEPLANT_SPECIES["fiddle-leaf"].growthDurationMs;
    const unwatered = plantGrowth(slow.plants[0], T0 + PLANT_MOIST_MS + HOUR);
    assert.equal(unwatered.dry, true);

    const watered = waterPlant(slow, "slow-1", T0 + PLANT_MOIST_MS + HOUR);
    assert.ok(watered);
    assert.equal(watered.plants[0].waterings, 2);
    const resumed = plantGrowth(
      watered.plants[0],
      T0 + PLANT_MOIST_MS + HOUR + dur,
    );
    assert.equal(resumed.stage, 4);
    assert.equal(resumed.dry, false);
  });
});

describe("rare variant discovery conditions", () => {
  it("discovers Thai Constellation monstera with bright light and 2+ waterings", () => {
    const initial = createDefaultHouseplants(T0);
    const id = initial.plants[0].id;
    assert.equal(evaluateRareVariant(initial.plants[0], 3), false);

    const watered = waterPlant(initial, id, T0 + 30_000);
    assert.ok(watered);
    assert.equal(watered.plants[0].waterings, 2);
    assert.equal(watered.plants[0].light, "bright");
    // Once watered twice in bright light and at stage 2+, rare variant unlocks
    const dur = HOUSEPLANT_SPECIES.monstera.growthDurationMs;
    const ready = waterPlant(watered, id, T0 + dur);
    assert.ok(ready);
    assert.equal(ready.plants[0].rare, true);
    assert.equal(ready.journal.monstera?.rareDiscovered, true);
  });

  it("discovers Calathea Medallion Rose in filtered light and ceramic/glass pot", () => {
    const initial = createDefaultHouseplants(T0);
    const added = acquirePlant(initial, "calathea", "ceramic", "filtered", T0);
    assert.ok(added);
    const id = added.plantId;
    const dur = HOUSEPLANT_SPECIES.calathea.growthDurationMs;
    const watered = waterPlant(added.state, id, T0 + dur);
    assert.ok(watered);
    const plant = watered.plants.find((p) => p.id === id);
    assert.ok(plant);
    assert.equal(plant.rare, true);
    assert.equal(watered.journal.calathea?.rareDiscovered, true);
  });

  it("discovers Golden Pothos N'Joy Marble in shade when mature", () => {
    const initial = createDefaultHouseplants(T0);
    const added = acquirePlant(initial, "pothos", "terracotta", "shade", T0);
    assert.ok(added);
    const id = added.plantId;
    const dur = HOUSEPLANT_SPECIES.pothos.growthDurationMs;
    const watered = waterPlant(added.state, id, T0 + dur);
    assert.ok(watered);
    const plant = watered.plants.find((p) => p.id === id);
    assert.ok(plant);
    assert.equal(plant.rare, true);
    assert.equal(watered.journal.pothos?.rareDiscovered, true);
  });
});

describe("propagation, duplicate protection, pot/light changes, and exchange", () => {
  it("refuses cutting before stage 2 and prevents duplicate cuttings at the same stage", () => {
    const state = createDefaultHouseplants(T0);
    const id = state.plants[0].id;
    assert.equal(canPropagate(state.plants[0], T0), false);
    assert.equal(takeCutting(state, id, T0), null);

    const dur = HOUSEPLANT_SPECIES.monstera.growthDurationMs;
    const first = takeCutting(state, id, T0 + dur * 0.5);
    assert.ok(first);
    assert.equal(first.state.cuttings.length, 1);
    assert.equal(first.state.journal.monstera?.propagated, true);

    // Duplicate cutting at same stage is blocked
    assert.equal(takeCutting(first.state, id, T0 + dur * 0.5 + 1000), null);

    // New growth stage allows another cutting
    const second = takeCutting(first.state, id, T0 + dur);
    assert.ok(second);
    assert.equal(second.state.cuttings.length, 2);
  });

  it("pots a cutting into an open slot and marks it propagated", () => {
    const state = createDefaultHouseplants(T0);
    const id = state.plants[0].id;
    const dur = HOUSEPLANT_SPECIES.monstera.growthDurationMs;
    const cut = takeCutting(state, id, T0 + dur * 0.5);
    assert.ok(cut);
    const potted = potCutting(
      cut.state,
      cut.cuttingId,
      "brass",
      "filtered",
      T0 + dur,
    );
    assert.ok(potted);
    assert.equal(potted.plants.length, 2);
    assert.equal(potted.cuttings.length, 0);
    assert.equal(potted.plants[1].propagated, true);
    assert.equal(potted.plants[1].pot, "brass");
    assert.equal(potted.plants[1].light, "filtered");

    // Cannot pot the same cutting twice
    assert.equal(
      potCutting(potted, cut.cuttingId, "brass", "filtered", T0 + dur),
      null,
    );
  });

  it("covers rare variant rules for philodendron, fiddle-leaf, and string-of-pearls", () => {
    const base = {
      id: "x",
      pot: "terracotta" as const,
      light: "bright" as const,
      plantedAt: T0,
      wateredAt: T0,
      growthMs: 0,
      waterings: 1,
      rare: false,
    };
    assert.equal(
      evaluateRareVariant(
        { ...base, species: "philodendron", propagated: true },
        1,
      ),
      true,
    );
    assert.equal(
      evaluateRareVariant({ ...base, species: "fiddle-leaf", pot: "brass" }, 2),
      true,
    );
    assert.equal(
      evaluateRareVariant(
        { ...base, species: "string-of-pearls", propagated: true },
        3,
      ),
      true,
    );
    assert.equal(
      evaluateRareVariant({ ...base, species: "string-of-pearls" }, 2),
      false,
    );
  });

  it("covers edge cases for missing ids, invalid show scores, and caps", () => {
    assert.equal(waterPlant(createDefaultHouseplants(T0), "missing", T0), null);
    assert.equal(
      takeCutting(createDefaultHouseplants(T0), "missing", T0),
      null,
    );
    assert.equal(
      submitPlantShowEntry(createDefaultHouseplants(T0), "missing", T0),
      null,
    );

    // Invalid empty arrays with no journal fall back to starter monstera
    const fallback = cleanHouseplants({
      plants: [],
      cuttings: [],
      journal: {},
    });
    assert.equal(fallback.plants.length, 1);

    // Show entry with score 0 or invalid species dropped; malformed entries skipped
    const cleaned = cleanHouseplants({
      plants: [null, { id: "" }],
      cuttings: [null, { id: "" }],
      journal: { monstera: null },
      showEntries: [
        null,
        {
          plantId: "",
          species: "monstera",
          pot: "terracotta",
          score: 50,
          enteredAt: T0,
        },
        {
          plantId: "a",
          species: "bad",
          pot: "terracotta",
          score: 50,
          enteredAt: T0,
        },
        {
          plantId: "b",
          species: "monstera",
          pot: "terracotta",
          score: 0,
          enteredAt: T0,
        },
      ],
    });
    assert.equal(cleaned.showEntries.length, 0);
  });

  it("updates pot and light choices cleanly", () => {
    const state = createDefaultHouseplants(T0);
    const id = state.plants[0].id;
    const potted = changePlantPot(state, id, "glass");
    assert.ok(potted);
    assert.equal(potted.plants[0].pot, "glass");
    const lit = changePlantLight(potted, id, "shade");
    assert.ok(lit);
    assert.equal(lit.plants[0].light, "shade");
    assert.equal(changePlantPot(state, "missing", "glass"), null);
    assert.equal(changePlantLight(state, "missing", "shade"), null);
  });

  it("exchanges a cutting for a different species cutting", () => {
    const state = createDefaultHouseplants(T0);
    const id = state.plants[0].id;
    const dur = HOUSEPLANT_SPECIES.monstera.growthDurationMs;
    const cut = takeCutting(state, id, T0 + dur);
    assert.ok(cut);
    const swapped = exchangeCutting(
      cut.state,
      cut.cuttingId,
      "philodendron",
      T0 + dur,
    );
    assert.ok(swapped);
    assert.equal(swapped.cuttings.length, 1);
    assert.equal(swapped.cuttings[0].species, "philodendron");
    // Same-species swap rejected
    assert.equal(
      exchangeCutting(
        swapped,
        swapped.cuttings[0].id,
        "philodendron",
        T0 + dur,
      ),
      null,
    );
    // Unknown cutting rejected
    assert.equal(exchangeCutting(swapped, "nope", "pothos", T0 + dur), null);
  });
});

describe("plant club show, journal progress, and XP milestones", () => {
  it("enters a mature plant in the plant club show once per plant", () => {
    const initial = createDefaultHouseplants(T0);
    const id = initial.plants[0].id;
    // Immature plant cannot enter
    assert.equal(submitPlantShowEntry(initial, id, T0), null);

    const dur = HOUSEPLANT_SPECIES.monstera.growthDurationMs;
    const watered = waterPlant(initial, id, T0 + dur);
    assert.ok(watered);
    const entered = submitPlantShowEntry(watered, id, T0 + dur);
    assert.ok(entered);
    assert.equal(entered.state.showEntries.length, 1);
    assert.ok(entered.entry.score > 0);
    // Duplicate entry blocked
    assert.equal(
      submitPlantShowEntry(entered.state, id, T0 + dur + 1000),
      null,
    );
  });

  it("summarizes journal progress and derives idempotent Hustle XP milestones", () => {
    const initial = createDefaultHouseplants(T0);
    const id = initial.plants[0].id;
    const dur = HOUSEPLANT_SPECIES.monstera.growthDurationMs;
    const watered = waterPlant(initial, id, T0 + dur);
    assert.ok(watered);
    const cut = takeCutting(watered, id, T0 + dur);
    assert.ok(cut);
    const entered = submitPlantShowEntry(cut.state, id, T0 + dur);
    assert.ok(entered);
    const state = entered.state;

    const progress = journalProgress(state);
    assert.equal(progress.speciesFound, 1);
    assert.equal(progress.speciesTotal, 6);
    assert.equal(progress.raresFound, 1);
    assert.equal(progress.raresTotal, 6);
    assert.equal(progress.propagatedCount, 1);
    assert.equal(progress.showCount, 1);

    const milestones = houseplantMilestones(state);
    assert.ok(milestones.some((m) => m.id === "houseplant:species:monstera"));
    assert.ok(milestones.some((m) => m.id === "houseplant:rare:monstera"));
    assert.ok(milestones.some((m) => m.id === "houseplant:prop:monstera"));
    assert.ok(milestones.some((m) => m.id === "houseplant:show:first"));
    assert.ok(milestones.every((m) => m.ladder === "hustle" && m.xp > 0));
  });

  it("exposes pot and light catalogs with labels", () => {
    assert.ok(Object.keys(HOUSEPLANT_POTS).length === 4);
    assert.ok(Object.keys(HOUSEPLANT_LIGHTS).length === 3);
  });

  it("rejects acquiring beyond shelf cap", () => {
    let state: HouseplantSave = createDefaultHouseplants(T0);
    for (let i = 1; i < MAX_SHELF_PLANTS; i++) {
      const added = acquirePlant(
        state,
        "pothos",
        "terracotta",
        "shade",
        T0 + i,
      );
      assert.ok(added);
      state = added.state;
    }
    assert.equal(
      acquirePlant(state, "pothos", "terracotta", "shade", T0 + 99),
      null,
    );
  });
});

describe("houseplant persistence and trust boundaries", () => {
  it("banks growth without moving the watering timestamp backwards", () => {
    const initial = createDefaultHouseplants(T0);
    const watered = waterPlant(initial, "starter-monstera", T0 + 30000);
    assert.ok(watered);
    const backwards = waterPlant(watered, "starter-monstera", T0 + 10000);
    assert.ok(backwards);
    assert.equal(backwards.plants[0].wateredAt, T0 + 30000);
    assert.equal(
      plantGrowth(backwards.plants[0], T0 + 30000).progress,
      plantGrowth(watered.plants[0], T0 + 30000).progress,
    );
  });
  it("bounds show data, keeps legitimate long propagation chains and drops overflows", () => {
    let state = createDefaultHouseplants(T0);
    for (let i = 0; i < 5; i++) {
      const parent = state.plants.at(-1);
      assert.ok(parent);
      const cut = takeCutting(state, parent.id, T0 + (i + 1) * 200000);
      assert.ok(cut);
      const potted = potCutting(
        cut.state,
        cut.cuttingId,
        "terracotta",
        "bright",
        T0 + (i + 1) * 200000,
      );
      assert.ok(potted);
      state = cleanHouseplants(potted);
      assert.equal(state.plants.length, i + 2);
    }
    const shows = Array.from({ length: 30 }, (_, i) => ({
      plantId: `show-${i}`,
      species: "monstera",
      pot: "glass",
      score: 60,
      enteredAt: T0,
    }));
    const cleaned = cleanHouseplants({
      ...state,
      showEntries: [{ ...shows[0], plantId: "x".repeat(200) }, ...shows],
    });
    assert.equal(cleaned.showEntries.length, MAX_SHELF_PLANTS);
    assert.equal(cleaned.showEntries[0].plantId, "show-0");
  });
});

it("covers invalid timing, bounded receipts, and propagation refusal paths", () => {
  const initial = createDefaultHouseplants(0);
  assert.equal(initial.plants[0].plantedAt, 1);
  const plant = {
    ...initial.plants[0],
    plantedAt: -1,
    wateredAt: NaN,
    waterings: 0,
    growthMs: 0,
  };
  const cutting = {
    id: "cut-one",
    species: "philodendron" as const,
    pot: "glass" as const,
    light: "bright" as const,
    parentRare: false,
    createdAt: 0,
  };
  const cleaned = cleanHouseplants({
    ...initial,
    plants: [plant],
    cuttings: [cutting],
    journal: { monstera: { discovered: true, timesGrown: 0 } },
    propagationReceipts: Array.from({ length: 60 }, (_, i) => `r-${i}`),
    showEntries: [
      {
        plantId: "p",
        species: "monstera",
        pot: "glass",
        score: 1000,
        enteredAt: 0,
      },
    ],
  });
  assert.equal(cleaned.plants[0].plantedAt, 1);
  assert.equal(cleaned.plants[0].wateredAt, 1);
  assert.equal(cleaned.cuttings[0].createdAt, 1);
  assert.equal(cleaned.journal.monstera?.timesGrown, 1);
  assert.equal(cleaned.propagationReceipts.length, 48);
  assert.equal(cleaned.showEntries[0].score, 100);
  assert.equal(cleaned.showEntries[0].enteredAt, 1);
  const fullCuts = {
    ...initial,
    cuttings: Array.from({ length: MAX_CUTTINGS }, (_, i) => ({
      ...cutting,
      id: `c-${i}`,
    })),
  };
  assert.equal(takeCutting(fullCuts, "starter-monstera", T0), null);
  const fullPlants = {
    ...initial,
    plants: Array.from({ length: MAX_SHELF_PLANTS }, (_, i) => ({
      ...initial.plants[0],
      id: `p-${i}`,
    })),
    cuttings: [cutting],
  };
  assert.equal(potCutting(fullPlants, cutting.id, "glass", "bright", T0), null);
  const duplicate = {
    ...initial,
    plants: [...initial.plants, { ...initial.plants[0], id: "prop-cut-one" }],
    cuttings: [cutting],
  };
  assert.equal(potCutting(duplicate, cutting.id, "glass", "bright", T0), null);
  const longCutting = { ...cutting, id: "c".repeat(144) };
  const potted = potCutting(
    { ...initial, cuttings: [longCutting] },
    longCutting.id,
    "glass",
    "bright",
    T0,
  );
  assert.ok(potted);
  assert.ok(potted.plants[1].id.length <= 128);
  assert.ok(potted.plants[1].rare);
  assert.equal(potted.journal.philodendron?.rareDiscovered, true);
  const entered = submitPlantShowEntry(
    potted,
    potted.plants[1].id,
    T0 + 200000,
  );
  assert.ok(entered);
  assert.equal(entered.entry.score, 100);
  assert.equal(evaluateRareVariant(potted.plants[1], 0), true);
  assert.equal(
    evaluateRareVariant(
      {
        ...initial.plants[0],
        species: "calathea",
        pot: "glass",
        light: "filtered",
      },
      2,
    ),
    true,
  );
  assert.ok(changePlantPot(potted, "starter-monstera", "glass"));
  assert.ok(changePlantLight(potted, "starter-monstera", "filtered"));
  const exchanged = exchangeCutting(
    { ...initial, cuttings: [cutting, { ...cutting, id: "second" }] },
    cutting.id,
    "pothos",
    T0,
  );
  assert.ok(exchanged);
  assert.equal(exchanged.cuttings[1].id, "second");
  assert.equal(
    submitPlantShowEntry(
      {
        ...potted,
        showEntries: Array.from({ length: MAX_SHELF_PLANTS }, (_, i) => ({
          ...entered.entry,
          plantId: `p-${i}`,
        })),
      },
      potted.plants[0].id,
      T0 + 200000,
    ),
    null,
  );
});
