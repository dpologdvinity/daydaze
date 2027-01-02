// DOM tests for the garage collection, styling choices and dealership preview.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { createElement } from "react";
import { installDom } from "../../test-dom.ts";
import { parkedOrHome } from "../../../game/city/traffic/drive.ts";
import type { ParkedCar } from "../../../game/city/traffic/drive.ts";
import { ROAD_CARS } from "../../../game/driving/roster.ts";

describe("Garage panels", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let CarPicker: typeof import("./CarPicker.tsx").CarPicker;
  let DealershipPanel: typeof import("./DealershipPanel.tsx").DealershipPanel;
  let setDevHour: typeof import("../weather/daylight.ts").setDevHour;
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    ({ CarPicker } = await import("./CarPicker.tsx"));
    ({ DealershipPanel } = await import("./DealershipPanel.tsx"));
    ({ setDevHour } = await import("../weather/daylight.ts"));
  });
  afterEach(() => {
    rtl.cleanup();
    setDevHour(null);
  });
  after(() => restore());
  test("shows collection progress, retrieves owned cars and exposes all customization controls", () => {
    const changes: ParkedCar[] = [];
    const car = parkedOrHome(null);
    const view = rtl.render(
      createElement(CarPicker, {
        car,
        garage: [car.id, "pebble"],
        coins: 100,
        onChange: (next) => changes.push(next),
      }),
    );
    rtl.fireEvent.change(view.getByLabelText("Car"), {
      target: { value: "pebble" },
    });
    rtl.fireEvent.change(view.getByLabelText("Paint"), {
      target: { value: "#3a6bff" },
    });
    rtl.fireEvent.click(view.getByRole("button", { name: "Customize" }));
    for (const [label, value] of [
      ["Rims", "gold"],
      ["Underglow", "cyan"],
      ["Window tint", "smoke"],
      ["Wrap", "stripes"],
    ])
      rtl.fireEvent.change(view.getByLabelText(label), { target: { value } });
    rtl.fireEvent.click(view.getByRole("button", { name: "Retrieve Pebble" }));
    assert.equal(changes[0]?.id, "pebble");
    assert.equal(changes[1]?.color, "#3a6bff");
    assert.equal(changes[2]?.rims, "gold");
    assert.equal(changes[3]?.glow, "cyan");
    assert.equal(changes[4]?.tint, "smoke");
    assert.equal(changes[5]?.wrap, "stripes");
    assert.equal(changes.at(-1)?.id, "pebble");
    assert.ok(view.getByText("Your starter car", { exact: false }));
    assert.ok(view.getByText(/Garage collection · 2\//));
    assert.ok(view.getByText(/Next car:/));
    view.rerender(
      createElement(CarPicker, {
        car,
        garage: ROAD_CARS.map((c) => c.id),
        coins: 0,
        onChange: () => {},
      }),
    );
    assert.ok(view.getByText("Every road car is yours!"));
  });
  test("owned provenance, existing customization and ready price goals are displayed", () => {
    const car = {
      ...parkedOrHome(null),
      id: "pebble",
      rims: "gold",
      glow: "cyan",
      tint: "smoke",
      wrap: "stripes",
    };
    const other = { ...car, id: "arc-s" };
    const view = rtl.render(
      createElement(CarPicker, {
        car,
        garage: ["quill-lite", "pebble", "arc-s"],
        garageProfiles: {
          pebble: { color: car.color, fuel: 1, source: "dealer" },
        },
        coins: 50000,
        onChange: () => {},
      }),
    );
    assert.ok(view.getByText(/Purchased at Daydaze Motors/));
    assert.ok(view.getByText(/Ready to buy/));
    rtl.fireEvent.click(view.getByRole("button", { name: "Customize" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Customize" }));
    assert.equal(view.queryByLabelText("Rims"), null);
    view.rerender(
      createElement(CarPicker, {
        car: other,
        garage: ["quill-lite", "pebble", "arc-s"],
        coins: 0,
        onChange: () => {},
      }),
    );
    assert.ok(view.getByText(/From your collection/));
  });
  test("the dealer rechecks opening hours and routes purchase and repair buttons", () => {
    setDevHour(12);
    const buys: string[] = [];
    let repairs = 0;
    const view = rtl.render(
      createElement(DealershipPanel, {
        coins: 500,
        garage: ["quill-lite"],
        onBuy: (id) => buys.push(id),
        onRepair: () => {
          repairs++;
        },
        damage: 0.4,
        onTestDrive: () => {},
      }),
    );
    assert.ok(view.getByText("Ready to buy"));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Buy the Pebble for 140 coins" }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Repair your car for 80 coins" }),
    );
    assert.deepEqual(buys, ["pebble"]);
    assert.equal(repairs, 1);
    rtl.act(() => setDevHour(0));
    assert.ok(
      view
        .getByRole("button", { name: "Buy the Pebble for 140 coins" })
        .hasAttribute("disabled"),
    );
  });
  test("the dealership shows concrete model specs, affordability and a selected test drive", () => {
    const trials: string[] = [];
    const view = rtl.render(
      createElement(DealershipPanel, {
        coins: 0,
        garage: ["quill-lite"],
        onBuy: () => {},
        onRepair: () => {},
        damage: 0.4,
        onTestDrive: (id) => trials.push(id),
      }),
    );
    rtl.fireEvent.change(view.getByLabelText("Inspect a model"), {
      target: { value: "pebble" },
    });
    assert.ok(view.getByText(/km\/h top speed/));
    assert.ok(view.getByText("140 coins to go"));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Test drive at Speedway" }),
    );
    assert.deepEqual(trials, ["pebble"]);
    assert.ok(
      view
        .getByRole("button", { name: "Repair your car for 80 coins" })
        .hasAttribute("disabled"),
    );
    view.rerender(
      createElement(DealershipPanel, {
        coins: 1000,
        garage: ["quill-lite", "pebble"],
        onBuy: () => {},
        onRepair: () => {},
        damage: 0,
        onTestDrive: (id) => trials.push(id),
      }),
    );
    assert.ok(view.getByText("Already in your garage"));
  });
});
