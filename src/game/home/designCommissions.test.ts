// Theme scoring, inventory safety, durable portfolio validation and merging.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanDesignPortfolio,
  designFeedback,
  mergeDesignPortfolios,
  submitDesign,
  type DesignDraft,
} from "./designCommissions.ts";
import { DEFAULT_HOME } from "./home.ts";
import { STARTER_STASH } from "./stash.ts";
import { type Furniture } from "./decor.ts";

const lounge: Furniture[] = [
  { id: "sofa", cell: [0, 0], rotation: 0, variant: 1 },
  { id: "lamp", cell: [4, 0], rotation: 0 },
];
const retreat: Furniture[] = [
  { id: "bed", cell: [0, 0], rotation: 0, variant: 2 },
  { id: "plant", cell: [4, 0], rotation: 0 },
];
const studio: Furniture[] = [
  { id: "table", cell: [0, 0], rotation: 0, variant: 3 },
  { id: "bookshelf", cell: [4, 0], rotation: 0 },
];
const draft: DesignDraft = { id: "lounge", before: [], after: lounge };

test("all three briefs are achievable with starter furniture; feedback identifies missing criteria", () => {
  assert.deepEqual(designFeedback("lounge", []), [false, false, false]);
  assert.deepEqual(designFeedback("lounge", [lounge[0]]), [true, false, true]);
  assert.deepEqual(designFeedback("lounge", lounge), [true, true, true]);
  assert.deepEqual(designFeedback("retreat", retreat), [true, true, true]);
  assert.deepEqual(designFeedback("studio", studio), [true, true, true]);
});
test("submission requires a real change, current baseline, valid placements and owned inventory", () => {
  const first = submitDesign(DEFAULT_HOME, STARTER_STASH, undefined, draft);
  assert.ok(first);
  assert.deepEqual(first.home.furniture, lounge);
  assert.equal(first.home.locked, true);
  assert.deepEqual(first.portfolio.lounge, draft);
  assert.equal(submitDesign(DEFAULT_HOME, {}, undefined, draft), null);
  assert.equal(
    submitDesign(DEFAULT_HOME, STARTER_STASH, undefined, {
      ...draft,
      after: [lounge[0]],
    }),
    null,
  );
  assert.equal(
    submitDesign(DEFAULT_HOME, STARTER_STASH, undefined, {
      ...draft,
      after: [...lounge, lounge[0]],
    }),
    null,
  );
  assert.equal(submitDesign(first.home, STARTER_STASH, undefined, draft), null);
  assert.equal(
    submitDesign(first.home, STARTER_STASH, undefined, {
      ...draft,
      before: lounge,
    }),
    null,
  );
  const second = submitDesign(first.home, STARTER_STASH, first.portfolio, {
    id: "retreat",
    before: lounge,
    after: retreat,
  });
  assert.ok(second);
  const third = submitDesign(second.home, STARTER_STASH, second.portfolio, {
    id: "studio",
    before: retreat,
    after: studio,
  });
  assert.ok(third);
  assert.equal(Object.keys(third.portfolio).length, 3);
});
test("portfolio validation reconstructs bounded layouts and drops invalid or incomplete records", () => {
  assert.equal(cleanDesignPortfolio(null), undefined);
  assert.equal(
    cleanDesignPortfolio({ lounge: { ...draft, after: [] } }),
    undefined,
  );
  assert.equal(
    cleanDesignPortfolio({ lounge: { ...draft, id: "retreat" } }),
    undefined,
  );
  assert.equal(
    cleanDesignPortfolio({ lounge: { ...draft, before: null } }),
    undefined,
  );
  assert.equal(
    cleanDesignPortfolio({ lounge: { ...draft, before: lounge } }),
    undefined,
  );
  assert.equal(
    cleanDesignPortfolio({
      lounge: { ...draft, after: [...lounge, lounge[0]] },
    }),
    undefined,
  );
  assert.deepEqual(cleanDesignPortfolio({ lounge: draft, mystery: draft }), {
    lounge: draft,
  });
  const a = { lounge: draft };
  const b = { retreat: { id: "retreat", before: [], after: retreat } } as const;
  assert.equal(mergeDesignPortfolios(a, undefined), a);
  assert.equal(mergeDesignPortfolios(undefined, undefined), undefined);
  assert.equal(mergeDesignPortfolios(undefined, a), a);
  assert.equal(mergeDesignPortfolios(a, a), a);
  assert.deepEqual(mergeDesignPortfolios(a, b), { ...a, ...b });
});

test("save round trips and same-profile cloud and tab merges retain the accepted work and one-time Fame", async () => {
  const { createDefaultSave, loadSave, serializeSave, adoptStoredSave } =
    await import("../save.ts");
  const { payHobbyMilestones } = await import("../progression/activities.ts");
  const { mergePlayerCloudSave } = await import("../../net/client/saveSync.ts");
  const base = {
    ...createDefaultSave("Design Fan"),
    profileId: "design-profile",
  };
  const accepted = submitDesign(base.home, base.stash, undefined, draft);
  assert.ok(accepted);
  const local = payHobbyMilestones({
    ...base,
    home: accepted.home,
    designPortfolio: accepted.portfolio,
  });
  assert.equal(local.progression.xp.fame, 30);
  assert.equal(payHobbyMilestones(local), local);
  assert.deepEqual(
    loadSave(serializeSave(local), "Design Fan").designPortfolio,
    accepted.portfolio,
  );
  assert.equal(
    loadSave(serializeSave(base), "Design Fan").designPortfolio,
    undefined,
  );
  assert.deepEqual(
    adoptStoredSave(base, serializeSave(local), "Design Fan")?.designPortfolio,
    accepted.portfolio,
  );
  assert.deepEqual(
    mergePlayerCloudSave(base, local, base).save.designPortfolio,
    accepted.portfolio,
  );
  assert.deepEqual(
    adoptStoredSave(local, serializeSave(base), "Design Fan")?.designPortfolio,
    accepted.portfolio,
  );
  const other = { ...base, profileId: "another-profile" };
  assert.equal(
    mergePlayerCloudSave(base, local, other).save.designPortfolio,
    undefined,
  );
});
