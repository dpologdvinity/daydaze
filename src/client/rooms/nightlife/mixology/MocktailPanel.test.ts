// Accessible station interactions, completion receipt, and ordinary held drink.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import {
  DEFAULT_RECIPE,
  type MocktailRecipe,
  type MixologyContest,
} from "../../../../game/hobbies/mocktails.ts";

describe("MocktailPanel", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let Panel: typeof import("./MocktailPanel.tsx").MocktailPanel;
  let food: typeof import("../../../food/store.ts");
  before(async () => {
    food = await import("../../../food/store.ts");
    restore = installDom();
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    Panel = (await import("./MocktailPanel.tsx")).MocktailPanel;
  });
  afterEach(() => {
    rtl.cleanup();
    food.resetFood();
  });
  after(() => restore());

  test("creates a signature, takes a safe drink and recalls a saved recipe", () => {
    const signatures: MocktailRecipe[] = [];
    const view = rtl.render(
      h(Panel, {
        journal: { recipes: [DEFAULT_RECIPE], best: 0 },
        onSignature: (recipe) => signatures.push(recipe),
        onContest: () => {},
      }),
    );
    const click = (name: string) =>
      rtl.fireEvent.click(view.getByRole("button", { name, exact: true }));
    click("Mocktail station");
    click("Mix mocktail");
    assert.ok(
      view
        .getByRole("button", { name: "Save signature" })
        .hasAttribute("disabled"),
    );
    click("berry");
    click("shake");
    click("coupe");
    click("cherry");
    click("Mix mocktail");
    click("Save signature");
    assert.deepEqual(signatures, [
      {
        ...DEFAULT_RECIPE,
        fruit: "berry",
        technique: "shake",
        glass: "coupe",
        garnish: "cherry",
      },
    ]);
    click("Take your mocktail");
    assert.equal(food.getFoodState().held?.kind, "drink");
    assert.equal(food.getFoodState().held?.alcohol, undefined);
    food.eatHeld();
    assert.equal(food.getFoodState().held, null);
    click("Citrus Sparkling Mint · honey · highball · stir");
    click("Mix mocktail");
    assert.ok(view.getByText("Citrus Sparkling Mint · 0.0%"));
    click("Close");
    assert.ok(view.getByRole("button", { name: "Mocktail station" }));
  });

  test("three physical servings complete a timed contest once and allow replay", () => {
    const contests: MixologyContest[] = [];
    const view = rtl.render(
      h(Panel, {
        journal: undefined,
        onSignature: () => {},
        onContest: (run) => contests.push(run),
      }),
    );
    const click = (name: string) =>
      rtl.fireEvent.click(view.getByRole("button", { name, exact: true }));
    click("Mocktail station");
    click("Start timed contest");
    assert.ok(
      view
        .getByRole("button", { name: "Start timed contest" })
        .hasAttribute("disabled"),
    );
    for (let i = 0; i < 3; i++) {
      click("Mix mocktail");
      click("Serve order");
    }
    assert.equal(contests.length, 1);
    assert.equal(contests[0].scores.length, 3);
    assert.ok(
      view.getByRole("status").textContent?.includes("Contest finished"),
    );
    click("Start timed contest");
    assert.ok(view.getByRole("status").textContent?.includes("Order 1/3"));
  });
  test("an expired ticket cannot be served and the station can restart", async (t) => {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1000 });
    const view = rtl.render(
      h(Panel, {
        journal: undefined,
        onSignature: () => {},
        onContest: () => assert.fail("Expired contest"),
      }),
    );
    const click = (name: string) =>
      rtl.fireEvent.click(view.getByRole("button", { name, exact: true }));
    click("Mocktail station");
    click("Start timed contest");
    click("Mix mocktail");
    t.mock.timers.setTime(76_001);
    click("Serve order");
    await rtl.act(async () => {
      t.mock.timers.tick(250);
    });
    assert.ok(view.getByRole("status").textContent?.includes("Time's up"));
    assert.equal(view.queryByRole("button", { name: "Serve order" }), null);
    click("Start timed contest");
    assert.ok(view.getByRole("status").textContent?.includes("Order 1/3"));
  });
});
