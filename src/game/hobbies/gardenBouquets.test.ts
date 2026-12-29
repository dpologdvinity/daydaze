// Garden bouquets use harvested stems, with no shop cost or partial consumption.
import assert from "node:assert/strict";
import { payHobbyMilestones } from "../progression/hobbyRewards.ts";
import test from "node:test";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import {
  arrangeGardenBouquet,
  bouquetDisplaySpot,
  bouquetPairingNote,
  gardenBouquetNeeds,
} from "./gardenBouquets.ts";
import type { Furniture } from "../home/decor.ts";
import type { Bouquet } from "../venues/dining/florist.ts";

const draft: Bouquet = {
  stems: ["sunflower", "rose", "daisy", "basil"],
  wrap: "cream",
  ribbon: "green",
  vaseStyle: "ceramic",
};

test("a garden arrangement consumes each selected harvested stem and survives reload", () => {
  const save = createDefaultSave("Mango");
  save.garden.produce.sunflower = 2;
  save.garden.produce.rose = 2;
  save.garden.produce.daisy = 1;
  save.garden.produce.herb = 1;
  const next = arrangeGardenBouquet(save, draft);
  assert.ok(next);
  assert.equal(next.garden.produce.sunflower, 1);
  assert.equal(next.garden.produce.rose, 1);
  assert.equal(next.garden.produce.daisy, 0);
  assert.equal(next.garden.produce.herb, 0);
  assert.equal(next.coins, save.coins);
  assert.deepEqual(next.bouquet, draft);
  assert.deepEqual(loadSave(serializeSave(next), save.name).bouquet, draft);
  assert.equal(arrangeGardenBouquet(next, draft), null);
});

test("shop-only stems and incomplete drafts cannot consume garden inventory", () => {
  const save = createDefaultSave("Mango");
  assert.equal(
    gardenBouquetNeeds({ ...draft, stems: ["rose", "tulip", "basil"] }),
    null,
  );
  assert.equal(
    arrangeGardenBouquet(save, { ...draft, stems: ["sunflower"] }),
    null,
  );
  assert.equal(arrangeGardenBouquet(save, draft), null);
  assert.equal(save.garden.produce.sunflower, 0);
});

test("all ceramic vase detail files are shipped at the runtime paths", async () => {
  const { existsSync } = await import("node:fs");
  for (const tier of ["low", "medium", "high"])
    assert.ok(
      existsSync(`public/models/city-hobbies/baluster-vase-${tier}.glb`),
    );
});

test("bouquetDisplaySpot prefers the first placed furniture vase and falls back to the sill", () => {
  const sill = [-0.9, 1.14, -2.8] as const;
  assert.deepEqual(bouquetDisplaySpot([], sill), {
    position: sill,
    scale: 0.9,
    inFurnitureVase: false,
  });
  const withoutVase: Furniture[] = [
    { id: "sofa", cell: [1, 2], rotation: 0 },
    { id: "plant", cell: [5, 1], rotation: 0 },
  ];
  assert.deepEqual(bouquetDisplaySpot(withoutVase, sill), {
    position: sill,
    scale: 0.9,
    inFurnitureVase: false,
  });
  const withVases: Furniture[] = [
    { id: "sofa", cell: [1, 2], rotation: 0 },
    { id: "vase", cell: [2, 1], rotation: 1 },
    { id: "vase", cell: [6, 4], rotation: 0 },
  ];
  const placed = bouquetDisplaySpot(withVases, sill);
  assert.equal(placed.inFurnitureVase, true);
  assert.equal(placed.scale, 1);
  assert.deepEqual(placed.position, [-1.5, 0.11, -1.5]);
});

test("bouquetPairingNote names garden stem recipes and nudges partial mixes", () => {
  const withStems = (stems: Bouquet["stems"]): Bouquet => ({ ...draft, stems });
  assert.equal(
    bouquetPairingNote(withStems([])),
    "Mix sunflowers, roses, daisies, and basil for higher harmony.",
  );
  assert.equal(
    bouquetPairingNote(withStems(["rose", "rose"])),
    "Mix sunflowers, roses, daisies, and basil for higher harmony.",
  );
  assert.equal(
    bouquetPairingNote(withStems(["rose", "daisy"])),
    "Pair another bloom or basil leaf for a full garden recipe.",
  );
  assert.equal(
    bouquetPairingNote(withStems(["sunflower", "daisy", "basil"])),
    "Meadow bundle: Bright blooms balanced with fresh basil.",
  );
  assert.equal(
    bouquetPairingNote(withStems(["rose", "daisy", "basil"])),
    "Cottage classic: Soft petals paired with garden greens.",
  );
  assert.equal(
    bouquetPairingNote(withStems(["sunflower", "rose", "daisy"])),
    "Sunlit trio: Warm yellow, pink, and crisp white.",
  );
  assert.equal(
    bouquetPairingNote(withStems(["sunflower", "rose", "basil"])),
    "Warm harvest: Bold blooms softened with green basil.",
  );
  assert.equal(
    bouquetPairingNote(draft),
    "Garden showcase: All four garden stems for peak color harmony.",
  );
});

test("only arranging harvested stems unlocks the one-time bouquet milestone", () => {
  const save = createDefaultSave("Florist");
  save.bouquet = draft;
  assert.equal(payHobbyMilestones(save), save);
  save.garden.produce.rose = 3;
  const arranged = arrangeGardenBouquet(save, {
    ...draft,
    stems: ["rose", "rose", "rose"],
  });
  assert.ok(arranged);
  const reloaded = loadSave(serializeSave(arranged), save.name);
  const paid = payHobbyMilestones(reloaded);
  assert.equal(paid.progression.xp.hustle, 20);
  assert.deepEqual(paid.progression.hobbies, ["garden:bouquet:first"]);
  assert.equal(payHobbyMilestones(paid), paid);
});
