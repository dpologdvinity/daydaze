// Component test for EventCalendar: renders the Marina Derby row with
// "at Starboard Marina" and either its countdown or "on now" status.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, mock, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { FESTIVALS } from "../../../game/events/festivals/registry.ts";
import { festivalPreviewSchedule } from "../../../game/events/festivals/schedule.ts";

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
  test("ordinary live play still shows weekly and quick rows without unreleased festivals", () => {
    const view = rtl.render(h(cal.EventCalendar));
    assert.ok(view.getByRole("region", { name: "Annual festivals" }));
    assert.ok(view.getByText("Halloween night"));
    assert.equal(view.queryByText("Haunted October"), null);
    assert.ok(view.getByText("Events this week"));
    assert.ok(view.getByText("Y2K night"));
    assert.ok(view.getByText("Pride night"));
    assert.ok(view.getByText("Fireworks"));
  });

  test("the Velvet Room card shows the costume gala only during the reserved session", () => {
    mock.timers.enable({ apis: ["Date"], now: Date.UTC(2027, 9, 31, 23) });
    const view = rtl.render(h(cal.ClubNightTicker, { room: "velvet-room" }));
    assert.equal(
      view.container.querySelector("[data-night]")?.getAttribute("data-night"),
      "halloween-night",
    );
    assert.ok(view.getByText("Halloween costume gala is on!"));
    view.rerender(h(cal.ClubNightTicker, { room: "back-room" }));
    assert.equal(view.queryByText("Halloween costume gala is on!"), null);
  });

  test("annual rows show dates, location, accessible countdown and explicit preview state", () => {
    const definitions = FESTIVALS.filter(
      (f) => f.id === "holiday-market" || f.id === "halloween-night",
    ).map((f) => ({
      ...f,
      status:
        f.id === "holiday-market" ? ("enabled" as const) : ("planned" as const),
    }));
    const rows = festivalPreviewSchedule(
      Date.UTC(2027, 11, 31, 20),
      "teen",
      true,
      definitions,
    );
    const view = rtl.render(
      h(cal.AnnualFestivalCalendar, { rows, source: "dev-preview" }),
    );
    const region = view.getByRole("region", { name: "Annual festivals" });
    assert.match(region.textContent ?? "", /Preview/);
    assert.match(region.textContent ?? "", /New York/);
    const items = [...region.querySelectorAll("li")];
    assert.equal(items.length, 2);
    assert.equal(items[0].getAttribute("data-on"), "true");
    assert.match(items[0].textContent ?? "", /Holiday market/);
    assert.match(items[0].textContent ?? "", /Dec 1, 2027/);
    assert.match(items[0].textContent ?? "", /Jan 6, 2028/);
    assert.match(items[0].textContent ?? "", /Plaza/);
    assert.match(items[0].textContent ?? "", /Ends in .*days/);
    assert.equal(items[1].getAttribute("data-on"), "false");
    assert.match(items[1].textContent ?? "", /Halloween night/);
    assert.match(items[1].textContent ?? "", /Planned/);
    assert.match(items[1].textContent ?? "", /Oct 31, 2028/);
    assert.match(items[1].textContent ?? "", /7:00 PM/);
    assert.match(items[1].textContent ?? "", /11:00 PM/);
    assert.match(items[1].textContent ?? "", /Starts in .*days/);
    assert.equal(
      view.getByRole("list", { name: "Annual festival dates" }).tabIndex,
      0,
    );
    assert.equal(region.querySelector("[aria-live]"), null);
    assert.ok(region.querySelector('time[datetime="2027-12-01"]'));
  });

  test("an empty annual section is absent", () => {
    const view = rtl.render(
      h(cal.AnnualFestivalCalendar, { rows: [], source: "live" }),
    );
    assert.equal(
      view.queryByRole("region", { name: "Annual festivals" }),
      null,
    );
  });
});
