// The shared reminder journal and HUD/news behavior across live, preview,
// expiry, reload-like reopens, opt-in, dismissal and score rotation.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, mock, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { FESTIVALS } from "../../../game/events/festivals/registry.ts";
import { festivalSchedule } from "../../../game/events/festivals/schedule.ts";

const definitions = FESTIVALS.filter(
  (f) => f.id === "holiday-market" || f.id === "new-years-eve",
).map((f) => ({ ...f, status: "enabled" as const }));
const rows = festivalSchedule(Date.UTC(2027, 11, 31, 20), "teen", definitions);
const storageSlot = "daydaze-festival-reminders-v1";
describe("Festival discovery and reminders", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let mod: typeof import("./festivalReminders.ts");
  let HUD: typeof import("./FestivalReminderHud.tsx").FestivalReminderNotice;
  let News: typeof import("./CityNews.tsx").CityNewsTicker;
  let map: typeof import("../../ui/state/cityMapRequest.ts");
  before(async () => {
    restore = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    mod = await import("./festivalReminders.ts");
    HUD = (await import("./FestivalReminderHud.tsx")).FestivalReminderNotice;
    News = (await import("./CityNews.tsx")).CityNewsTicker;
    map = await import("../../ui/state/cityMapRequest.ts");
  });
  after(() => restore());
  afterEach(() => {
    rtl.cleanup();
    window.localStorage.clear();
    mock.timers.reset();
    map.clearCityMapRequest();
  });
  test("opted-in reminder is seen once, never fired in a preview, and clears when expired", () => {
    for (const row of rows) mod.setFestivalReminder(row.occurrence.id, true);
    const view = rtl.render(h(HUD, { rows, source: "url-preview" }));
    assert.equal(view.queryByRole("status"), null);
    assert.match(window.localStorage.getItem(storageSlot) ?? "", /pending/);
    view.rerender(h(HUD, { rows, source: "live" }));
    assert.match(
      view.getByRole("status").textContent ?? "",
      /Holiday market.*New Year's Eve.*are on now/,
    );
    assert.doesNotMatch(
      window.localStorage.getItem(storageSlot) ?? "",
      /pending/,
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Dismiss" }));
    assert.equal(view.queryByRole("status"), null);
    view.unmount();
    const reopened = rtl.render(h(HUD, { rows, source: "live" }));
    assert.equal(reopened.queryByRole("status"), null);
    reopened.rerender(h(HUD, { rows: [], source: "live" }));
    assert.equal(window.localStorage.getItem(storageSlot), "{}");
  });
  test("single notice clears if the occurrence expires, and external preference changes are observed", () => {
    const id = rows[0].occurrence.id;
    const view = rtl.render(h(HUD, { rows, source: "live" }));
    assert.equal(view.queryByRole("status"), null);
    rtl.act(() => {
      window.localStorage.setItem(
        storageSlot,
        JSON.stringify({ [id]: "pending" }),
      );
      window.dispatchEvent(
        new window.StorageEvent("storage", { key: storageSlot }),
      );
    });
    assert.match(view.getByRole("status").textContent ?? "", /is on now/);
    view.rerender(h(HUD, { rows: [], source: "live" }));
    assert.equal(view.queryByRole("status"), null);
  });
  test("festival news has a map shortcut, rotates to actual score headlines and can be dismissed", () => {
    let rotate: (() => void) | undefined;
    const timer = mock.method(
      window,
      "setInterval",
      (handler: TimerHandler) => {
        if (typeof handler === "function")
          rotate = () => {
            Reflect.apply(handler, window, []);
          };
        return 1;
      },
    );
    const clear = mock.method(window, "clearInterval", () => {});
    const view = rtl.render(
      h(News, {
        festivalNews: ["Holiday market is on now."],
        scoreNews: ["A leads the board."],
      }),
    );
    assert.ok(view.getByRole("note", { name: "City news" }));
    const read = rtl.renderHook(() => map.useCityMapRequest());
    rtl.fireEvent.click(view.getByRole("button", { name: "City map" }));
    assert.equal(read.result.current, true);
    assert.ok(rotate);
    rtl.act(() => rotate?.());
    assert.ok(view.getByText("A leads the board."));
    assert.equal(view.queryByRole("button", { name: "City map" }), null);
    rtl.fireEvent.click(view.getByRole("button", { name: "Hide city news" }));
    assert.equal(view.queryByRole("note"), null);
    view.unmount();
    timer.mock.restore();
    clear.mock.restore();
  });
});
