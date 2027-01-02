// Component test for the fragrance bar: choosing notes, blending through the
// real pure rules, wearing, restyling and handing in a commission.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import {
  BOTTLE_COLORS,
  COMMISSIONS,
  NOTE_FAMILY,
  RECIPES,
  RECIPE_IDS,
  brewFragrance as brew,
  equipFragrance,
  fulfillCommission,
  restyleBottle,
  themesOf,
  type BrewResult,
  type RecipeId,
} from "../../../../game/hobbies/perfumery.ts";

let brewNumber = 0;
const brewFragrance = <T extends Parameters<typeof brew>[0]>(
  save: T,
  request: unknown,
  id = `test-brew-${++brewNumber}`,
) => brew(save, request, id);
import { GARDEN_CROP_IDS } from "../../../../game/venues/outdoors/garden.ts";
import { createDefaultSave, type SaveV1 } from "../../../../game/save.ts";

type Rtl = typeof import("@testing-library/react");
type Panel = typeof import("./PerfumeryPanel.tsx");

describe("PerfumeryPanel", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let panel: Panel;
  let react: typeof import("react");

  before(async () => {
    restoreDom = installDom();
    react = await import("react");
    rtl = await import("@testing-library/react");
    panel = await import("./PerfumeryPanel.tsx");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  /** A garden stocked with every crop. */
  function stocked(): SaveV1 {
    const save = createDefaultSave("Mango Fan");
    for (const crop of GARDEN_CROP_IDS) save.garden.produce[crop] = 5;
    return save;
  }

  /** The panel wired to a live save, like App.tsx does. */
  function harness(initial: SaveV1, log: BrewResult<unknown>[] = []) {
    const { createElement: h, useState } = react;
    return function Harness() {
      const [save, setSave] = useState(initial);
      return h(panel.PerfumeryPanel, {
        produce: save.garden.produce,
        journal: save.perfumery,
        onBrew: (request) => {
          const result = brewFragrance(save, request);
          if (result.ok) setSave(result.save);
          log.push(result);
          return result;
        },
        onRestyle: (id, color, first, second) =>
          setSave((s) => restyleBottle(s, id, color, first, second) ?? s),
        onEquip: (id) => setSave((s) => equipFragrance(s, id) ?? s),
        onCommission: (id) => setSave((s) => fulfillCommission(s, id) ?? s),
      });
    };
  }

  /** Opens the panel and picks a recipe's three notes. */
  function choose(view: ReturnType<Rtl["render"]>, id: RecipeId) {
    const opener = view.queryByRole("button", { name: "Blend a fragrance" });
    if (opener) rtl.fireEvent.click(opener);
    const slots = ["Top note", "Heart note", "Base note"];
    RECIPES[id].notes.forEach((crop, i) => {
      const group = view.getByRole("group", { name: slots[i] });
      rtl.fireEvent.click(
        rtl
          .within(group)
          .getByRole("button", { name: new RegExp(NOTE_FAMILY[crop]) }),
      );
    });
  }

  test("starts collapsed and blends a discovered recipe end to end", () => {
    const log: BrewResult<unknown>[] = [];
    const view = rtl.render(react.createElement(harness(stocked(), log)));
    const id: RecipeId = "dewdrop";
    choose(view, id);
    const blend = view.getByRole("button", { name: "Blend" });
    rtl.fireEvent.click(
      rtl
        .within(view.getByRole("group", { name: "Balance" }))
        .getByRole("button", {
          name: "Bright top",
        }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: BOTTLE_COLORS[3].label }),
    );
    rtl.fireEvent.change(view.getByLabelText("First word"), {
      target: { value: "2" },
    });
    rtl.fireEvent.change(view.getByLabelText("Second word"), {
      target: { value: "4" },
    });
    rtl.fireEvent.click(blend);
    assert.match(
      view.getByRole("status").textContent ?? "",
      /New recipe discovered: Morning Dewdrop ★★★/,
    );
    const shelf = view.getByRole("list", { name: "Collection" });
    assert.match(shelf.textContent ?? "", /Quiet Garden/);
    assert.equal(log.length, 1);
    // spending shows in the note buttons: 5 - 1 = 4 left of the rose
    const top = view.getByRole("group", { name: "Base note" });
    assert.ok(
      rtl.within(top).getByRole("button", { name: /rose petal \(4\)/ }),
    );
  });

  test("a partial selection cannot blend; deselecting frees the slot", () => {
    const view = rtl.render(react.createElement(harness(stocked())));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Blend a fragrance" }),
    );
    const blend = view.getByRole("button", { name: "Blend" });
    assert.equal(blend.hasAttribute("disabled"), true);
    const top = view.getByRole("group", { name: "Top note" });
    const rose = rtl.within(top).getByRole("button", { name: /rose petal/ });
    rtl.fireEvent.click(rose);
    assert.equal(rose.getAttribute("aria-pressed"), "true");
    rtl.fireEvent.click(rose);
    assert.equal(rose.getAttribute("aria-pressed"), "false");
    assert.equal(blend.hasAttribute("disabled"), true);
  });

  test("a muddle says nothing was spent, and an empty garden disables notes", () => {
    const save = stocked();
    save.garden.produce.rose = 0;
    const view = rtl.render(react.createElement(harness(save)));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Blend a fragrance" }),
    );
    const top = view.getByRole("group", { name: "Top note" });
    assert.equal(
      rtl
        .within(top)
        .getByRole("button", { name: /rose petal/ })
        .hasAttribute("disabled"),
      true,
    );
    for (const [slot, name] of [
      ["Top note", /ripe strawberry/],
      ["Heart note", /ripe strawberry/],
      ["Base note", /ripe strawberry/],
    ] as const) {
      rtl.fireEvent.click(
        rtl
          .within(view.getByRole("group", { name: slot }))
          .getByRole("button", { name }),
      );
    }
    rtl.fireEvent.click(view.getByRole("button", { name: "Blend" }));
    assert.match(
      view.getByRole("status").textContent ?? "",
      /Nothing was spent/,
    );
  });

  test("wear, restyle and commissions work from the collection", () => {
    const commission = COMMISSIONS[0];
    const id = RECIPE_IDS.find((r) => themesOf(r).includes(commission.theme));
    assert.ok(id);
    const view = rtl.render(react.createElement(harness(stocked())));
    const deliver = () =>
      rtl
        .within(view.getByRole("list", { name: "Commissions" }))
        .getAllByRole("button")[0];
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Blend a fragrance" }),
    );
    assert.equal(deliver().hasAttribute("disabled"), true);
    choose(view, id);
    rtl.fireEvent.click(view.getByRole("button", { name: "Blend" }));
    const name = RECIPES[id].name;
    rtl.fireEvent.click(view.getByRole("button", { name: `Wear ${name}` }));
    assert.ok(view.getByRole("button", { name: `Stop wearing ${name}` }));
    rtl.fireEvent.click(
      view.getByRole("button", { name: `Stop wearing ${name}` }),
    );
    assert.ok(view.getByRole("button", { name: `Wear ${name}` }));
    rtl.fireEvent.click(
      view.getByRole("button", { name: BOTTLE_COLORS[5].label }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: `Restyle ${name} with this bottle` }),
    );
    const svg = view.container.querySelector(
      `svg[data-shape="${RECIPES[id].shape}"] path`,
    );
    assert.equal(svg?.getAttribute("fill"), BOTTLE_COLORS[5].hex);
    rtl.fireEvent.click(deliver());
    assert.equal(deliver().textContent, "Delivered");
    assert.equal(deliver().hasAttribute("disabled"), true);
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Close fragrance bar" }),
    );
    assert.ok(view.getByRole("button", { name: "Blend a fragrance" }));
  });

  test("brewMessage covers every outcome", () => {
    const { brewMessage } = panel;
    const save = stocked();
    const first = brewFragrance(save, {
      notes: [...RECIPES.dewdrop.notes],
      balance: "deep",
      color: BOTTLE_COLORS[0].id,
      first: 0,
      second: 0,
    });
    assert.ok(first.ok);
    assert.match(
      brewMessage(first),
      /New recipe discovered: Morning Dewdrop ★/,
    );
    const again = brewFragrance(first.save, {
      notes: [...RECIPES.dewdrop.notes],
      balance: "deep",
      color: BOTTLE_COLORS[0].id,
      first: 0,
      second: 0,
    });
    assert.ok(again.ok);
    assert.match(brewMessage(again), /blended again/);
    const better = brewFragrance(first.save, {
      notes: [...RECIPES.dewdrop.notes],
      balance: "light",
      color: BOTTLE_COLORS[0].id,
      first: 0,
      second: 0,
    });
    assert.ok(better.ok);
    assert.match(brewMessage(better), /improved to ★★★/);
    assert.match(
      brewMessage({ ok: false, reason: "unknown", near: 2 }),
      /two notes sing/,
    );
    assert.match(
      brewMessage({ ok: false, reason: "unknown", near: 0 }),
      /muddle/,
    );
    assert.match(
      brewMessage({ ok: false, reason: "short", missing: "rose" }),
      /out of rose petal/,
    );
    assert.match(brewMessage({ ok: false, reason: "mastered" }), /mastered/);
    assert.match(
      brewMessage({ ok: false, reason: "invalid" }),
      /could not be read/,
    );
  });
});
