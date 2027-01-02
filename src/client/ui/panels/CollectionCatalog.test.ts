// Catalog UI tests: category and missing-item filters, goal claim callbacks,
// account completion presentation, and the Collections host's new page.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { createDefaultSave } from "../../../game/save.ts";
import { RECORD_IDS } from "../../../game/economy/records.ts";
import { PHOTO_ASSIGNMENTS } from "../../../game/photo/photoAssignments.ts";
import { adopt } from "../../../game/venues/outdoors/pet.ts";
import { CRAFT_IDS } from "../../../game/hobbies/crafting.ts";
import { RECIPE_IDS } from "../../../game/hobbies/cooking.ts";
import {
  ALBUM_PLACES,
  CLOSET_SETS,
} from "../../../game/economy/collections.ts";

type Catalog = typeof import("./CollectionCatalog.tsx").CollectionCatalog;
type Host = typeof import("./Collections.tsx").Collections;

describe("Collection catalog", () => {
  let restoreDom: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let renderStatic: typeof import("react-dom/server").renderToStaticMarkup;
  let CollectionCatalog: Catalog;
  let Collections: Host;
  let snaps: typeof import("../../albumSnaps.ts").snaps;
  let collectionsBook: typeof import("../state/collectionsBook.ts").collectionsBook;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    renderStatic = (await import("react-dom/server")).renderToStaticMarkup;
    ({ CollectionCatalog } = await import("./CollectionCatalog.tsx"));
    ({ Collections } = await import("./Collections.tsx"));
    ({ snaps } = await import("../../albumSnaps.ts"));
    ({ collectionsBook } = await import("../state/collectionsBook.ts"));
  });

  afterEach(() => rtl.cleanup());
  after(() => restoreDom());

  function collectionState() {
    return {
      ...structuredClone(createDefaultSave("Catalog")),
      records: [...RECORD_IDS],
      wardrobe: [...CLOSET_SETS[0].items],
    };
  }

  test("guests see progress, inspect a category, filter missing items and claim eligible goals", () => {
    const state = collectionState();
    const closetClaims: string[] = [];
    const hobbyClaims: string[] = [];
    const props = {
      state,
      claimed: [],
      guestRewards: true,
      onClaim: (id: string) => closetClaims.push(id),
      onHobbyClaim: (id: string) => hobbyClaims.push(id),
    };
    const view = rtl.render(h(CollectionCatalog, props));
    const goals = rtl.within(
      view.getByRole("list", { name: "Collection goals" }),
    );
    const closet = goals.getByText("Y2K princess").closest("li");
    const records = goals.getByText("Record collection").closest("li");
    const craft = goals.getByText("Craft collection").closest("li");
    assert.ok(closet && records && craft);
    rtl.fireEvent.click(
      rtl.within(closet).getByRole("button", { name: "Claim" }),
    );
    rtl.fireEvent.click(
      rtl.within(records).getByRole("button", { name: "Claim" }),
    );
    assert.deepEqual(closetClaims, [CLOSET_SETS[0].id]);
    assert.deepEqual(hobbyClaims, ["record-collection"]);
    assert.ok(
      rtl
        .within(craft)
        .getByRole("button", { name: "Keep collecting" })
        .hasAttribute("disabled"),
    );

    rtl.fireEvent.click(view.getByRole("button", { name: "Browse Records" }));
    assert.ok(
      view.getByText(`${RECORD_IDS.length} / ${RECORD_IDS.length} discovered`),
    );
    const record = rtl.within(
      view.getByRole("list", { name: "Records catalog" }),
    );
    assert.ok(record.getByText("Savanna Nightclub"));
    assert.ok(record.getAllByText("Owned").length === RECORD_IDS.length);
    assert.ok(record.getAllByText(/Vinyl Vault/).length > 0);
    rtl.fireEvent.click(
      view.getByRole("checkbox", { name: "Missing items only" }),
    );
    assert.ok(view.getByText("Nothing missing in this category."));
    rtl.fireEvent.click(view.getByRole("button", { name: "Browse Recipes" }));
    assert.ok(
      rtl
        .within(view.getByRole("list", { name: "Recipes catalog" }))
        .getAllByText("Undiscovered").length > 0,
    );

    view.rerender(
      h(CollectionCatalog, { ...props, claimed: ["record-collection"] }),
    );
    assert.ok(rtl.within(records).getByText("Claimed ★"));
    assert.equal(rtl.within(records).queryByRole("button"), null);
  });

  test("account holders see personal completion badges without local coin claims", () => {
    const view = rtl.render(
      h(CollectionCatalog, {
        state: collectionState(),
        claimed: [CLOSET_SETS[0].id],
        guestRewards: false,
        onClaim: () => {},
        onHobbyClaim: () =>
          assert.fail("account reward must not be claimed locally"),
      }),
    );
    const goals = rtl.within(
      view.getByRole("list", { name: "Collection goals" }),
    );
    const records = goals.getByText("Record collection").closest("li");
    const recipes = goals.getByText("Recipe collection").closest("li");
    assert.ok(records && recipes);
    assert.ok(rtl.within(records).getByText("Completed ★"));
    assert.equal(rtl.within(records).queryByRole("button"), null);
    assert.doesNotMatch(records.textContent ?? "", /coins/);
    assert.ok(rtl.within(recipes).getByText("Keep collecting"));
    assert.equal(rtl.within(recipes).queryByRole("button"), null);
    assert.ok(goals.getByText("Claimed ★"));
  });

  test("the Collections host renders its new Catalog page and preserves the Album page", () => {
    const state = collectionState();
    state.restoration = { stage: "finished", finish: "walnut" };
    state.cabinetRestoration = { stage: "finished", finish: "natural" };
    const props = {
      ...state,
      claimed: state.sets,
      photoAssignments: state.photoAssignments ?? [],
      restoration: state.restoration,
      cabinetRestoration: state.cabinetRestoration,
      guestPhotoRewards: true,
      onClaim: () => {},
      onHobbyClaim: () => {},
    };
    // Static rendering exercises the real store and host projection without
    // leaving the album's cross-tab storage listener attached to a test DOM.
    const original = collectionsBook.get();
    try {
      collectionsBook.set({ open: false, tab: "Catalog" });
      assert.equal(renderStatic(h(Collections, props)), "");
      collectionsBook.set({ open: true, tab: "Catalog" });
      const catalog = renderStatic(h(Collections, props));
      assert.match(catalog, /Discovery catalog/);
      assert.match(catalog, /Record collection/);
      assert.match(catalog, /Antique collection/);
      assert.match(catalog, /2\/2/);
      assert.match(
        renderStatic(
          h(Collections, {
            ...props,
            restoration: undefined,
            cabinetRestoration: undefined,
          }),
        ),
        /0\/2/,
      );
      collectionsBook.set({ tab: "Album" });
      assert.match(renderStatic(h(Collections, props)), /Places ·/);
    } finally {
      collectionsBook.set(original);
    }
  });

  test("preexisting journal pages retain their saved progress after the catalog is added", () => {
    const state = collectionState();
    state.visited = [...ALBUM_PLACES];
    state.photoAssignments = [PHOTO_ASSIGNMENTS[0].id];
    state.crafts.records[CRAFT_IDS[0]] = { crafted: 5, owned: 2, best: 95 };
    state.cooking.records[RECIPE_IDS[0]] = { completed: 5, best: 100 };
    state.pet = adopt("cat", "Mango", 0);
    state.finds = ["downtown-1"];
    state.fishJournal = { boardwalk: { Pompano: 2.1 } };
    state.bests = { bowling: 300 };
    state.farm.mastery.carrot = { harvests: 3, rare: 1 };
    const props = {
      ...state,
      claimed: [CLOSET_SETS[0].id],
      photoAssignments: state.photoAssignments,
      restoration: undefined,
      cabinetRestoration: undefined,
      guestPhotoRewards: false,
      onClaim: () => {},
      onHobbyClaim: () => {},
    };
    const original = collectionsBook.get();
    const originalSnaps = snaps.get();
    try {
      snaps.set({
        list: [
          {
            src: "data:image/png;base64,AA",
            place: "Apartment",
            at: 1,
            framed: true,
          },
          { src: "data:image/png;base64,AA", place: "Marina", at: 2 },
        ],
      });
      const pages = [
        ["Album", /You've been everywhere!|You&#x27;ve been everywhere!/],
        ["City finds", /Found/],
        ["Crafts", /Mastered/],
        ["Recipes", /Mastered/],
        ["Pets", /Mango/],
        ["Sets", /Claimed/],
        ["Crops", /Sunny Acres Farm/],
        ["Fishing", /Best 2.1/],
        ["Stickers", /grade S/],
      ] as const;
      for (const [tab, evidence] of pages) {
        collectionsBook.set({ open: true, tab });
        assert.match(renderStatic(h(Collections, props)), evidence, tab);
      }
      collectionsBook.set({ tab: "Album" });
      assert.match(
        renderStatic(h(Collections, props)),
        /Frame snapshot at Apartment/,
      );
      collectionsBook.set({ tab: "Pets" });
      assert.match(
        renderStatic(h(Collections, { ...props, pet: null })),
        /Adopt a pet/,
      );
    } finally {
      snaps.set(originalSnaps);
      collectionsBook.set(original);
    }
  });
});
