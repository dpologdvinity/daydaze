// Perfumery: botanical blends, recipe discovery, balance stars, bounded bottle
// choices, equipping, commissions, save cleaning and same-profile merging.
import test from "node:test";
import assert from "node:assert/strict";
import {
  BALANCES,
  BOTTLE_COLORS,
  BOTTLE_SHAPES,
  COMMISSIONS,
  MASTER_BREWS,
  MAX_BREWS,
  NAME_FIRST,
  NAME_SECOND,
  RECIPES,
  RECIPE_IDS,
  balanceStars,
  bottleName,
  brewFragrance as brew,
  cleanPerfumery,
  commissionReady,
  equipFragrance,
  fulfillCommission,
  hintFor,
  masteryLevel,
  themesOf,
  mergePerfumerySave,
  missingPerfumeryRuns,
  recipeFor,
  restyleBottle,
  type BrewRequest,
  type PerfumeryJournal,
  type RecipeId,
} from "./perfumery.ts";

let brewNumber = 0;
const brewFragrance = <T extends Parameters<typeof brew>[0]>(
  save: T,
  request: unknown,
  id = `test-brew-${++brewNumber}`,
) => brew(save, request, id);
import { GARDEN_CROP_IDS } from "../venues/outdoors/garden.ts";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import { payHobbyMilestones } from "../progression/hobbyRewards.ts";
import {
  earnedHobbyMilestones,
  mergeHobbyRecords,
  mergeHobbyUpload,
  rebaseHobbyMaterials,
} from "../progression/hobbyMilestones.ts";

const pick = (id: RecipeId): BrewRequest => ({
  notes: [...RECIPES[id].notes],
  balance: RECIPES[id].balance,
  color: BOTTLE_COLORS[0].id,
  first: 0,
  second: 0,
});

/** A save whose garden holds plenty of every crop. */
function stocked() {
  const save = createDefaultSave("Mango Fan");
  for (const crop of GARDEN_CROP_IDS) save.garden.produce[crop] = 30;
  return save;
}

test("there are eight distinct recipes with distinct notes and bottle shapes", () => {
  assert.equal(RECIPE_IDS.length, 8);
  const combos = new Set(RECIPE_IDS.map((id) => RECIPES[id].notes.join("/")));
  assert.equal(combos.size, 8);
  const shapes = new Set(RECIPE_IDS.map((id) => RECIPES[id].shape));
  assert.equal(shapes.size, 8);
  for (const id of RECIPE_IDS) {
    assert.ok(BOTTLE_SHAPES.includes(RECIPES[id].shape));
    assert.ok(RECIPES[id].name.length > 3);
    assert.ok(BALANCES.includes(RECIPES[id].balance));
    assert.ok(RECIPES[id].themes.length >= 1);
  }
  assert.ok(BOTTLE_COLORS.length >= 8);
  assert.equal(
    new Set(BOTTLE_COLORS.map((c) => c.hex)).size,
    BOTTLE_COLORS.length,
  );
});

test("every commission can be met by some recipe", () => {
  for (const c of COMMISSIONS) {
    assert.ok(
      RECIPE_IDS.some((id) => themesOf(id).includes(c.theme)),
      c.id,
    );
    assert.ok(c.minStars >= 1 && c.minStars <= 3);
    assert.ok(c.ask.length > 20);
  }
});

test("recipeFor matches slots exactly and rejects junk", () => {
  const id = RECIPE_IDS[0];
  assert.equal(recipeFor(RECIPES[id].notes), id);
  const [a, b, c] = RECIPES[id].notes;
  assert.equal(recipeFor([b, a, c]) === id, false);
  assert.equal(recipeFor([a, b]), null);
  assert.equal(recipeFor([a, b, "dragonfruit"]), null);
  assert.equal(recipeFor("rose"), null);
});

test("balanceStars gives 3, 2 or 1 by distance from the ideal", () => {
  assert.equal(balanceStars("even", "even"), 3);
  assert.equal(balanceStars("light", "even"), 2);
  assert.equal(balanceStars("deep", "even"), 2);
  assert.equal(balanceStars("light", "deep"), 1);
  assert.equal(balanceStars("deep", "light"), 1);
});

