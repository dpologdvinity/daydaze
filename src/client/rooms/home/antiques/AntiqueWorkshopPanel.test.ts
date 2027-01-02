// Market and apartment controls share one journal and the existing craft desk;
// wrong appraisal, closed shop, interrupted repair, and one-time display/claim.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import { createDefaultSave, type SaveV1 } from "../../../../game/save.ts";
import {
  ANTIQUES,
  antiqueStock,
  antiqueRecipeFor,
} from "../../../../game/hobbies/antiqueCatalog.ts";
import {
  applyAntiqueAction,
  type AntiqueAction,
} from "../../../../game/hobbies/antiqueWorkshop.ts";
import {
  finishCraft,
  type CraftRun,
} from "../../../../game/hobbies/crafting.ts";
import { dayOf } from "../../../../game/economy/challenges.ts";
import { readCityDateSnapshot } from "../../../city/weather/season.ts";
import { setDevHour, serviceIsOpen } from "../../../city/weather/daylight.ts";
import { craftDesk } from "../crafting/craftDesk.ts";

describe("AntiqueWorkshopPanel", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let Panel: typeof import("./AntiqueWorkshopPanel.tsx").AntiqueWorkshopPanel;
  const previous = craftDesk.get();
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    Panel = (await import("./AntiqueWorkshopPanel.tsx")).AntiqueWorkshopPanel;
  });
  after(() => {
    rtl.cleanup();
    craftDesk.set(previous);
    setDevHour(null);
    restore();
  });
  test("appraisal and timed repair expose the real steps, materials and commissions", async (t) => {
    window.history.replaceState(null, "", "/?date=2027-01-02");
    let clock = Date.now();
    t.mock.method(Date, "now", () => clock);
    setDevHour(3);
    let atShop = true;
    const base = createDefaultSave("Collector");
    let save: SaveV1 = {
      ...base,
      farm: { ...base.farm, groceries: { ...base.farm.groceries, wheat: 8 } },
      garden: {
        ...base.garden,
        produce: { ...base.garden.produce, herb: 8, sunflower: 8 },
      },
    };
    const commit = (run: CraftRun) => {
      save = finishCraft(save, run, Date.now());
      craftDesk.set({ save });
    };
    const onAction = (action: AntiqueAction) => {
      save = applyAntiqueAction(
        save,
        action,
        dayOf(readCityDateSnapshot().nowMs),
        atShop,
        serviceIsOpen("thrift-temple"),
      );
      craftDesk.set({ save });
    };
    craftDesk.set({ save, commit });
    let backed = false;
    const onBack = () => {
      backed = true;
    };
    const view = rtl.render(h(Panel, { atShop, onAction, onBack }));
    const stock = antiqueStock(dayOf(readCityDateSnapshot().nowMs));
    const id = stock[0];
    assert.ok(id);
    const data = ANTIQUES[id];
    const click = (name: string) =>
      rtl.fireEvent.click(view.getByRole("button", { name }));
    click(data.name);
    assert.ok(
      view
        .getByRole("button", { name: data.choices[data.correct] })
        .hasAttribute("disabled"),
    );
    rtl.act(() => setDevHour(12));
    click(data.choices[1 - data.correct] ?? "");
    assert.ok(view.getByText(/Review the condition/));
    click(data.choices[data.correct]);
    assert.ok(view.getByText(/Correct/));
    click("Claim free salvage");
    assert.equal(save.antiqueJournal?.stages[id], "acquired");
    atShop = false;
    view.rerender(h(Panel, { atShop, onAction, onBack }));
    click("Clean the surface");
    click("Prepare the repair");
    assert.equal(save.antiqueJournal?.stages[id], "prepared");
    click("Refinish");
    assert.ok(
      view
        .getByRole("button", { name: "Begin timed repair" })
        .hasAttribute("disabled"),
    );
    click("Conserve original");
    click("Begin timed repair");
    click("Cancel repair");
    assert.equal(
      save.crafts.records[antiqueRecipeFor(id, "conserve")],
      undefined,
    );
    click("Begin timed repair");
    assert.ok(
      view
        .getByRole("button", { name: "Keep restored antique" })
        .hasAttribute("disabled"),
    );
    clock += 4000;
    await rtl.waitFor(() =>
      assert.equal(
        view
          .getByRole("button", { name: "Keep restored antique" })
          .hasAttribute("disabled"),
        false,
      ),
    );
    click("Keep restored antique");
    assert.equal(
      save.crafts.records[antiqueRecipeFor(id, "conserve")]?.crafted,
      1,
    );
    click("Display on apartment shelf");
    assert.equal(
      save.antiqueJournal?.display,
      antiqueRecipeFor(id, "conserve"),
    );
    if (data.requested === "conserve") {
      click("Fulfill commission");
      assert.ok(
        view
          .getByRole("button", { name: "Commission completed" })
          .hasAttribute("disabled"),
      );
    }
    click("Back to furniture restoration");
    assert.ok(backed);
    view.unmount();
    await rtl.act(async () => {
      await new Promise<void>((resolve) => setImmediate(resolve));
    });
  });
});
