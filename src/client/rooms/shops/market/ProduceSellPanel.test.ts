// Component tests for Skyline Supply's ProduceSellPanel: empty bag dialogue,
// count steppers, market payout previews, selling updates farmDesk/coins and
// data-produce-sold, and shared daily allowance copy across UTC day rollover.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import {
  CROPS,
  createDefaultFarm,
  marketSell,
  produceFullPayLeft,
} from "../../../../game/venues/outdoors/farm.ts";
import { installDom } from "../../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type PanelMod = typeof import("./ProduceSellPanel.tsx");
type DeskMod = typeof import("./marketDesk.ts");
type FarmSessionMod = typeof import("../../activities/farm/farmSession.ts");

const utcDay = (ms: number): number => Math.floor(ms / 86_400_000);

describe("ProduceSellPanel", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let panel: PanelMod;
  let desk: DeskMod;
  let session: FarmSessionMod;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    session = await import("../../activities/farm/farmSession.ts");
    desk = await import("./marketDesk.ts");
    panel = await import("./ProduceSellPanel.tsx");
  });

  after(() => restoreDom());

  afterEach(() => {
    rtl.cleanup();
    desk.marketSellDesk.set({ open: false });
  });

  test("starts closed with toggle button and opens to show empty-bag dialogue and disabled controls", async () => {
    const farm = createDefaultFarm();
    session.farmDesk.set({ farm, coins: 10, commit: null });

    const view = rtl.render(h(panel.ProduceSellPanel));
    const toggle = view.getByRole("button", { name: "Sell produce" });
    assert.equal(toggle.getAttribute("data-produce-sold"), "0");

    rtl.fireEvent.click(toggle);
    const region = view.getByRole("region", { name: "Sell produce" });
    assert.equal(region.getAttribute("data-produce-sold"), "0");
    assert.ok(view.getByText(/Full price for 12 more today/));

    for (const crop of ["Carrot", "Tomato", "Corn", "Wheat"]) {
      assert.equal(
        view
          .getByRole("button", { name: `Sell ${crop}` })
          .hasAttribute("disabled"),
        true,
      );
    }

    // Wait for lazy dialogue bank to load an empty-bag line from Tomas.
    await rtl.waitFor(() => {
      assert.ok(view.queryByText(/Tomas:/));
    });
  });

  test("count steppers update payout preview and selling commits coins, groceries and daily allowance", async () => {
    const farm = createDefaultFarm();
    const today = utcDay(Date.now());
    farm.produce = { day: today, sold: 10 };
    farm.groceries.wheat = 4;
    farm.groceries.carrot = 2;

    const deltas: number[] = [];
    session.farmDesk.set({
      farm,
      coins: 25,
      commit: (_next, delta) => deltas.push(delta),
    });
    desk.marketSellDesk.set({ open: true });

    const view = rtl.render(h(panel.ProduceSellPanel));
    const region = view.getByRole("region", { name: "Sell produce" });
    assert.equal(region.getAttribute("data-produce-sold"), "10");
    assert.ok(view.getByText(/Full price for 2 more today/));

    // Default wheat qty = 1: marketSell("wheat") = 18c
    const sellWheat = view.getByRole("button", { name: "Sell Wheat" });
    assert.equal(sellWheat.textContent, `Sell 1 (${marketSell("wheat")}c)`);

    // Step wheat up to 3: 2 full (18c each) + 1 half stand (floor(15/2)=7c) = 43c
    const incWheat = view.getByRole("button", { name: "Increase Wheat count" });
    rtl.fireEvent.click(incWheat);
    rtl.fireEvent.click(incWheat);
    assert.equal(view.getByLabelText("Wheat quantity").textContent, "3");
    const expectedPayout =
      2 * marketSell("wheat") + Math.floor(CROPS.wheat.sellPrice / 2);
    assert.equal(sellWheat.textContent, `Sell 3 (${expectedPayout}c)`);

    // Step back down to 2: 2 full = 36c
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Decrease Wheat count" }),
    );
    assert.equal(view.getByLabelText("Wheat quantity").textContent, "2");
    assert.equal(sellWheat.textContent, `Sell 2 (${2 * marketSell("wheat")}c)`);

    // Step up to 3 and sell
    rtl.fireEvent.click(incWheat);
    rtl.fireEvent.click(sellWheat);

    const latest = session.farmDesk.get();
    assert.equal(latest.farm.groceries.wheat, 1);
    assert.equal(latest.farm.produce.sold, 13);
    assert.equal(latest.coins, 25 + expectedPayout);
    assert.deepEqual(deltas, [expectedPayout]);
    assert.equal(region.getAttribute("data-produce-sold"), "13");
    assert.equal(produceFullPayLeft(latest.farm, Date.now()), 0);
    assert.ok(view.getByText(/Full price for 0 more today/));
    assert.match(
      view.getByRole("status").textContent ?? "",
      new RegExp(`Sold 3 Wheat for ${expectedPayout} coins!`),
    );

    // Remaining 1 wheat pays half stand price (7c)
    assert.equal(
      sellWheat.textContent,
      `Sell 1 (${Math.floor(CROPS.wheat.sellPrice / 2)}c)`,
    );

    // Close button collapses back to toggle
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Close produce counter" }),
    );
    assert.ok(view.getByRole("button", { name: "Sell produce" }));

    await rtl.waitFor(() => {
      assert.ok(desk.marketSellDesk.get().open === false);
    });
  });

  test("stale UTC day resets data-produce-sold to 0 and shows full allowance", () => {
    const stale = createDefaultFarm();
    stale.produce = { day: utcDay(Date.now()) - 1, sold: 15 };
    stale.groceries.carrot = 1;
    session.farmDesk.set({ farm: stale, coins: 0, commit: null });
    desk.marketSellDesk.set({ open: true });

    const view = rtl.render(h(panel.ProduceSellPanel));
    const region = view.getByRole("region", { name: "Sell produce" });
    assert.equal(region.getAttribute("data-produce-sold"), "0");
    assert.ok(view.getByText(/Full price for 12 more today/));
    assert.equal(
      view.getByRole("button", { name: "Sell Carrot" }).textContent,
      `Sell 1 (${marketSell("carrot")}c)`,
    );
  });
});