test("a perfect first brew discovers, collects and consumes one of each note", () => {
  const save = stocked();
  const id = RECIPE_IDS[0];
  const r = brewFragrance(save, pick(id));
  assert.ok(r.ok);
  assert.equal(r.recipe, id);
  assert.equal(r.stars, 3);
  assert.equal(r.discovered, true);
  const entry = r.save.perfumery?.recipes[id];
  assert.deepEqual(entry, {
    brews: 1,
    stars: 3,
    color: BOTTLE_COLORS[0].id,
    first: 0,
    second: 0,
  });
  for (const crop of RECIPES[id].notes) {
    assert.equal(r.save.garden.produce[crop], 29);
  }
  // the input save is untouched
  assert.equal(save.garden.produce[RECIPES[id].notes[0]], 30);
  assert.equal(save.perfumery, undefined);
});

test("a blend repeating one crop in every slot is only a test sniff", () => {
  const save = stocked();
  const twin: BrewRequest = {
    ...pick(RECIPE_IDS[0]),
    notes: ["rose", "rose", "rose"],
  };
  const r = brewFragrance(save, twin);
  assert.ok(!r.ok && r.reason === "unknown");
  assert.equal(save.garden.produce.rose, 30);
});

test("an off balance still brews but earns fewer stars, and stars only rise", () => {
  const id = RECIPE_IDS[0];
  const ideal = RECIPES[id].balance;
  const off = BALANCES.find((b) => balanceStars(b, ideal) === 1);
  assert.ok(off);
  const first = brewFragrance(stocked(), { ...pick(id), balance: off });
  assert.ok(first.ok);
  assert.equal(first.stars, 1);
  const better = brewFragrance(first.save, pick(id));
  assert.ok(better.ok);
  assert.equal(better.stars, 3);
  assert.equal(better.discovered, false);
  assert.equal(better.improved, true);
  const worse = brewFragrance(better.save, { ...pick(id), balance: off });
  assert.ok(worse.ok);
  assert.equal(worse.improved, false);
  assert.equal(worse.save.perfumery?.recipes[id]?.stars, 3);
  assert.equal(worse.save.perfumery?.recipes[id]?.brews, 3);
});

test("an unknown blend consumes nothing and reports how near it is", () => {
  const save = stocked();
  const [top, heart] = RECIPES[RECIPE_IDS[0]].notes;
  const miss = brewFragrance(save, {
    ...pick(RECIPE_IDS[0]),
    notes: [top, heart, "pepper"],
  });
  assert.equal(miss.ok, false);
  assert.ok(!miss.ok && miss.reason === "unknown");
  assert.ok(!miss.ok && (miss.near ?? 0) >= 2);
  const far = brewFragrance(save, {
    ...pick(RECIPE_IDS[0]),
    notes: ["pepper", "pepper", "pepper"],
  });
  assert.ok(!far.ok && far.reason === "unknown");
});

test("a short garden refuses without consuming", () => {
  const save = stocked();
  const id = RECIPE_IDS[0];
  const [, heart] = RECIPES[id].notes;
  save.garden.produce[heart] = 0;
  const r = brewFragrance(save, pick(id));
  assert.deepEqual(r, { ok: false, reason: "short", missing: heart });
});

test("invalid requests are refused", () => {
  const save = stocked();
  const good = pick(RECIPE_IDS[0]);
  const bad: unknown[] = [
    null,
    "x",
    { ...good, balance: "loud" },
    { ...good, color: "neon-lime" },
    { ...good, first: -1 },
    { ...good, first: NAME_FIRST.length },
    { ...good, second: 1.5 },
    { ...good, second: NAME_SECOND.length },
    { ...good, notes: "rose" },
    { ...good, notes: [1, 2, 3] },
  ];
  for (const request of bad) {
    assert.deepEqual(brewFragrance(save, request), {
      ok: false,
      reason: "invalid",
    });
  }
});

test("mastery caps brews and then refuses to waste produce", () => {
  const id = RECIPE_IDS[1];
  let save = stocked();
  for (let i = 0; i < MAX_BREWS; i++) {
    const r = brewFragrance(save, pick(id));
    assert.ok(r.ok);
    save = r.save;
  }
  assert.equal(save.perfumery?.recipes[id]?.brews, MAX_BREWS);
  const after = brewFragrance(save, pick(id));
  assert.deepEqual(after, { ok: false, reason: "mastered" });
  assert.equal(masteryLevel(0), 0);
  assert.equal(masteryLevel(1), 1);
  assert.equal(masteryLevel(3), 2);
  assert.equal(masteryLevel(MASTER_BREWS), 3);
  assert.equal(masteryLevel(MAX_BREWS), 3);
});

