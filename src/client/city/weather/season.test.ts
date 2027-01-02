// The shared festival/season date uses the live server-adjusted clock and
// deterministic preview inputs. Hook refreshes stop when their consumer leaves.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, mock, test } from "node:test";
import { resetServerClock, syncServerClock } from "../../../game/core/clock.ts";
import { installDom } from "../../test-dom.ts";
import {
  readCityDateSnapshot,
  resolveCityDateSnapshot,
  setDevDate,
  setDevFestivalTime,
  getDevDate,
  getDevFestivalTime,
} from "./season.ts";

const liveMs = Date.UTC(2027, 6, 1, 3, 59, 59);

test("live snapshot uses the New York civil day and ignores the visual hour", () => {
  assert.deepEqual(resolveCityDateSnapshot(liveMs, "?time=23:00", null, null), {
    nowMs: liveMs,
    date: { year: 2027, month: 6, day: 30 },
    source: "live",
  });
});

test("valid URL date pins a date and invalid ones restore the live clock", () => {
  assert.deepEqual(
    resolveCityDateSnapshot(liveMs, "?date=2028-02-29", null, null),
    {
      nowMs: Date.UTC(2028, 1, 29, 17),
      date: { year: 2028, month: 2, day: 29 },
      source: "url-preview",
    },
  );
  for (const flag of [
    "?date=2027-02-29",
    "?date=2027-4-01",
    "?date=not-a-date",
  ])
    assert.equal(
      resolveCityDateSnapshot(liveMs, flag, null, null).source,
      "live",
    );
});

test("dev date wins over URL, and a festival time pins local nighttime independently", () => {
  const source = "?date=2027-12-01&time=11:00";
  assert.deepEqual(
    resolveCityDateSnapshot(liveMs, source, "2027-10-31", "22:15"),
    {
      nowMs: Date.UTC(2027, 10, 1, 2, 15),
      date: { year: 2027, month: 10, day: 31 },
      source: "dev-preview",
    },
  );
  assert.deepEqual(resolveCityDateSnapshot(liveMs, source, null, "23:00"), {
    nowMs: Date.UTC(2027, 11, 2, 4),
    date: { year: 2027, month: 12, day: 1 },
    source: "dev-preview",
  });
  assert.equal(
    resolveCityDateSnapshot(liveMs, source, "invalid-date", "24:10").source,
    "url-preview",
  );
  assert.equal(
    resolveCityDateSnapshot(liveMs, "", null, "23:00").source,
    "live",
  );
  assert.equal(
    resolveCityDateSnapshot(liveMs, source, null, null).source,
    "url-preview",
  );
});

test("the live snapshot uses the server clock offset past New York midnight", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: liveMs });
  t.after(() => resetServerClock());
  syncServerClock(liveMs + 2_000, liveMs);
  assert.deepEqual(readCityDateSnapshot(), {
    nowMs: liveMs + 2_000,
    date: { year: 2027, month: 7, day: 1 },
    source: "live",
  });
});

test("development-only pins are inert outside Vite development", () => {
  setDevDate("2027-10-31");
  setDevFestivalTime("20:00");
  assert.equal(getDevDate(), null);
  assert.equal(getDevFestivalTime(), null);
});

describe("shared date hook", () => {
  let restoreDom: () => void;
  let rtl: typeof import("@testing-library/react");
  let season: typeof import("./season.ts");
  let restoreLocation: PropertyDescriptor | undefined;
  before(async () => {
    restoreDom = installDom();
    restoreLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
    Object.defineProperty(globalThis, "location", {
      value: window.location,
      configurable: true,
    });
    rtl = await import("@testing-library/react");
    season = await import("./season.ts");
  });
  after(() => {
    if (restoreLocation)
      Object.defineProperty(globalThis, "location", restoreLocation);
    else Reflect.deleteProperty(globalThis, "location");
    restoreDom();
  });
  afterEach(() => {
    rtl.cleanup();
    mock.restoreAll();
    mock.timers.reset();
    resetServerClock();
    window.history.replaceState(null, "", "/");
  });

  test("refreshes past midnight, reads preview changes, and clears its timer on unmount", () => {
    mock.timers.enable({ apis: ["Date"], now: liveMs });
    const callbacks = new Map<number, () => void>();
    let id = 0;
    mock.method(window, "setInterval", (handler: () => void) => {
      callbacks.set(++id, handler);
      return id;
    });
    mock.method(window, "clearInterval", (timer: number) =>
      callbacks.delete(timer),
    );
    const { result, unmount } = rtl.renderHook(() =>
      season.useCityDateSnapshot(),
    );
    assert.equal(result.current.date.day, 30);
    rtl.act(() => {
      mock.timers.tick(15_000);
      callbacks.forEach((refresh) => refresh());
    });
    assert.deepEqual(result.current.date, { year: 2027, month: 7, day: 1 });
    window.history.replaceState(null, "", "/?date=2027-10-31");
    rtl.act(() => callbacks.forEach((refresh) => refresh()));
    assert.equal(result.current.source, "url-preview");
    assert.deepEqual(result.current.date, { year: 2027, month: 10, day: 31 });
    window.history.replaceState(null, "", "/");
    rtl.act(() => callbacks.forEach((refresh) => refresh()));
    assert.equal(result.current.source, "live");
    unmount();
    assert.equal(callbacks.size, 0);
  });
});
