// Synchronous double-click tests for gardenSession: actions read gardenDesk
// directly so two calls before a re-render both apply without overwriting
// each other or double-charging coins.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import {
  claimPlot,
  createDefaultGarden,
  GARDEN_CROPS,
} from "../../../../game/venues/outdoors/garden.ts";
import { installDom } from "../../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type GardenSessionMod = typeof import("./gardenSession.ts");

describe("gardenSession actions read live desk state", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let session: GardenSessionMod;

  before(async () => {
    restoreDom = installDom();
    rtl = await import("@testing-library/react");
    session = await import("./gardenSession.ts");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  test("two synchronous plant calls plant both plots and charge each once", () => {
    const startGarden = claimPlot(createDefaultGarden(), 1);
    assert.ok(startGarden);
    const deltas: number[] = [];
    session.gardenDesk.set({
      garden: startGarden,
      coins: 100,
      wateringPlot: null,
      commit: (_next, delta) => deltas.push(delta),
    });

    const hook = rtl.renderHook(() => session.useGardenState());
    const cost = GARDEN_CROPS.tomato.seedPrice;
    rtl.act(() => {
      assert.equal(hook.result.current.plant(0, "tomato"), true);
      assert.equal(hook.result.current.plant(1, "tomato"), true);
    });

    const latest = session.gardenDesk.get();
    assert.equal(latest.garden.plots[0].crop, "tomato");
    assert.equal(latest.garden.plots[1].crop, "tomato");
    assert.equal(latest.coins, 100 - cost * 2);
    assert.deepEqual(deltas, [-cost, -cost]);
  });

  test("synchronous claim and water both keep prior changes", () => {
    const startGarden = createDefaultGarden();
    const deltas: number[] = [];
    session.gardenDesk.set({
      garden: startGarden,
      coins: 50,
      wateringPlot: null,
      commit: (_next, delta) => deltas.push(delta),
    });

    const hook = rtl.renderHook(() => session.useGardenState());
    rtl.act(() => {
      assert.equal(hook.result.current.claim(1), true);
      assert.equal(hook.result.current.claim(1), false);
      assert.equal(hook.result.current.plant(0, "tomato"), true);
      assert.equal(hook.result.current.plant(1, "tomato"), true);
      assert.equal(hook.result.current.water(0), true);
      assert.equal(hook.result.current.water(1), true);
      assert.equal(hook.result.current.plant(0, "tomato"), false);
      hook.result.current.skipTime(10);
    });

    const latest = session.gardenDesk.get();
    assert.equal(latest.garden.plots[1].claimed, true);
    assert.ok(latest.garden.plots[0].wateredAt !== null);
    assert.ok(latest.garden.plots[1].wateredAt !== null);
    const cost = GARDEN_CROPS.tomato.seedPrice;
    assert.equal(latest.coins, 50 - cost * 2);
  });
});