test("bottleName builds a safe preset label and rejects bad indices", () => {
  assert.equal(bottleName(0, 0), `${NAME_FIRST[0]} ${NAME_SECOND[0]}`);
  assert.equal(bottleName(-1, 0), null);
  assert.equal(bottleName(0, 99), null);
  assert.equal(bottleName(0.5, 0), null);
});

test("restyle changes only a collected bottle, free of cost", () => {
  const save = stocked();
  const id = RECIPE_IDS[2];
  assert.equal(restyleBottle(save, id, BOTTLE_COLORS[1].id, 1, 2), null);
  const brewed = brewFragrance(save, pick(id));
  assert.ok(brewed.ok);
  const styled = restyleBottle(brewed.save, id, BOTTLE_COLORS[1].id, 1, 2);
  assert.ok(styled);
  assert.deepEqual(styled.perfumery?.recipes[id], {
    brews: 1,
    stars: 3,
    color: BOTTLE_COLORS[1].id,
    first: 1,
    second: 2,
  });
  assert.deepEqual(styled.garden, brewed.save.garden);
  assert.equal(restyleBottle(brewed.save, id, "nope", 1, 2), null);
  assert.equal(
    restyleBottle(brewed.save, id, BOTTLE_COLORS[1].id, 99, 0),
    null,
  );
  assert.equal(
    restyleBottle(brewed.save, "nonsense", BOTTLE_COLORS[1].id, 0, 0),
    null,
  );
});

test("equip needs a collected recipe; null removes; repeated equips are no-ops", () => {
  const id = RECIPE_IDS[3];
  const save = stocked();
  assert.equal(equipFragrance(save, id), null);
  assert.equal(equipFragrance(save, null), save);
  const brewed = brewFragrance(save, pick(id));
  assert.ok(brewed.ok);
  const worn = equipFragrance(brewed.save, id);
  assert.ok(worn);
  assert.equal(worn.perfumery?.equipped, id);
  assert.equal(equipFragrance(worn, id), worn);
  assert.equal(equipFragrance(worn, "nonsense"), null);
  const bare = equipFragrance(worn, null);
  assert.equal(bare?.perfumery?.equipped, null);
});

test("commissions need a matching collected bottle of enough stars, once", () => {
  const commission = COMMISSIONS[0];
  const id = RECIPE_IDS.find((r) => themesOf(r).includes(commission.theme));
  assert.ok(id);
  const save = stocked();
  assert.equal(commissionReady(save.perfumery, commission.id), false);
  assert.equal(fulfillCommission(save, commission.id), null);
  const brewed = brewFragrance(save, pick(id));
  assert.ok(brewed.ok);
  assert.equal(
    commissionReady(brewed.save.perfumery, commission.id),
    brewed.stars >= commission.minStars,
  );
  const done = fulfillCommission(brewed.save, commission.id);
  assert.ok(done);
  assert.deepEqual(done.perfumery?.commissions, [commission.id]);
  assert.equal(fulfillCommission(done, commission.id), null);
  assert.equal(fulfillCommission(brewed.save, "made-up"), null);
});

test("a commission with a too-low star bottle is not ready", () => {
  const commission = COMMISSIONS.find((c) => c.minStars === 3);
  assert.ok(commission);
  const id = RECIPE_IDS.find((r) => themesOf(r).includes(commission.theme));
  assert.ok(id);
  const off = BALANCES.find((b) => b !== RECIPES[id].balance);
  assert.ok(off);
  const brewed = brewFragrance(stocked(), { ...pick(id), balance: off });
  assert.ok(brewed.ok);
  assert.ok(brewed.stars < 3);
  assert.equal(commissionReady(brewed.save.perfumery, commission.id), false);
  assert.equal(fulfillCommission(brewed.save, commission.id), null);
});

test("hintFor reveals only the top note family of an undiscovered recipe", () => {
  const id = RECIPE_IDS[0];
  assert.match(hintFor(id, undefined), /top/i);
  const save = stocked();
  const brewed = brewFragrance(save, pick(id));
  assert.ok(brewed.ok);
  assert.equal(hintFor(id, brewed.save.perfumery), RECIPES[id].note);
});

