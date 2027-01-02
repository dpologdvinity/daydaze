// Synchronous double-click tests for farmSession: actions read farmDesk
// directly so two calls before a re-render both apply without overwriting
// each other or double-charging/double-paying coins.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import {
  createDefaultFarm,
  CROPS,
  plotGrowth,
} from "../../../../game/venues/outdoors/farm.ts";
import { dayOf } from "../../../../game/economy/challenges.ts";
import { getFoodState, resetFood, tickNeeds } from "../../../food/store.ts";
import { installDom } from "../../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type FarmSessionMod = typeof import("./farmSession.ts");

describe("farmSession actions read live desk state", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let session: FarmSessionMod;

  before(async () => {
    restoreDom = installDom();
    rtl = await import("@testing-library/react");
    session = await import("./farmSession.ts");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  test("two synchronous plant calls plant both plots and charge each once", () => {
    const deltas: number[] = [];
    session.farmDesk.set({
      farm: createDefaultFarm(),
      coins: 100,
      commit: (_next, delta) => deltas.push(delta),
    });

    const hook = rtl.renderHook(() => session.useFarmState());
    const cost = CROPS.tomato.seedPrice;
    rtl.act(() => {
      assert.equal(hook.result.current.plant(0, "tomato"), true);
      assert.equal(hook.result.current.plant(1, "tomato"), true);
    });

    const latest = session.farmDesk.get();
    assert.equal(latest.farm.plots[0].crop, "tomato");
    assert.equal(latest.farm.plots[1].crop, "tomato");
    assert.equal(latest.coins, 100 - cost * 2);
    assert.deepEqual(deltas, [-cost, -cost]);
  });

  test("synchronous sell calls do not double-pay from stale produce counts", () => {
    const farm = createDefaultFarm();
    farm.groceries.tomato = 2;
    const deltas: number[] = [];
    session.farmDesk.set({
      farm,
      coins: 10,
      commit: (_next, delta) => deltas.push(delta),
    });

    const hook = rtl.renderHook(() => session.useFarmState());
    let first: number | null = null;
    let second: number | null = null;
    rtl.act(() => {
      first = hook.result.current.sell("tomato", 2);
      second = hook.result.current.sell("tomato", 2);
    });

    const expected = CROPS.tomato.sellPrice * 2;
    assert.equal(first, expected);
    assert.equal(second, null);
    assert.equal(session.farmDesk.get().coins, 10 + expected);
    assert.equal(session.farmDesk.get().farm.produce.day, dayOf(Date.now()));
    assert.equal(session.farmDesk.get().farm.produce.sold, 2);
    assert.deepEqual(deltas, [expected]);
  });

  test("eat consumes one bunch and relieves hunger via the food store", () => {
    resetFood();
    tickNeeds(1800); // hunger = 1
    const hungryBefore = getFoodState().needs.hunger;
    assert.equal(hungryBefore, 1);

    const farm = createDefaultFarm();
    farm.groceries.carrot = 1;
    session.farmDesk.set({ farm, coins: 10, commit: null });

    const hook = rtl.renderHook(() => session.useFarmState());
    let first = false;
    let second = false;
    rtl.act(() => {
      first = hook.result.current.eat("carrot");
      second = hook.result.current.eat("carrot");
    });

    assert.equal(first, true);
    assert.equal(second, false);
    assert.equal(session.farmDesk.get().farm.groceries.carrot, 0);
    assert.ok(getFoodState().needs.hunger < hungryBefore);
    resetFood();
  });

  test("ripen fast-forwards even the longest crop (corn) to ready", () => {
    session.farmDesk.set({
      farm: createDefaultFarm(),
      coins: 100,
      commit: null,
    });

    const hook = rtl.renderHook(() => session.useFarmState());
    rtl.act(() => {
      assert.equal(hook.result.current.plant(0, "corn"), true);
      assert.equal(hook.result.current.water(0), true);
      hook.result.current.ripen();
    });

    const plot = session.farmDesk.get().farm.plots[0];
    assert.equal(plotGrowth(plot, Date.now()).ready, true);
  });

  test("water, feed, and skipTime read latest desk state", () => {
    const deltas: number[] = [];
    session.farmDesk.set({
      farm: createDefaultFarm(),
      coins: 100,
      commit: (_next, delta) => deltas.push(delta),
    });

    const hook = rtl.renderHook(() => session.useFarmState());
    rtl.act(() => {
      assert.equal(hook.result.current.plant(0, "tomato"), true);
      assert.equal(hook.result.current.water(0), true);
      assert.equal(hook.result.current.feed("cow"), true);
      hook.result.current.skipTime(10);
    });

    const latest = session.farmDesk.get();
    assert.ok(latest.farm.plots[0].wateredAt !== null);
    assert.equal(latest.coins, 100 - CROPS.tomato.seedPrice);
  });
});
