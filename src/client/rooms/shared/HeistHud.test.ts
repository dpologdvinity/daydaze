// Component tests for HeistHud and SafeModal using the shared jsdom helper.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { installDom } from "../../test-dom.ts";
import {
  completeSafeCrack,
  grantKeycard,
  heistCallbacks,
  heistDesk,
  openSafeModal,
  resetHeistDesk,
  setNearSafe,
  setPickpocketPrompt,
  triggerHeistGrapple,
} from "./heistDesk.ts";

describe("HeistHud and SafeModal", () => {
  let restore: () => void;
  let origRaf: typeof globalThis.requestAnimationFrame | undefined;
  let origCaf: typeof globalThis.cancelAnimationFrame | undefined;
  let createElement: typeof import("react").createElement;
  let act: typeof import("@testing-library/react").act;
  let render: typeof import("@testing-library/react").render;
  let cleanup: typeof import("@testing-library/react").cleanup;
  let fireEvent: typeof import("@testing-library/react").fireEvent;
  let HeistHud: typeof import("./HeistHud.tsx").HeistHud;

  before(async () => {
    restore = installDom();
    origRaf = globalThis.requestAnimationFrame;
    origCaf = globalThis.cancelAnimationFrame;
    let ranRaf = false;
    globalThis.requestAnimationFrame = (cb) => {
      if (!ranRaf) {
        ranRaf = true;
        cb(performance.now() + 1200);
      }
      return 1;
    };
    globalThis.cancelAnimationFrame = () => {};
    const react = await import("react");
    createElement = react.createElement;
    const tl = await import("@testing-library/react");
    act = tl.act;
    render = tl.render;
    cleanup = tl.cleanup;
    fireEvent = tl.fireEvent;
    ({ HeistHud } = await import("./HeistHud.tsx"));
  });

  afterEach(() => {
    cleanup();
    resetHeistDesk();
    heistCallbacks.onPayout = null;
    heistCallbacks.onAlarm = null;
    heistCallbacks.onEject = null;
    heistCallbacks.onNotice = null;
  });

  after(() => {
    if (origRaf) globalThis.requestAnimationFrame = origRaf;
    else Reflect.deleteProperty(globalThis, "requestAnimationFrame");
    if (origCaf) globalThis.cancelAnimationFrame = origCaf;
    else Reflect.deleteProperty(globalThis, "cancelAnimationFrame");
    restore();
  });

  it("renders nothing outside heist rooms and shows pickpocket/safe controls when active", () => {
    const idle = render(createElement(HeistHud, { room: "plaza" }));
    assert.equal(idle.container.innerHTML, "");
    cleanup();

    setPickpocketPrompt({ label: "VIP Dancer", progress: 0.4 });
    setNearSafe("velvet-room");
    const active = render(createElement(HeistHud, { room: "velvet-room" }));
    const pickBtn = active.getByRole("button", { name: /VIP Dancer/i });
    assert.ok(active.getByText(/40%/));
    assert.ok(active.getByText(/Inspect Safe/));

    fireEvent.pointerDown(pickBtn);
    assert.equal(heistDesk.get().pickpocketHeld, true);
    fireEvent.pointerUp(pickBtn);
    assert.equal(heistDesk.get().pickpocketHeld, false);

    fireEvent.pointerDown(pickBtn);
    fireEvent.pointerLeave(pickBtn);
    assert.equal(heistDesk.get().pickpocketHeld, false);

    act(() => {
      grantKeycard("velvet-room");
    });
    assert.ok(active.getByText(/Keycard lifted/i));
    fireEvent.click(active.getByRole("button", { name: /Crack Safe/i }));
    assert.equal(heistDesk.get().openSafe, "velvet-room");
  });

  it("shows escape banner when carrying loot inside a heist room", () => {
    completeSafeCrack("velvet-room", 350, 35);
    const view = render(createElement(HeistHud, { room: "velvet-room" }));
    assert.ok(view.getByText(/Escape to the exit/i));
    assert.ok(view.getByText(/\+350 coins/i));
  });

  it("shows SafeModal and handles button presses, keyboard Escape, and alarm on two misses", () => {
    grantKeycard("arcade-bar");
    openSafeModal("arcade-bar");
    const view = render(createElement(HeistHud, { room: "arcade-bar" }));
    assert.ok(view.getByRole("dialog", { name: /Cash Cage Safe/i }));

    fireEvent.keyDown(window, { key: "Escape" });
    assert.equal(heistDesk.get().openSafe, null);

    // Reopen and miss twice immediately (far before the first 1100ms beat) to trip alarm.
    act(() => {
      openSafeModal("arcade-bar");
    });
    fireEvent.keyDown(window, { key: " " });
    assert.ok(view.getByText(/Streak misses: 1 \/ 2/i));
    fireEvent.click(view.getByRole("button", { name: /Crack Tumbler/i }));
    assert.equal(heistDesk.get().grapple?.reason, "alarm");
  });

  it("cracks a safe on clean beat hits using Enter and queues pending loot", () => {
    const origNow = performance.now.bind(performance);
    let clock = 0;
    performance.now = () => clock;
    try {
      grantKeycard("arcade-bar");
      openSafeModal("arcade-bar");
      render(createElement(HeistHud, { room: "arcade-bar" }));
      for (const beat of [1100, 2200, 3300]) {
        clock = beat;
        fireEvent.keyDown(window, { key: "Enter" });
      }
      assert.equal(heistDesk.get().openSafe, null);
      assert.equal(heistDesk.get().pendingLoot?.room, "arcade-bar");
      assert.equal(heistDesk.get().pendingLoot?.coins, 350);
    } finally {
      performance.now = origNow;
    }
  });

  it("shows bouncer grapple overlay with seized loot and lets the player leave immediately", () => {
    let ejected = false;
    heistCallbacks.onEject = () => {
      ejected = true;
    };
    completeSafeCrack("yacht", 450, 45);
    triggerHeistGrapple("yacht", "laser");
    const view = render(createElement(HeistHud, { room: "yacht" }));
    assert.ok(view.getByRole("alert", { name: /Bouncer Grapple/i }));
    assert.ok(view.getByText(/infrared beam/i));
    assert.ok(view.getByText(/Loot seized: 450 coins/i));
    fireEvent.click(view.getByRole("button", { name: /Leave now/i }));
    assert.equal(ejected, true);
    assert.equal(heistDesk.get().grapple, null);
  });
});