test("cleanPerfumery drops junk, clamps, and derives commissions from bottles", () => {
  assert.equal(cleanPerfumery(undefined), undefined);
  assert.equal(cleanPerfumery("x"), undefined);
  assert.equal(cleanPerfumery([]), undefined);
  const id = RECIPE_IDS[0];
  const cleaned = cleanPerfumery({
    recipes: {
      [id]: {
        brews: 999,
        stars: 3,
        color: BOTTLE_COLORS[2].id,
        first: 1,
        second: 1,
      },
      [RECIPE_IDS[1]]: {
        brews: 0,
        stars: 3,
        color: BOTTLE_COLORS[0].id,
        first: 0,
        second: 0,
      },
      [RECIPE_IDS[2]]: {
        brews: 2,
        stars: 9,
        color: BOTTLE_COLORS[0].id,
        first: 0,
        second: 0,
      },
      [RECIPE_IDS[3]]: {
        brews: 2,
        stars: 2,
        color: "nope",
        first: 0,
        second: 0,
      },
      [RECIPE_IDS[4]]: {
        brews: 2,
        stars: 2,
        color: BOTTLE_COLORS[0].id,
        first: 200,
        second: 0,
      },
      [RECIPE_IDS[5]]: "garbage",
      fake: {
        brews: 1,
        stars: 1,
        color: BOTTLE_COLORS[0].id,
        first: 0,
        second: 0,
      },
    },
    equipped: RECIPE_IDS[6],
    commissions: [COMMISSIONS[0].id, COMMISSIONS[0].id, "made-up", 7],
  });
  assert.ok(cleaned);
  assert.deepEqual(Object.keys(cleaned.recipes), []);
  assert.equal(cleaned.equipped, null);
  assert.deepEqual(
    cleaned.commissions,
    [COMMISSIONS[0].id].filter((c) => commissionReady(cleaned, c)),
  );
});

test("cleanPerfumery keeps a valid equipped recipe and satisfied commissions", () => {
  const commission = COMMISSIONS[0];
  const id = RECIPE_IDS.find((r) => themesOf(r).includes(commission.theme));
  assert.ok(id);
  const brewed = brewFragrance(stocked(), pick(id));
  assert.ok(brewed.ok);
  const cleaned = cleanPerfumery({
    ...brewed.save.perfumery,
    equipped: id,
    commissions: [commission.id],
  });
  assert.equal(cleaned?.equipped, id);
  assert.deepEqual(cleaned?.commissions, [commission.id]);
  const noFields = cleanPerfumery({});
  assert.deepEqual(noFields, { recipes: {}, equipped: null, commissions: [] });
  const notArrays = cleanPerfumery({ recipes: 4, equipped: 4, commissions: 4 });
  assert.deepEqual(notArrays, { recipes: {}, equipped: null, commissions: [] });
});

test("mergePerfumerySave replays unseen IDs, charges produce and preserves style and wear", () => {
  const id = RECIPE_IDS[0];
  const other = RECIPE_IDS[1];
  const start = stocked();
  const first = brewFragrance(start, pick(id));
  const second = brewFragrance(start, pick(other));
  assert.ok(first.ok && second.ok);
  const styled = restyleBottle(second.save, other, BOTTLE_COLORS[3].id, 2, 2);
  assert.ok(styled);
  const worn = equipFragrance(styled, other);
  assert.ok(worn);
  const merged = mergePerfumerySave(first.save, worn.perfumery);
  assert.equal(merged.perfumery?.recipes[id]?.brews, 1);
  assert.equal(merged.perfumery?.recipes[other]?.brews, 1);
  assert.equal(merged.perfumery?.recipes[other]?.color, BOTTLE_COLORS[3].id);
  assert.equal(merged.perfumery?.equipped, other);
  for (const crop of RECIPES[other].notes)
    assert.equal(
      merged.garden.produce[crop],
      first.save.garden.produce[crop] - 1,
    );
  assert.equal(mergePerfumerySave(merged, worn.perfumery), merged);
  assert.equal(mergePerfumerySave(merged), merged);
  assert.equal(
    missingPerfumeryRuns(first.save.perfumery, merged.perfumery),
    false,
  );
  assert.equal(
    missingPerfumeryRuns(merged.perfumery, first.save.perfumery),
    true,
  );
});

test("milestones pay discovery, mastery and commissions exactly once", () => {
  const commission = COMMISSIONS[0];
  const id = RECIPE_IDS.find((r) => themesOf(r).includes(commission.theme));
  assert.ok(id);
  let save = stocked();
  for (let i = 0; i < MASTER_BREWS; i++) {
    const r = brewFragrance(save, pick(id));
    assert.ok(r.ok);
    save = r.save;
  }
  const done = fulfillCommission(save, commission.id);
  assert.ok(done);
  save = done;
  const ids = earnedHobbyMilestones(save).map((m) => m.id);
  assert.ok(ids.includes(`perfume:recipe:${id}`));
  assert.ok(ids.includes(`perfume:master:${id}`));
  assert.ok(ids.includes(`perfume:commission:${commission.id}`));
  const paid = payHobbyMilestones(save);
  assert.ok(paid.progression.xp.hustle > save.progression.xp.hustle);
  assert.ok(paid.progression.xp.fame > save.progression.xp.fame);
  assert.equal(payHobbyMilestones(paid), paid);
  assert.ok(
    paid.progression.hobbies.includes(`perfume:commission:${commission.id}`),
  );
});

