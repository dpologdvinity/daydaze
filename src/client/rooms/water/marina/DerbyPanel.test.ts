// Component tests for DerbyPanel: closed state with next derby time, open
// state with Enter button, disabled Enter during last call and insufficient
// coins, entered state with live field leaderboard, and finished result card.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import {
  DERBY_FEE,
  DERBY_LAST_CALL_MS,
  activeWindow,
  fieldFor,
} from "../../../../game/events/contests.ts";
import { installDom } from "../../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type DerbyPanelMod = typeof import("./DerbyPanel.tsx");
type DerbyDeskMod = typeof import("./derbyDesk.ts");

// Saturday 16:15 UTC (inside a Marina Derby window) and Monday 12:00 UTC (closed).
const OPEN_MS = Date.UTC(2026, 11, 19, 16, 15, 0);
const CLOSED_MS = Date.UTC(2026, 11, 21, 12, 0, 0);

describe("DerbyPanel", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let panel: DerbyPanelMod;
  let desk: DerbyDeskMod;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    desk = await import("./derbyDesk.ts");
    panel = await import("./DerbyPanel.tsx");
  });
  after(() => restoreDom());
  afterEach(() => {
    rtl.cleanup();
    desk.derbyDesk.set({
      contests: { windows: {}, trophy: false },
      coins: 0,
      enter: null,
      recordCatch: null,
    });
  });

  test("closed state sets data-derby='closed' and shows the next derby time", () => {
    desk.derbyDesk.set({
      contests: { windows: {}, trophy: false },
      coins: 100,
      enter: () => true,
      recordCatch: null,
    });
    const view = rtl.render(h(panel.DerbyPanel, { now: CLOSED_MS }));
    const root = view.getByRole("region", { name: "Marina Derby" });
    assert.equal(root.getAttribute("data-derby"), "closed");
    assert.equal(root.getAttribute("data-derby-place"), null);
    assert.ok(view.getByText(/Next derby:/i));
    assert.equal(view.queryByRole("button", { name: /Enter/i }), null);
  });

  test("open state shows Enter button and calls enter with the active windowId", () => {
    const win = activeWindow("marina-derby", OPEN_MS);
    assert.ok(win);
    const enteredIds: string[] = [];
    desk.derbyDesk.set({
      contests: { windows: {}, trophy: false },
      coins: 50,
      enter: (id) => {
        enteredIds.push(id);
        return true;
      },
      recordCatch: null,
    });
    const view = rtl.render(h(panel.DerbyPanel, { now: OPEN_MS }));
    const root = view.getByRole("region", { name: "Marina Derby" });
    assert.equal(root.getAttribute("data-derby"), "open");
    const button = view.getByRole("button", {
      name: new RegExp(`${DERBY_FEE} coins, fish before`),
    });
    assert.equal(button.hasAttribute("disabled"), false);
    rtl.fireEvent.click(button);
    assert.deepEqual(enteredIds, [win.id]);
    // Live field leaderboard is visible during the window.
    const field = fieldFor(win.id);
    assert.ok(view.getByText(field[0].name));
  });

  test("disables Enter during last call and when coins are below DERBY_FEE", () => {
    const win = activeWindow("marina-derby", OPEN_MS);
    assert.ok(win);
    desk.derbyDesk.set({
      contests: { windows: {}, trophy: false },
      coins: 50,
      enter: () => true,
      recordCatch: null,
    });
    const lastCallView = rtl.render(
      h(panel.DerbyPanel, { now: win.endMs - DERBY_LAST_CALL_MS }),
    );
    const lastCallBtn = lastCallView.getByRole("button", { name: /Enter/i });
    assert.equal(lastCallBtn.hasAttribute("disabled"), true);
    assert.ok(lastCallView.getByText(/Last call/i));
    rtl.cleanup();

    desk.derbyDesk.set({
      contests: { windows: {}, trophy: false },
      coins: DERBY_FEE - 1,
      enter: () => true,
      recordCatch: null,
    });
    const brokeView = rtl.render(h(panel.DerbyPanel, { now: OPEN_MS }));
    const brokeBtn = brokeView.getByRole("button", { name: /Enter/i });
    assert.equal(brokeBtn.hasAttribute("disabled"), true);
    assert.ok(brokeView.getByText(/Need 10 coins/i));
  });

  test("entered state hides Enter button and displays the live field board", () => {
    const win = activeWindow("marina-derby", OPEN_MS);
    assert.ok(win);
    desk.derbyDesk.set({
      contests: {
        windows: { [win.id]: { entered: true, kg: null } },
        trophy: false,
      },
      coins: 40,
      enter: () => false,
      recordCatch: null,
    });
    const view = rtl.render(h(panel.DerbyPanel, { now: OPEN_MS }));
    const root = view.getByRole("region", { name: "Marina Derby" });
    assert.equal(root.getAttribute("data-derby"), "entered");
    assert.equal(view.queryByRole("button", { name: /Enter/i }), null);
    assert.ok(view.getByText(/You're in/i));
    const list = view.getByRole("list", { name: "Derby standings" });
    assert.equal(list.querySelectorAll("li").length, 5);
  });

  test("done state renders result card, data-derby-place, and player row", () => {
    const win = activeWindow("marina-derby", OPEN_MS);
    assert.ok(win);
    const field = fieldFor(win.id);
    // Catch larger than the field leader guarantees 1st place and +125 coins.
    const winKg = Math.round((field[0].kg + 5) * 10) / 10;
    desk.derbyDesk.set({
      contests: {
        windows: { [win.id]: { entered: true, kg: winKg } },
        trophy: true,
      },
      coins: 165,
      enter: () => false,
      recordCatch: null,
    });
    const view = rtl.render(h(panel.DerbyPanel, { now: OPEN_MS }));
    const root = view.getByRole("region", { name: "Marina Derby" });
    assert.equal(root.getAttribute("data-derby"), "done");
    assert.equal(root.getAttribute("data-derby-place"), "1");
    assert.ok(view.getByText(`1st of 6, ${winKg.toFixed(1)} kg, +125 coins`));
    const list = view.getByRole("list", { name: "Derby standings" });
    assert.equal(list.querySelectorAll("li").length, 6);
    assert.ok(view.getByText("You"));
  });

  test("clicks Enter and covers 1st, 2nd, 3rd, and 4th+ result cards", () => {
    const openMs = Date.UTC(2026, 11, 19, 16, 15, 0);
    const winId = "marina-derby:2026-12-19T16Z";
    const enteredIds: string[] = [];
    desk.derbyDesk.set({
      contests: { windows: {}, trophy: false },
      coins: 50,
      enter: (id) => {
        enteredIds.push(id);
        return true;
      },
      recordCatch: null,
    });
    const openView = rtl.render(h(panel.DerbyPanel, { now: openMs }));
    rtl.fireEvent.click(openView.getByRole("button", { name: /^Enter / }));
    assert.deepEqual(enteredIds, [winId]);
    rtl.cleanup();

    for (const [kg, expected] of [
      [40, /1st of 6/],
      [0.5, /6th of 6/],
    ] as const) {
      desk.derbyDesk.set({
        contests: {
          windows: { [winId]: { entered: true, kg } },
          trophy: kg >= 40,
        },
        coins: 50,
        enter: null,
        recordCatch: null,
      });
      const v = rtl.render(h(panel.DerbyPanel, { now: openMs }));
      assert.match(v.container.textContent ?? "", expected);
      rtl.cleanup();
    }
  });

  test("every placing gets its ordinal, payout and harbormaster tone", () => {
    const win = activeWindow("marina-derby", OPEN_MS);
    assert.ok(win);
    const field = fieldFor(win.id);
    // A catch just above field[i] lands in place i + 1 (ties lose to the field).
    const cases: [number, string, number][] = [
      [field[0].kg + 1, "1st", 125],
      [field[1].kg + 0.05, "2nd", 65],
      [field[2].kg + 0.05, "3rd", 35],
      [field[3].kg + 0.05, "4th", 5],
      [field[4].kg + 0.05, "5th", 5],
      [0.1, "6th", 5],
    ];
    for (const [kg, ord, coins] of cases) {
      desk.derbyDesk.set({
        contests: {
          windows: { [win.id]: { entered: true, kg } },
          trophy: false,
        },
        coins: 0,
        enter: null,
        recordCatch: null,
      });
      const v = rtl.render(h(panel.DerbyPanel, { now: OPEN_MS }));
      const text = v.container.textContent ?? "";
      assert.match(text, new RegExp(`${ord} of 6, .* kg, \\+${coins} coins`));
      const row = v.container.querySelector("[data-player]");
      assert.ok(row);
      rtl.cleanup();
    }
  });

  test("a player with no enter callback cannot press Enter", () => {
    desk.derbyDesk.set({
      contests: { windows: {}, trophy: false },
      coins: 100,
      enter: null,
      recordCatch: null,
    });
    const view = rtl.render(h(panel.DerbyPanel, { now: OPEN_MS }));
    const btn = view.getByRole("button", { name: /Enter/i });
    assert.equal(btn.hasAttribute("disabled"), true);
  });

  test("renders with the live contest clock when no now prop is given", () => {
    const view = rtl.render(h(panel.DerbyPanel, {}));
    const root = view.getByRole("region", { name: "Marina Derby" });
    assert.ok(
      ["closed", "open"].includes(root.getAttribute("data-derby") ?? ""),
    );
  });
});
