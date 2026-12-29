// Component test for FarmPanel plot aria-labels: screen reader labels use
// 1-based numbering matching the visible "Plot 1" heading.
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
});