test("a forged commission without a bottle never pays", () => {
  const save = createDefaultSave("Mango Fan");
  save.perfumery = {
    recipes: {},
    equipped: null,
    commissions: [COMMISSIONS[0].id],
  };
  assert.deepEqual(
    earnedHobbyMilestones(save).filter((m) => m.id.startsWith("perfume:")),
    [],
  );
});

test("the journal survives a save round trip and legacy saves load without it", () => {
  const id = RECIPE_IDS[4];
  const r = brewFragrance(stocked(), pick(id));
  assert.ok(r.ok);
  const loaded = loadSave(serializeSave(r.save), "Mango Fan");
  assert.deepEqual(loaded.perfumery, r.save.perfumery);
  // a save written before fragrances existed has no such key
  const legacy = serializeSave(createDefaultSave("Old"));
  assert.equal(legacy.includes("perfumery"), false);
  assert.equal(loadSave(legacy, "Old").perfumery, undefined);
});

test("merging hobby records unions two tabs' fragrance journals", () => {
  const a = brewFragrance(stocked(), pick(RECIPE_IDS[0]));
  const b = brewFragrance(stocked(), pick(RECIPE_IDS[1]));
  assert.ok(a.ok && b.ok);
  const merged = mergeHobbyRecords(a.save, b.save);
  assert.deepEqual(
    Object.keys(merged.perfumery?.recipes ?? {}).sort(),
    [RECIPE_IDS[0], RECIPE_IDS[1]].sort(),
  );
  for (const crop of RECIPES[RECIPE_IDS[1]].notes)
    assert.equal(merged.garden.produce[crop], a.save.garden.produce[crop] - 1);
  assert.equal(mergeHobbyRecords(merged, merged).perfumery, merged.perfumery);
});

test("brew receipts are unique and cannot be replayed for a second debit", () => {
  const id = RECIPE_IDS[0];
  const first = brewFragrance(stocked(), pick(id), "brew-1");
  assert.ok(first.ok);
  assert.equal(first.save.perfumery?.receipts?.[0]?.id, "brew-1");
  assert.deepEqual(brewFragrance(first.save, pick(id), "brew-1"), {
    ok: false,
    reason: "invalid",
  });
  assert.deepEqual(brewFragrance(first.save, pick(id), ""), {
    ok: false,
    reason: "invalid",
  });
});

test("load derives counts and stars from valid distinct receipts, ignoring forged aggregates", () => {
  const id = RECIPE_IDS[0];
  const first = brewFragrance(stocked(), pick(id), "brew-1");
  assert.ok(first.ok);
  const journal = first.save.perfumery;
  assert.ok(journal);
  const forged = cleanPerfumery({
    ...journal,
    receipts: [
      ...(journal.receipts ?? []),
      ...(journal.receipts ?? []),
      { id: "garbage" },
    ],
    recipes: { [id]: { ...journal.recipes[id], brews: 9, stars: 1 } },
  });
  assert.equal(forged?.recipes[id]?.brews, 1);
  assert.equal(forged?.recipes[id]?.stars, 3);
  assert.deepEqual(cleanPerfumery({ recipes: journal.recipes })?.recipes, {});
});

test("account reconciliation charges concurrent distinct brews and refuses an overdraw", () => {
  const start = stocked();
  const id = RECIPE_IDS[0];
  for (const crop of RECIPES[id].notes) start.garden.produce[crop] = 2;
  const a = brewFragrance(start, pick(id));
  const b = brewFragrance(start, pick(id));
  const c = brewFragrance(start, pick(id));
  assert.ok(a.ok && b.ok && c.ok);
  const first = mergeHobbyUpload(start, a.save, false);
  const second = mergeHobbyUpload(first, b.save, false);
  assert.equal(second.perfumery?.recipes[id]?.brews, 2);
  const rejected = mergeHobbyUpload(second, c.save, false);
  assert.equal(rejected.perfumery?.recipes[id]?.brews, 2);
  for (const crop of RECIPES[id].notes)
    assert.equal(rejected.garden.produce[crop], 0);
  const retry = mergeHobbyUpload(rejected, b.save, false);
  assert.deepEqual(retry.perfumery, rejected.perfumery);
  assert.deepEqual(retry.garden.produce, rejected.garden.produce);
  const reply = rebaseHobbyMaterials(c.save, c.save, rejected);
  assert.deepEqual(reply.perfumery, rejected.perfumery);
  assert.deepEqual(reply.garden.produce, rejected.garden.produce);
});

