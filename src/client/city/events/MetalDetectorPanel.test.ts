// React component tests for MetalDetectorPanel: claiming the free detector,
// accessible non-audio signal readout, skill-based dig prompt in reach, and
// journal rendering for discovered vs undiscovered buried treasures.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { installDom } from "../../test-dom.ts";
import { dayOf } from "../../../game/economy/challenges.ts";
import {
  activeSitesForDay,
  claimDetector,
  emptyMetalDetecting,
  TREASURES,
} from "../../../game/hobbies/metalDetecting.ts";

describe("MetalDetectorPanel", () => {
  let restoreDom: () => void;
  let createElement: typeof import("react").createElement;
  let render: typeof import("@testing-library/react").render;
  let fireEvent: typeof import("@testing-library/react").fireEvent;
  let cleanup: typeof import("@testing-library/react").cleanup;
  let act: typeof import("@testing-library/react").act;
  let MetalDetectorPanel: typeof import("./MetalDetectorPanel.tsx").MetalDetectorPanel;
  let metalDetectingDesk: typeof import("./metalDetectingDesk.ts").metalDetectingDesk;

  before(async () => {
    restoreDom = installDom();
    ({ createElement } = await import("react"));
    ({ render, fireEvent, cleanup, act } =
      await import("@testing-library/react"));
    ({ MetalDetectorPanel } = await import("./MetalDetectorPanel.tsx"));
    ({ metalDetectingDesk } = await import("./metalDetectingDesk.ts"));
  });

  after(() => {
    cleanup();
    restoreDom();
  });

  it("offers the detector only after the city provides a live position reader", async () => {
    const { ActionDock } = await import("../../ui/hud/ActionDock.tsx");
    const { MetalDetectorAction } = await import("./MetalDetectorAction.tsx");
    const first = activeSitesForDay(dayOf(Date.now()), "clear")[0];
    metalDetectingDesk.set({
      open: false,
      state: emptyMetalDetecting(),
      position: null,
      readPosition: null,
    });
    const view = render(
      createElement(ActionDock, null, createElement(MetalDetectorAction)),
    );
    assert.equal(view.queryByRole("button", { name: "Get detector" }), null);
    act(() =>
      metalDetectingDesk.set({ readPosition: () => first.site.position }),
    );
    fireEvent.click(view.getByRole("button", { name: "Get detector" }));
    assert.deepEqual(metalDetectingDesk.get().position, first.site.position);
    assert.equal(metalDetectingDesk.get().open, true);
    fireEvent.click(view.getByRole("button", { name: "Close detector" }));
    assert.equal(metalDetectingDesk.get().open, false);
    view.unmount();
  });

  it("renders nothing when closed and shows free detector claim when open", () => {
    metalDetectingDesk.set({
      open: false,
      state: emptyMetalDetecting(),
      position: null,
      claim: null,
      recover: null,
    });
    const closed = render(createElement(MetalDetectorPanel));
    assert.equal(closed.container.textContent, "");
    closed.unmount();

    let claimed = false;
    metalDetectingDesk.set({
      open: true,
      state: emptyMetalDetecting(),
      claim: () => {
        claimed = true;
      },
    });
    const opened = render(createElement(MetalDetectorPanel));
    const btn = opened.getByRole("button", { name: "Claim free detector" });
    fireEvent.click(btn);
    assert.equal(claimed, true);
    opened.unmount();
  });

  it("shows accessible visual signal without audio and starts dig when in reach", () => {
    const active = activeSitesForDay(dayOf(Date.now()), "clear");
    const first = active[0];
    assert.ok(first);
    const t = TREASURES[0];
    metalDetectingDesk.set({
      open: true,
      muted: true,
      condition: "clear",
      position: first.site.position,
      readPosition: () => first.site.position,
      state: { ...claimDetector(emptyMetalDetecting()), journal: [t.id] },
      recover: () => t,
    });
    const view = render(createElement(MetalDetectorPanel));
    assert.match(view.container.textContent ?? "", /Dig spot reached!/);
    assert.match(view.container.textContent ?? "", /100%/);
    assert.match(view.container.textContent ?? "", /HERE/);
    assert.match(view.container.textContent ?? "", /visual mode/);
    assert.match(view.container.textContent ?? "", new RegExp(t.title));
    assert.ok(
      view.getByRole("progressbar", { name: "Detector signal strength" }),
    );
    fireEvent.click(view.getByRole("button", { name: "Dig here" }));
    assert.ok(view.getByRole("button", { name: "Probe now" }));
    fireEvent.click(view.getByRole("button", { name: "Close metal detector" }));
    assert.equal(metalDetectingDesk.get().open, false);
    view.unmount();
  });

  it("recovers only after successful probes and cancels an interrupted dig", async () => {
    const first = activeSitesForDay(dayOf(Date.now()), "clear")[0];
    const treasure = first.treasure;
    let callback: FrameRequestCallback | undefined;
    Object.defineProperty(window, "requestAnimationFrame", {
      configurable: true,
      value: (fn: FrameRequestCallback) => {
        callback = fn;
        return 1;
      },
    });
    Object.defineProperty(window, "cancelAnimationFrame", {
      configurable: true,
      value: () => {
        callback = undefined;
      },
    });
    let live = true;
    let recoveries = 0;
    metalDetectingDesk.set({
      open: true,
      muted: true,
      state: claimDetector(emptyMetalDetecting()),
      position: first.site.position,
      readPosition: () => (live ? first.site.position : null),
      condition: "clear",
      recover: (dig) => {
        assert.equal(dig.status, "succeeded");
        recoveries++;
        return treasure;
      },
    });
    const view = render(createElement(MetalDetectorPanel));
    const click = (name: string) =>
      fireEvent.click(view.getByRole("button", { name }));
    const probe = async (hit: boolean) => {
      const sweet = view.container.querySelector<HTMLElement>(".md-dig-sweet");
      assert.ok(sweet && callback);
      const middle =
        parseFloat(sweet.style.left) + parseFloat(sweet.style.width) / 2;
      const next = callback;
      await act(async () =>
        next(performance.now() + (hit ? middle / 100 : 0) * 1400),
      );
      click("Probe now");
    };
    click("Dig here");
    live = false;
    click("Probe now");
    assert.equal(recoveries, 0);
    assert.match(view.getByRole("status").textContent ?? "", /interrupted/);
    live = true;
    click("Dig here");
    await probe(false);
    await probe(false);
    assert.match(view.getByRole("status").textContent ?? "", /Missed/);
    click("Dig here");
    await probe(true);
    await probe(true);
    assert.equal(recoveries, 1);
    assert.match(view.getByRole("status").textContent ?? "", /Recovered/);
    click("Dig here");
    await act(async () => metalDetectingDesk.set({ position: null }));
    assert.equal(view.queryByRole("button", { name: "Probe now" }), null);
    view.unmount();
    Reflect.deleteProperty(window, "requestAnimationFrame");
    Reflect.deleteProperty(window, "cancelAnimationFrame");
  });
  it("unmuted detector schedules a proximity ping and stops it when closed", (t) => {
    const first = activeSitesForDay(dayOf(Date.now()), "clear")[0];
    let callback: TimerHandler | undefined;
    let stopped = false;
    t.mock.method(window, "setInterval", (handler: TimerHandler) => {
      callback = handler;
      return 42;
    });
    t.mock.method(window, "clearInterval", (id: number) => {
      if (id === 42) stopped = true;
    });
    metalDetectingDesk.set({
      open: true,
      muted: false,
      state: claimDetector(emptyMetalDetecting()),
      condition: "clear",
      position: first.site.position,
      readPosition: () => first.site.position,
    });
    const view = render(createElement(MetalDetectorPanel));
    assert.equal(typeof callback, "function");
    if (typeof callback === "function") Reflect.apply(callback, undefined, []);
    fireEvent.click(view.getByRole("button", { name: "Close metal detector" }));
    assert.equal(stopped, true);
    view.unmount();
  });
});
