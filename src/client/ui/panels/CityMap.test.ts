// Component test for the city map: bus stop and venue pins are keyboard
// accessible (role=button, focusable, Enter/Space travel) and honor the
// courier-run lock.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { CITY_BOUNDS } from "../../../game/city/layout.ts";
import { BUS_STOPS } from "../../../game/city/traffic/transit.ts";

import { challengeMapTarget } from "../../city/events/cityChallengeSession.ts";
type Rtl = typeof import("@testing-library/react");

describe("CityMap marker keyboard access", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let h: typeof import("react").createElement;
  let CityMap: typeof import("./CityMap.tsx").CityMap;

  before(async () => {
    restoreDom = installDom();
    // The map's drag and double-click handlers use `instanceof Element`.
    Object.defineProperty(globalThis, "Element", {
      value: window.Element,
      configurable: true,
    });
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    ({ CityMap } = await import("./CityMap.tsx"));
  });
  after(() => {
    Reflect.deleteProperty(globalThis, "Element");
    restoreDom();
  });
  afterEach(() => rtl.cleanup());

  function mount(onGo: (s: unknown) => void): HTMLElement {
    const view = rtl.render(
      h(CityMap, {
        onGo,
        onClose: () => {},
        challenges: { day: 0, done: [] },
      }),
    );
    return view.container;
  }

  test("challenge destination is a non-travel marker on the city map", () => {
    const calls: unknown[] = [];
    challengeMapTarget.set({
      event: { kind: "blackout", slot: 1000, where: [44, 14], left: 100 },
    });
    try {
      const root = mount((spawn) => calls.push(spawn));
      const marker = root.querySelector(
        '[aria-label="Downtown Plaza substation"]',
      );
      assert.ok(marker);
      assert.equal(marker.getAttribute("role"), "img");
      const [x0, z0] = CITY_BOUNDS[0];
      const circle = marker.querySelector("circle");
      assert.ok(circle);
      assert.equal(Number(circle.getAttribute("cx")), 44 - x0);
      assert.equal(Number(circle.getAttribute("cy")), 14 - z0);
      rtl.fireEvent.click(marker);
      assert.deepEqual(calls, []);
    } finally {
      rtl.act(() => challengeMapTarget.set({ event: null }));
    }
  });

  test("bus stop and venue pins are focusable buttons", () => {
    const root = mount(() => {});
    for (const sel of [".city-map-bus", ".city-map-pin"]) {
      const el = root.querySelector(sel);
      assert.ok(el, sel);
      assert.equal(el.getAttribute("role"), "button");
      assert.equal(el.getAttribute("tabindex"), "0");
      assert.ok(el.getAttribute("aria-label"));
    }
  });

  test("Enter and Space on a pin call onGo; other keys do not", () => {
    const calls: unknown[] = [];
    const root = mount((s) => calls.push(s));
    const pin = root.querySelector(".city-map-pin");
    assert.ok(pin);
    rtl.fireEvent.keyDown(pin, { key: "a" });
    assert.equal(calls.length, 0);
    rtl.fireEvent.keyDown(pin, { key: "Enter" });
    rtl.fireEvent.keyDown(pin, { key: " " });
    assert.equal(calls.length, 2);
  });

  test("Enter on a bus stop travels to its stop", () => {
    const calls: unknown[] = [];
    const root = mount((s) => calls.push(s));
    const bus = root.querySelector(".city-map-bus");
    assert.ok(bus);
    rtl.fireEvent.keyDown(bus, { key: "Enter" });
    assert.deepEqual(calls, [
      { position: BUS_STOPS[0].at, yaw: BUS_STOPS[0].yaw },
    ]);
  });

  test("vector layer, zoom controls, Escape and close button work", () => {
    let closed = 0;
    const view = rtl.render(
      h(CityMap, {
        onGo: () => {},
        onClose: () => closed++,
        challenges: { day: 0, done: [] },
      }),
    );
    const root = view.container;
    const vector = [...root.querySelectorAll("button")].find(
      (b) => b.textContent === "Map",
    );
    assert.ok(vector);
    rtl.fireEvent.click(vector);
    for (const label of ["Zoom in", "Zoom out", "Reset zoom"]) {
      const b = root.querySelector(`[aria-label="${label}"]`);
      // "Reset zoom" only renders once zoomed; the other two always exist.
      if (b) rtl.fireEvent.click(b);
      else assert.equal(label, "Reset zoom");
    }
    // Markers still render and stay keyboard reachable in the vector layer.
    assert.ok(root.querySelector(".city-map-pin[tabindex='0']"));
    rtl.fireEvent.keyDown(window, { key: "Escape" });
    assert.equal(closed, 1);
  });

  test("wheel zoom reveals detail and a drag pans without errors", () => {
    const root = mount(() => {});
    const canvas = root.querySelector(".city-map-canvas");
    assert.ok(canvas);
    Object.assign(canvas, { setPointerCapture: () => {} });
    const map = [...root.querySelectorAll("button")].find(
      (b) => b.textContent === "Map",
    );
    assert.ok(map);
    // Both layers, at every detail threshold.
    for (const layer of [undefined, map]) {
      if (layer) rtl.fireEvent.click(layer);
      for (let i = 0; i < 8; i++) rtl.fireEvent.wheel(canvas, { deltaY: -1 });
      rtl.fireEvent.doubleClick(canvas, { clientX: 5, clientY: 5 });
      rtl.fireEvent.pointerDown(canvas, { clientX: 0, clientY: 0 });
      rtl.fireEvent.pointerMove(canvas, { clientX: 20, clientY: 20 });
      rtl.fireEvent.pointerUp(canvas);
      assert.equal(canvas.getAttribute("data-zoomed"), "true");
      for (let i = 0; i < 12; i++) rtl.fireEvent.wheel(canvas, { deltaY: 1 });
      assert.equal(canvas.getAttribute("data-zoomed"), "false");
    }
  });
});