test("a same-upload harvest funds a brew once and the receipt can survive reload", () => {
  const stored = createDefaultSave("Mango Fan");
  const local = structuredClone(stored);
  const id = RECIPE_IDS[0];
  for (const [plot, crop] of RECIPES[id].notes.entries()) {
    local.garden.produce[crop] = 1;
    local.garden.harvests.push({ plot, crop, plantedAt: 100, yield: 1 });
  }
  const brewed = brewFragrance(local, pick(id));
  assert.ok(brewed.ok);
  const accepted = mergeHobbyUpload(stored, brewed.save, false);
  assert.equal(accepted.perfumery?.recipes[id]?.brews, 1);
  for (const crop of RECIPES[id].notes)
    assert.equal(accepted.garden.produce[crop], 0);
  const loaded = loadSave(serializeSave(accepted), "Mango Fan");
  assert.deepEqual(loaded.perfumery, accepted.perfumery);
  assert.deepEqual(
    mergeHobbyUpload(loaded, brewed.save, true).garden.produce,
    accepted.garden.produce,
  );
});

test("post-upload edits replay without resurrecting a refused brew", () => {
  const stored = stocked();
  const recipe = RECIPE_IDS[0];
  for (const crop of RECIPES[recipe].notes) stored.garden.produce[crop] = 0;
  const local = stocked();
  const refused = brewFragrance(local, pick(recipe));
  assert.ok(refused.ok);
  const accepted = mergeHobbyUpload(stored, refused.save, false);
  assert.equal(accepted.perfumery, undefined);
  const later = brewFragrance(refused.save, pick(RECIPE_IDS[1]));
  assert.ok(later.ok);
  const rebased = rebaseHobbyMaterials(refused.save, later.save, accepted);
  assert.equal(rebased.perfumery?.recipes[recipe], undefined);
  for (const receipt of rebased.perfumery?.receipts ?? [])
    assert.notEqual(receipt.id, refused.save.perfumery?.receipts?.[0]?.id);
});

test("an account keeps the accepted receipt payload when the same ID is forged", () => {
  const id = RECIPE_IDS[0];
  const first = brewFragrance(stocked(), pick(id), "same-id");
  const forged = brewFragrance(stocked(), pick(RECIPE_IDS[1]), "same-id");
  assert.ok(first.ok && forged.ok);
  const merged = mergeHobbyUpload(first.save, forged.save, false);
  assert.equal(merged.perfumery?.recipes[id]?.brews, 1);
  assert.equal(merged.perfumery?.recipes[RECIPE_IDS[1]], undefined);
  assert.deepEqual(merged.garden.produce, first.save.garden.produce);
});

test("receipt cleaning validates payloads, caps each recipe and keeps its best stars", () => {
  const recipe = RECIPE_IDS[0];
  const request = pick(recipe);
  const receipts = Array.from({ length: MAX_BREWS + 2 }, (_, index) => ({
    ...request,
    recipe,
    id: `brew-${index}`,
    balance: index === 0 ? RECIPES[recipe].balance : "deep",
  }));
  const journal = cleanPerfumery({
    receipts: [{ ...receipts[0], balance: "invalid" }, ...receipts],
    recipes: { [recipe]: { color: "invalid", first: -1, second: 1 } },
  });
  assert.equal(journal?.recipes[recipe]?.brews, MAX_BREWS);
  assert.equal(journal?.recipes[recipe]?.stars, 3);
  assert.equal(journal?.receipts?.length, MAX_BREWS);
});

test("empty receipt ledgers cannot acquire an aggregate bottle through merge", () => {
  const save = stocked();
  const journal = cleanPerfumery({
    recipes: { dewdrop: { brews: 9, stars: 3 } },
  });
  assert.equal(mergePerfumerySave(save, journal), save);
  assert.equal(missingPerfumeryRuns(journal), false);
  assert.equal(missingPerfumeryRuns(undefined, journal), false);
});
