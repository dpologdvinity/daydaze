// Component tests for FarmPanel plot aria-labels and interactive tabs:
// screen reader labels use 1-based numbering matching the visible "Plot 1"
// heading, and core plot/stand/animal/mastery flows stay exercised.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import {
  createDefaultFarm,
  CROPS,
} from "../../../../game/venues/outdoors/farm.ts";
import { dayOf } from "../../../../game/economy/challenges.ts";
import { getFoodState, resetFood, tickNeeds } from "../../../food/store.ts";
import { installDom } from "../../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type FarmPanelMod = typeof import("./FarmPanel.tsx");
type FarmSessionMod = typeof import("./farmSession.ts");

describe("FarmPanel plot aria-labels", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let panel: FarmPanelMod;
  let session: FarmSessionMod;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    session = await import("./farmSession.ts");
    panel = await import("./FarmPanel.tsx");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  test("labels the first plot plant, water, and harvest buttons as plot 1", () => {
    const empty = createDefaultFarm();
    session.farmDesk.set({ farm: empty, coins: 100, commit: null });
    const view = rtl.render(h(panel.FarmPanel));
    assert.ok(view.getByRole("button", { name: /on plot 1$/i }));
    assert.equal(view.queryByRole("button", { name: /plot 0/i }), null);

    const dry = createDefaultFarm();
    dry.plots[0] = { crop: "tomato", plantedAt: 1000, wateredAt: null };
    rtl.act(() => {
      session.farmDesk.set({ farm: dry, coins: 100, commit: null });
    });
    view.rerender(h(panel.FarmPanel));
    assert.ok(view.getByRole("button", { name: "Water plot 1" }));
    assert.equal(view.queryByRole("button", { name: /plot 0/i }), null);

    const ripe = createDefaultFarm();
    ripe.plots[0] = { crop: "tomato", plantedAt: 0, wateredAt: 0 };
    rtl.act(() => {
      session.farmDesk.set({ farm: ripe, coins: 100, commit: null });
    });
    view.rerender(h(panel.FarmPanel));
    assert.ok(view.getByRole("button", { name: "Harvest plot 1" }));
    assert.equal(view.queryByRole("button", { name: /plot 0/i }), null);
  });

  test("supports seed selection, planting, watering, harvesting, stand sales, pastures, and mastery", () => {
    const farm = createDefaultFarm();
    farm.groceries.carrot = 2;
    const deltas: number[] = [];
    session.farmDesk.set({
      farm,
      coins: 0,
      commit: (_next, delta) => deltas.push(delta),
    });

    const view = rtl.render(h(panel.FarmPanel));
    rtl.fireEvent.click(view.getByRole("button", { name: /Tomato \(/ }));
    rtl.fireEvent.click(view.getByRole("button", { name: /on plot 1$/i }));
    assert.match(view.getByRole("status").textContent ?? "", /Need /);

    rtl.act(() => {
      session.farmDesk.set({ coins: 50 });
    });
    rtl.fireEvent.click(view.getByRole("button", { name: /on plot 1$/i }));
    assert.match(view.getByRole("status").textContent ?? "", /Planted Tomato/);

    rtl.fireEvent.click(view.getByRole("button", { name: "Water plot 1" }));
    assert.match(view.getByRole("status").textContent ?? "", /Watered Plot 1/);

    const ripe = session.farmDesk.get().farm;
    const readyPlots = ripe.plots.map((p, idx) =>
      idx === 0 ? { crop: "tomato" as const, plantedAt: 0, wateredAt: 0 } : p,
    );
    rtl.act(() => {
      session.farmDesk.set({ farm: { ...ripe, plots: readyPlots } });
    });
    rtl.fireEvent.click(view.getByRole("button", { name: "Harvest plot 1" }));
    assert.match(view.getByRole("status").textContent ?? "", /Harvested /);

    rtl.fireEvent.click(view.getByRole("button", { name: "Farm Stand" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Sell all Carrot" }));
    assert.match(view.getByRole("status").textContent ?? "", /Sold 2 Carrot/);

    rtl.fireEvent.click(view.getByRole("button", { name: "Pastures" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Feed cow" }));
    assert.match(view.getByRole("status").textContent ?? "", /fed the cow/);

    rtl.fireEvent.click(view.getByRole("button", { name: "Mastery" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Crops & Plots" }));
    assert.ok(deltas.length >= 2);
  });

  test("Farm Stand shows remaining allowance, accurate payout preview, market note, data-produce-sold, and Eat button", () => {
    resetFood();
    tickNeeds(1800);
    const farm = createDefaultFarm();
    const today = dayOf(Date.now());
    farm.produce = { day: today, sold: 10 };
    farm.groceries.wheat = 4;
    session.farmDesk.set({ farm, coins: 20, commit: null });

    const view = rtl.render(h(panel.FarmPanel));
    const region = view.getByRole("region", { name: "Sunny Acres Farm" });
    assert.equal(region.getAttribute("data-produce-sold"), "10");

    rtl.fireEvent.click(view.getByRole("button", { name: "Farm Stand" }));
    assert.ok(view.getByText(/Full price for 2 more today/));
    assert.ok(view.getByText(/eat or sell at a market for more/i));

    // 4 wheat with 2 full left: 2 * 15 + 2 * 7 = 44c
    const expectedPayout =
      2 * CROPS.wheat.sellPrice + 2 * Math.floor(CROPS.wheat.sellPrice / 2);
    assert.equal(
      view.getByRole("button", { name: "Sell all Wheat" }).textContent,
      `Sell all (${expectedPayout}c)`,
    );

    // Eat 1 wheat -> reduces groceries to 3 and eases hunger
    rtl.fireEvent.click(view.getByRole("button", { name: "Eat Wheat" }));
    assert.equal(session.farmDesk.get().farm.groceries.wheat, 3);
    assert.ok(getFoodState().needs.hunger < 1);
    assert.match(view.getByRole("status").textContent ?? "", /Ate 1 Wheat/);

    // Sell remaining 3 wheat -> 2 full (30c) + 1 half (7c) = 37c, sold becomes 13
    rtl.fireEvent.click(view.getByRole("button", { name: "Sell all Wheat" }));
    assert.equal(region.getAttribute("data-produce-sold"), "13");
    assert.ok(view.getByText(/Full price for 0 more today/));
    assert.equal(view.getAllByText(/half pay/i).length, 4);

    // Stale UTC day resets data-produce-sold to 0 and shows full allowance
    const stale = createDefaultFarm();
    stale.produce = { day: today - 1, sold: 15 };
    rtl.act(() => {
      session.farmDesk.set({ farm: stale, coins: 20, commit: null });
    });
    view.rerender(h(panel.FarmPanel));
    assert.equal(region.getAttribute("data-produce-sold"), "0");
    assert.ok(view.getByText(/Full price for 12 more today/));
    resetFood();
  });

  test("debug buttons skip time and ripen crops when ?debug=1 is set", () => {
    window.history.replaceState(null, "", "/?debug=1");
    const now = Date.now();
    const growing = createDefaultFarm();
    growing.plots[0] = { crop: "corn", plantedAt: now, wateredAt: now };
    session.farmDesk.set({ farm: growing, coins: 20, commit: null });

    const view = rtl.render(h(panel.FarmPanel));
    try {
      rtl.fireEvent.click(
        view.getByRole("button", { name: "Debug: Skip 60s" }),
      );
      rtl.fireEvent.click(
        view.getByRole("button", { name: "Debug: Skip 120s" }),
      );
      const afterSkips = session.farmDesk.get().farm.plots[0].wateredAt ?? 0;
      assert.equal(afterSkips, now - 180_000);

      rtl.fireEvent.click(
        view.getByRole("button", { name: "Debug: Ripen crops" }),
      );
      const afterRipen = session.farmDesk.get().farm.plots[0].wateredAt ?? 0;
      assert.ok(afterRipen <= now - CROPS.corn.growthDurationMs);
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });
});
