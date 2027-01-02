// Bakery workshop interaction tests: normal controls, real preview, ingredient
// gates, timing, cancellation and the existing recipe receipt acknowledgement.
import assert from "node:assert/strict";
import { before, after, afterEach, describe, mock, test } from "node:test";
import { installDom } from "../../../../test-dom.ts";
import { createDefaultSave } from "../../../../../game/save.ts";
import {
  finishRecipe,
  type CookingRun,
} from "../../../../../game/hobbies/cooking.ts";
import {
  CAKE_ORDERS,
  timingWindow,
} from "../../../../../game/hobbies/cakeBaking.ts";
import { describeCake } from "../../../../../game/hobbies/cakeDesign.ts";

describe("BakeryCakePanel", () => {
  let restore: () => void;
  let h: typeof import("react").createElement;
  let rtl: typeof import("@testing-library/react");
  let Records: typeof import("../../../../ui/panels/RecipeRecords.tsx").RecipeRecords;
  let Panel: typeof import("./BakeryCakePanel.tsx").BakeryCakePanel;
  before(async () => {
    restore = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    Panel = (await import("./BakeryCakePanel.tsx")).BakeryCakePanel;
    Records = (await import("../../../../ui/panels/RecipeRecords.tsx"))
      .RecipeRecords;
  });
  after(() => restore());
  afterEach(() => {
    rtl.cleanup();
    mock.timers.reset();
  });

  test("a berry commission can be timed, decorated, submitted and confirmed only once", () => {
    mock.timers.enable({ apis: ["Date"], now: 1000 });
    const save = structuredClone(createDefaultSave("Mango"));
    save.garden.produce.strawberry = 2;
    const onCook = mock.fn((_run: CookingRun) => undefined);
    const view = rtl.render(h(Panel, { save, onCook }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Cake workshop" }));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Carrot spice layer cake" }),
    );
    assert.ok(
      view
        .getByRole("button", { name: "Start commission" })
        .hasAttribute("disabled"),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Strawberry celebration cake" }),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Start commission" }));
    mock.timers.setTime(Date.now() + timingWindow("mix").min);
    rtl.fireEvent.click(view.getByRole("button", { name: "Stop mixing" }));
    mock.timers.setTime(Date.now() + timingWindow("bake").min);
    rtl.fireEvent.click(view.getByRole("button", { name: "Take out cake" }));
    const design = CAKE_ORDERS["cake-berry"].design;
    for (const [key, value] of Object.entries(design))
      rtl.fireEvent.change(view.getByLabelText(key), { target: { value } });
    assert.ok(view.getByRole("img", { name: describeCake(design) }));
    assert.match(view.getByRole("status").textContent ?? "", /5\/5/);
    rtl.fireEvent.click(view.getByRole("button", { name: "Finish cake" }));
    const run = onCook.mock.calls[0]?.arguments[0];
    assert.ok(run);
    assert.equal(run.score, 100);
    assert.equal(onCook.mock.callCount(), 1);
    assert.match(
      view.getByRole("status", { name: "Cake result" }).textContent ?? "",
      /Waiting for recipe receipt/,
    );
    const pending = finishRecipe(save, { ...run, accountPending: true });
    view.rerender(h(Panel, { save: pending, onCook }));
    assert.match(
      view.getByRole("status", { name: "Cake result" }).textContent ?? "",
      /Waiting for account confirmation/,
    );
    const accepted = finishRecipe(save, run);
    view.rerender(h(Panel, { save: accepted, onCook }));
    assert.match(
      view.getByRole("status", { name: "Cake result" }).textContent ?? "",
      /Commission fulfilled. Recipe recorded/,
    );
    assert.match(
      view.getByRole("list", { name: "Cake recipe mastery" }).textContent ?? "",
      /1 baked/,
    );
    assert.equal(onCook.mock.callCount(), 1);
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Choose another commission" }),
    );
    assert.ok(
      view
        .getByRole("button", { name: "Start commission" })
        .hasAttribute("disabled"),
    );
  });

  test("cancelling or switching profiles cannot spend a cake run", () => {
    const save = structuredClone(createDefaultSave("Mango"));
    save.garden.produce.strawberry = 2;
    const onCook = mock.fn((_run: CookingRun) => undefined);
    const view = rtl.render(h(Panel, { save, onCook }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Cake workshop" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Start commission" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Cancel cake" }));
    assert.equal(onCook.mock.callCount(), 0);
    rtl.fireEvent.click(view.getByRole("button", { name: "Start commission" }));
    view.rerender(
      h(Panel, {
        save: { ...save, name: "Other", profileId: "different" },
        onCook,
      }),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Stop mixing" }));
    assert.ok(view.getByRole("button", { name: "Start commission" }));
    assert.equal(onCook.mock.callCount(), 0);
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Close cake workshop" }),
    );
    assert.ok(view.getByRole("button", { name: "Cake workshop" }));
  });
  test("a stale pantry cannot commit, and changing a preset changes the preview", () => {
    mock.timers.enable({ apis: ["Date"], now: 1000 });
    const save = structuredClone(createDefaultSave("Mango"));
    save.farm.groceries.carrot = 2;
    save.farm.groceries.wheat = 1;
    const onCook = mock.fn((_run: CookingRun) => undefined);
    const view = rtl.render(h(Panel, { save, onCook }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Cake workshop" }));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Carrot spice layer cake" }),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Start commission" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Stop mixing" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Take out cake" }));
    const design = CAKE_ORDERS["cake-carrot"].design;
    for (const [key, value] of Object.entries(design))
      rtl.fireEvent.change(view.getByLabelText(key), { target: { value } });
    assert.ok(view.getByRole("img", { name: describeCake(design) }));
    const spent = structuredClone(save);
    spent.farm.groceries.carrot = 0;
    view.rerender(h(Panel, { save: spent, onCook }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Finish cake" }));
    assert.match(
      view.getByRole("alert").textContent ?? "",
      /pantry or cooking record changed/,
    );
    assert.equal(onCook.mock.callCount(), 0);
    rtl.fireEvent.click(view.getByRole("button", { name: "Cancel cake" }));
    assert.ok(
      view
        .getByRole("button", { name: "Start commission" })
        .hasAttribute("disabled"),
    );
  });
  test("a mistimed unmatched cake records the attempt with honest feedback", () => {
    const save = structuredClone(createDefaultSave("Mango"));
    save.garden.produce.strawberry = 2;
    const onCook = mock.fn((_run: CookingRun) => undefined);
    const view = rtl.render(h(Panel, { save, onCook }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Cake workshop" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Start commission" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Stop mixing" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Take out cake" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Finish cake" }));
    const run = onCook.mock.calls[0]?.arguments[0];
    assert.ok(run);
    assert.equal(run.score, 0);
    view.rerender(h(Panel, { save: finishRecipe(save, run), onCook }));
    assert.match(
      view.getByRole("status", { name: "Cake result" }).textContent ?? "",
      /Try for a closer match/,
    );
  });
  test("the recipe book exposes the bakery location and recorded safe cake design", () => {
    const save = structuredClone(createDefaultSave("Mango"));
    save.garden.produce.strawberry = 2;
    const design = CAKE_ORDERS["cake-berry"].design;
    const cooked = finishRecipe(save, {
      id: "cake-record",
      recipe: "cake-berry",
      score: 100,
      step: 4,
      sequence: 0,
      design,
    });
    const view = rtl.render(h(Records, { cooking: cooked.cooking }));
    const rows = view.getAllByRole("listitem");
    const berry = rows.find((item) =>
      item.textContent?.includes("Strawberry celebration cake"),
    );
    assert.ok(berry);
    assert.match(berry.textContent ?? "", /Best 100%/);
    assert.match(berry.textContent ?? "", /Purple Pandesal Bakery/);
    assert.match(berry.textContent ?? "", /heart · two layers/);
    const mastered = {
      ...cooked.cooking,
      records: {
        ...cooked.cooking.records,
        "cake-berry": { completed: 5, best: 100 },
      },
    };
    view.rerender(h(Records, { cooking: mastered }));
    assert.match(
      view.getByRole("list", { name: "Recipe mastery" }).textContent ?? "",
      /Mastered/,
    );
  });
  test("loading account and full receipt history block starting, and timing cues track the window", async () => {
    const { account } = await import("../../../../net/account.ts");
    const { HOBBY_HISTORY_LIMIT } =
      await import("../../../../../game/progression/hobbyHistory.ts");
    const before = account.get();
    const save = structuredClone(createDefaultSave("Mango"));
    save.garden.produce.strawberry = 2;
    const onCook = mock.fn((_run: CookingRun) => undefined);
    try {
      account.set({
        me: { id: "mango", name: "Mango", isGuest: false, isAdmin: false },
        cloudReady: false,
      });
      const view = rtl.render(h(Panel, { save, onCook }));
      rtl.fireEvent.click(view.getByRole("button", { name: "Cake workshop" }));
      assert.match(
        view.container.textContent ?? "",
        /Wait for your account save/,
      );
      assert.ok(
        view
          .getByRole("button", { name: "Start commission" })
          .hasAttribute("disabled"),
      );
      account.set({ cloudReady: true });
      const full = structuredClone(save);
      full.cooking.history = Array.from(
        { length: HOBBY_HISTORY_LIMIT },
        (_, i) => ({
          id: `pending-${i}`,
          sequence: i + 1,
          recipe: "cake-berry" as const,
          score: 100,
          design: CAKE_ORDERS["cake-berry"].design,
          accountPending: true as const,
        }),
      );
      view.rerender(h(Panel, { save: full, onCook }));
      assert.match(
        view.container.textContent ?? "",
        /Sync your pending cooking receipts/,
      );
      mock.timers.enable({ apis: ["Date"], now: 1000 });
      view.rerender(h(Panel, { save, onCook }));
      rtl.fireEvent.click(
        view.getByRole("button", { name: "Start commission" }),
      );
      mock.timers.setTime(1000 + timingWindow("mix").min);
      await rtl.waitFor(() =>
        assert.match(
          view.getByRole("status", { name: "Baking timing" }).textContent ?? "",
          /Ready now/,
        ),
      );
      mock.timers.setTime(1000 + timingWindow("mix").max + 1);
      await rtl.waitFor(() =>
        assert.match(
          view.getByRole("status", { name: "Baking timing" }).textContent ?? "",
          /Late/,
        ),
      );
      rtl.fireEvent.click(view.getByRole("button", { name: "Cancel cake" }));
    } finally {
      account.set(before);
    }
  });
});
