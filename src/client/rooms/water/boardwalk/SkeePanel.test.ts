// Component coverage of the Arcade's ordinary and festival entry controls,
// live result display, preview isolation, and venue-exit cleanup.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, mock, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import { FESTIVALS } from "../../../../game/events/festivals/registry.ts";
import { BALLS } from "../../../../game/minigames/skeeBall.ts";
import { leave, press, ROLL_TIME, skee, tick } from "./session.ts";
import { prizeDesk } from "../../../ui/state/prizeDesk.ts";

const enabled = FESTIVALS.map((f) =>
  f.id === "boardwalk-fair" ? { ...f, status: "enabled" as const } : f,
);

describe("Skee-Ball festival panel", () => {
  let restoreDom: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let SkeePanel: typeof import("./SkeePanel.tsx").SkeePanel;
  // The test drives the existing session directly while React reads its store.
  // Stub frame requests so jsdom needs no renderer or real-time animation.
  const globals = [
    "location",
    "requestAnimationFrame",
    "cancelAnimationFrame",
  ] as const;
  const previous = globals.map(
    (name) =>
      [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  );
  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    ({ SkeePanel } = await import("./SkeePanel.tsx"));
    Object.defineProperties(globalThis, {
      location: { configurable: true, value: { search: "?date=2027-07-15" } },
      requestAnimationFrame: { configurable: true, value: () => 1 },
      cancelAnimationFrame: { configurable: true, value: () => {} },
    });
  });
  afterEach(async () => {
    rtl.cleanup();
    await Promise.resolve();
    leave();
    prizeDesk.set({ pending: null, queue: [] });
    mock.timers.reset();
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: { search: "?date=2027-07-15" },
    });
  });
  after(() => {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
    restoreDom();
  });

  test("planned content stays hidden without a dev preview, and ordinary play still starts", () => {
    const view = rtl.render(h(SkeePanel));
    assert.ok(!view.queryByRole("button", { name: "Play festival challenge" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Play Skee-Ball" }));
    assert.ok(view.getByRole("button", { name: "Set aim" }));
    assert.equal(skee.get().festival, null);
    rtl.fireEvent.click(view.getByRole("button", { name: "Set aim" }));
    assert.ok(view.getByRole("button", { name: "Roll!" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Roll!" }));
    assert.ok(view.getByRole("button", { name: "…" }));
    rtl.act(() => tick(skee.get().since + ROLL_TIME * 1000 + 1));
    assert.ok(view.getByRole("button", { name: "Set aim" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Walk away" }));
    assert.ok(view.getByRole("button", { name: "Play Skee-Ball" }));
  });

  test("the enabled festival preview shows the target, countdown, result and separate replay action", async () => {
    const view = rtl.render(h(SkeePanel, { definitions: enabled }));
    assert.ok(view.getByText(/180 points in 2 minutes/));
    assert.ok(view.getByText(/Preview · no progression/));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Play festival challenge" }),
    );
    assert.ok(view.getByText(/Preview · \d+ seconds left/));
    const started = skee.get().since;
    await rtl.act(async () => {
      let t = started;
      for (let i = 0; i < BALLS; i++) {
        press((t += 100), "aim");
        press((t += 550), "power");
        tick((t += ROLL_TIME * 1000 + 1));
      }
    });
    assert.ok(view.getByText("Preview result · Target reached!"));
    assert.equal(prizeDesk.get().pending, null);
    assert.ok(view.getByRole("button", { name: "Play regular game" }));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Play festival challenge" }),
    );
    assert.equal(skee.get().phase, "aim");
    view.unmount();
    await Promise.resolve();
    assert.equal(skee.get().festival?.state, "aborted");
    assert.equal(skee.get().phase, "off");
    assert.equal(prizeDesk.get().pending, null);
  });

  test("expired and abandoned rounds show status and ordinary play remains available", () => {
    const view = rtl.render(h(SkeePanel, { definitions: enabled }));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Play festival challenge" }),
    );
    rtl.act(() => tick(skee.get().since + 120_000));
    assert.match(view.getByRole("status").textContent ?? "", /time expired/);
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Play festival challenge" }),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Walk away" }));
    assert.match(view.getByRole("status").textContent ?? "", /challenge ended/);
    assert.ok(view.getByRole("button", { name: "Play Skee-Ball" }));
  });

  test("live practice shows a missed target without awarding and rechecks a stale entry", async () => {
    mock.timers.enable({ apis: ["Date"], now: Date.UTC(2027, 6, 15, 16) });
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: { search: "" },
    });
    const view = rtl.render(h(SkeePanel, { definitions: enabled }));
    // A stale button cannot admit after the shared date has reached the cutoff.
    mock.timers.setTime(Date.UTC(2027, 7, 1, 5));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Play festival challenge" }),
    );
    assert.equal(skee.get().phase, "off");
    mock.timers.setTime(Date.UTC(2027, 6, 15, 16));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Play festival challenge" }),
    );
    assert.ok(view.getByText(/Festival challenge · \d+ seconds left/));
    const started = skee.get().since;
    await rtl.act(async () => {
      let t = started;
      for (let i = 0; i < BALLS; i++) {
        press((t += 100), "aim");
        press((t += 100), "power");
        tick((t += ROLL_TIME * 1000 + 1));
      }
    });
    assert.ok(view.getByText("Festival result · Target missed."));
    assert.equal(prizeDesk.get().pending, null);
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Play regular game" }),
    );
    assert.equal(skee.get().festival, null);
  });
});
