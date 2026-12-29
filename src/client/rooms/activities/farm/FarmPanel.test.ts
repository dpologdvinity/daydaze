// Component tests for FarmPanel plot aria-labels and interactive tabs:
// screen reader labels use 1-based numbering matching the visible "Plot 1"
// heading, and core plot/stand/animal/mastery flows stay exercised.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { createDefaultFarm } from "../../../../game/venues/outdoors/farm.ts";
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
});
