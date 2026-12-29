// Component tests for FuelStop session binding, unmount settlement, and
// click-time cost recalculation.
import assert from "node:assert/strict";
import {
  after,
  afterEach,
  before,
  beforeEach,
  describe,
  test,
} from "node:test";
import {
  GAS_STATIONS,
  fillCost,
  pumpBays,
} from "../../../game/city/traffic/gasStations.ts";
import { STOCK_CAR } from "../../../game/driving/roster.ts";
import { startCity, type CitySession } from "../../../game/speedway/session.ts";
import { installDom } from "../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type FuelStopMod = typeof import("./FuelStop.tsx");
type DrivingMod = typeof import("../../world/driving.ts");

type IntervalEntry = { fn: () => void; ms: number };

function makeStationSession(fuel: number): CitySession {
  const bay = pumpBays(GAS_STATIONS[0])[0];
  return startCity(STOCK_CAR, "#ffffff", bay, 0, fuel);
}

describe("FuelStop", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let FuelStop: FuelStopMod["FuelStop"];
  let driving: DrivingMod["driving"];
  let h: typeof import("react").createElement;
  let origSetInterval: typeof window.setInterval;
  let origClearInterval: typeof window.clearInterval;
  let nextId: number;
  let intervals: Map<number, IntervalEntry>;

  function tickIntervals(ms: number): void {
    rtl.act(() => {
      for (const entry of [...intervals.values()]) {
        if (entry.ms === ms) entry.fn();
      }
    });
  }

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    FuelStop = (await import("./FuelStop.tsx")).FuelStop;
    driving = (await import("../../world/driving.ts")).driving;
  });

  after(() => restoreDom());

  beforeEach(() => {
    origSetInterval = window.setInterval;
    origClearInterval = window.clearInterval;
    nextId = 1;
    intervals = new Map();
    Object.defineProperty(window, "setInterval", {
      value: (fn: () => void, ms?: number): number => {
        const id = nextId++;
        intervals.set(id, { fn, ms: ms ?? 0 });
        return id;
      },
      configurable: true,
    });
    Object.defineProperty(window, "clearInterval", {
      value: (id?: number): void => {
        if (id !== undefined) intervals.delete(id);
      },
      configurable: true,
    });
    driving.session = null;
  });

  afterEach(() => {
    rtl.cleanup();
    driving.session = null;
    Object.defineProperty(window, "setInterval", {
      value: origSetInterval,
      configurable: true,
    });
    Object.defineProperty(window, "clearInterval", {
      value: origClearInterval,
      configurable: true,
    });
  });

  test("settles originating session on session swap without touching replacement", () => {
    const first = makeStationSession(0.5);
    const second = makeStationSession(0.2);
    driving.session = first;
    const charges: number[] = [];

    const view = rtl.render(
      h(FuelStop, {
        coins: 100,
        onSpend: (price) => {
          charges.push(price);
          return true;
        },
      }),
    );

    tickIntervals(200);
    rtl.fireEvent.click(view.getByRole("button", { name: /Fill up:/ }));
    // Deliver a few ticks of fuel to the first session.
    tickIntervals(50);
    tickIntervals(50);
    tickIntervals(50);
    assert.ok(first.fuel > 0.5);

    // Swap driving.session mid-fill; next tick must settle `first` and leave `second` alone.
    driving.session = second;
    tickIntervals(50);

    assert.equal(charges.length, 1);
    assert.equal(second.fuel, 0.2);
  });

  test("settles delivered fuel on unmount and reverts when payment fails", () => {
    const paid = makeStationSession(0.5);
    driving.session = paid;
    const charges: number[] = [];

    const paidView = rtl.render(
      h(FuelStop, {
        coins: 100,
        onSpend: (price) => {
          charges.push(price);
          return true;
        },
      }),
    );

    tickIntervals(200);
    rtl.fireEvent.click(paidView.getByRole("button", { name: /Fill up:/ }));
    tickIntervals(50);
    tickIntervals(50);
    const fuelBeforeUnmount = paid.fuel;
    assert.ok(fuelBeforeUnmount > 0.5);

    paidView.unmount();
    assert.equal(charges.length, 1);
    assert.equal(paid.fuel, fuelBeforeUnmount);

    // When onSpend returns false during unmount, delivered fuel must revert.
    const unpaid = makeStationSession(0.5);
    driving.session = unpaid;
    const unpaidView = rtl.render(
      h(FuelStop, {
        coins: 100,
        onSpend: () => false,
      }),
    );

    tickIntervals(200);
    rtl.fireEvent.click(unpaidView.getByRole("button", { name: /Fill up:/ }));
    tickIntervals(50);
    tickIntervals(50);
    assert.ok(unpaid.fuel > 0.5);

    unpaidView.unmount();
    assert.equal(unpaid.fuel, 0.5);
  });

  test("recalculates fill cost at click time for affordability and settlement", () => {
    const session = makeStationSession(0.8); // poll cost = 8 coins
    driving.session = session;
    const charges: number[] = [];

    const view = rtl.render(
      h(FuelStop, {
        coins: 10,
        onSpend: (price) => {
          charges.push(price);
          return true;
        },
      }),
    );

    tickIntervals(200);
    // Drop fuel below what 10 coins can buy before clicking, without another poll.
    session.fuel = 0.5;
    assert.ok(fillCost(session.fuel) > 10);
    rtl.fireEvent.click(view.getByRole("button", { name: /Fill up: 8 coins/ }));
    assert.ok(view.queryByRole("button", { name: "Stop pump" }) === null);

    // Set fuel to 0.75 (cost = 10, affordable) without polling; completion charges 10, not 8.
    session.fuel = 0.75;
    assert.equal(fillCost(session.fuel), 10);
    rtl.fireEvent.click(view.getByRole("button", { name: /Fill up: 8 coins/ }));
    assert.ok(view.getByRole("button", { name: "Stop pump" }));

    for (let i = 0; i < 20; i++) tickIntervals(50);
    assert.deepEqual(charges, [10]);
    assert.equal(session.fuel, 1);
  });

  test("disables fill and shows unaffordable message when coins are short", () => {
    const session = makeStationSession(0.5);
    driving.session = session;

    const view = rtl.render(
      h(FuelStop, {
        coins: 5,
        onSpend: () => true,
      }),
    );

    tickIntervals(200);
    // Repeated poll with identical station and cost keeps the same prompt state.
    tickIntervals(200);

    const btn = view.getByRole("button", { name: /Fill up:/ });
    assert.equal(btn.hasAttribute("disabled"), true);
    assert.ok(view.getByText("Not enough coins for a full tank."));

    // Moving away or speeding up hides the prompt on the next poll.
    session.car.speed = 2;
    tickIntervals(200);
    assert.equal(view.queryByRole("button"), null);
  });

  test("stops pump on click with zero delivered fuel without charging", () => {
    const session = makeStationSession(0.5);
    driving.session = session;
    const charges: number[] = [];

    const view = rtl.render(
      h(FuelStop, {
        coins: 100,
        onSpend: (price) => {
          charges.push(price);
          return true;
        },
      }),
    );

    tickIntervals(200);
    rtl.fireEvent.click(view.getByRole("button", { name: /Fill up:/ }));
    // Stop immediately before any 50 ms tick delivers fuel.
    rtl.fireEvent.click(view.getByRole("button", { name: "Stop pump" }));

    assert.deepEqual(charges, []);
    assert.equal(session.fuel, 0.5);
    assert.ok(view.getByRole("button", { name: /Fill up:/ }));
  });

  test("ignores stale click when car starts moving or tank becomes full before poll", () => {
    const session = makeStationSession(0.5);
    driving.session = session;
    const charges: number[] = [];

    const view = rtl.render(
      h(FuelStop, {
        coins: 100,
        onSpend: (price) => {
          charges.push(price);
          return true;
        },
      }),
    );

    tickIntervals(200);
    session.car.speed = 1;
    rtl.fireEvent.click(view.getByRole("button", { name: /Fill up:/ }));
    assert.equal(view.queryByRole("button", { name: "Stop pump" }), null);

    session.car.speed = 0;
    session.fuel = 0.999;
    rtl.fireEvent.click(view.getByRole("button", { name: /Fill up:/ }));
    assert.equal(view.queryByRole("button", { name: "Stop pump" }), null);

    assert.deepEqual(charges, []);
    // Polling with a nearly full tank hides the prompt.
    tickIntervals(200);
    assert.equal(view.queryByRole("button"), null);
  });

  test("stops and settles on 200 ms poll swap and mid-fill movement", () => {
    const first = makeStationSession(0.5);
    const second = makeStationSession(0.3);
    driving.session = first;
    const charges: number[] = [];

    const view = rtl.render(
      h(FuelStop, {
        coins: 100,
        onSpend: (price) => {
          charges.push(price);
          return true;
        },
      }),
    );

    tickIntervals(200);
    rtl.fireEvent.click(view.getByRole("button", { name: /Fill up:/ }));
    tickIntervals(50);
    tickIntervals(50);

    // Swap session and hit the 200 ms poll before the 50 ms pump tick.
    driving.session = second;
    tickIntervals(200);
    assert.equal(charges.length, 1);
    assert.equal(second.fuel, 0.3);

    // Start a second fill, raise speed so poll clears `stop` while still fueling,
    // exercising the fallback aria-label, then let the 50 ms tick stop and settle.
    rtl.fireEvent.click(view.getByRole("button", { name: /Fill up:/ }));
    tickIntervals(50);
    tickIntervals(50);
    second.car.speed = 1;
    tickIntervals(200);
    assert.equal(
      view.getByLabelText("Pump at station").tagName.toLowerCase(),
      "section",
    );
    tickIntervals(50);
    assert.equal(charges.length, 2);

    // Verify 200 ms poll keeps prompt absent when no session is active.
    driving.session = null;
    tickIntervals(200);
    assert.equal(view.queryByRole("button"), null);
  });
});
