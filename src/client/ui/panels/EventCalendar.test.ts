// Component test for EventCalendar: renders the Marina Derby row with
// "at Starboard Marina" and either its countdown or "on now" status.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, mock, test } from "node:test";
import { installDom } from "../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type CalMod = typeof import("./EventCalendar.tsx");

// Suite-scoped hooks so DOM globals do not leak into other files under --test-isolation=none.
describe("EventCalendar", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let cal: CalMod;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    cal = await import("./EventCalendar.tsx");
  });
  after(() => restoreDom());
  afterEach(() => {
    rtl.cleanup();
    mock.timers.reset();
  });

  test("renders an upcoming Marina Derby row with place and countdown", () => {
    // Saturday 2026-12-19 15:00 UTC -> Marina Derby opens in 1h 0m
    mock.timers.enable({
      apis: ["Date"],
      now: Date.UTC(2026, 11, 19, 15, 0, 0),
    });
    const view = rtl.render(h(cal.EventCalendar));
    const items = [...view.container.querySelectorAll("li")];
    const derby = items.find((li) => li.textContent?.includes("Marina Derby"));
    assert.ok(derby, "expected a Marina Derby row");
    assert.equal(derby.getAttribute("data-on"), "false");
    assert.match(derby.textContent ?? "", /at Starboard Marina/);
    assert.match(derby.textContent ?? "", /in 1h 0m/);
  });

  test("renders an active Marina Derby row with on now and time left", () => {
    // Saturday 2026-12-19 16:15 UTC -> Marina Derby is on with 45m left
    mock.timers.enable({
      apis: ["Date"],
      now: Date.UTC(2026, 11, 19, 16, 15, 0),
    });
    const view = rtl.render(h(cal.EventCalendar));
    const items = [...view.container.querySelectorAll("li")];
    const derby = items.find((li) => li.textContent?.includes("Marina Derby"));
    assert.ok(derby, "expected a Marina Derby row");
    assert.equal(derby.getAttribute("data-on"), "true");
    assert.match(derby.textContent ?? "", /at Starboard Marina/);
    assert.match(derby.textContent ?? "", /on now · 45m left/);
  });
});
