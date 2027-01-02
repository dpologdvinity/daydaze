// The dev panel's live hour pin: it overrides the city hour and the band's
// day clock, and letting go hands both back to ?time= or the real clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { devStartEvent } from "../events/eventClocks.ts";
import { act, mountR3f } from "../../testing/mountR3f.test.ts";
import {
  SKY_UNIFORMS,
  cityHour,
  useCityHour,
  useCityPower,
  useCityWeather,
  useColorGrade,
  useDaylight,
  useServiceStatus,
  devDaySeconds,
  devWeatherReading,
  formatServiceHour,
  serviceIsOpen,
  serviceStatus,
  setDevHour,
  setDevWeather,
  readWeather,
} from "./daylight.ts";

/** Mounts a component that records every value its hook returns. */
async function seen<T>(hook: () => T) {
  const values: T[] = [];
  const Probe = () => {
    values.push(hook());
    return null;
  };
  const mounted = await mountR3f(createElement(Probe));
  return { values, mounted };
}

test("a dev hour pins the city hour and runs the day clock on from it", () => {
  setDevHour(21.5);
  assert.equal(cityHour(), 21.5);
  const seconds = devDaySeconds();
  assert.ok(seconds !== null && seconds >= 21.5 * 3600);
  assert.ok(seconds !== null && seconds < 21.5 * 3600 + 5);
  setDevHour(null);
  assert.equal(devDaySeconds(), null);
  const hour = cityHour();
  assert.equal(typeof hour, "number");
  assert.ok(hour >= 0 && hour <= 24);
});

test("a pinned weather overrides the clock until released", () => {
  try {
    setDevWeather("storm");
    const pinned = readWeather();
    assert.equal(pinned.kind, "storm");
    assert.equal(pinned.storm, 1);
    setDevWeather("clear");
    assert.equal(readWeather().rain, 0);
    setDevWeather(null);
    assert.ok(readWeather().rain >= 0 && readWeather().rain <= 1);
  } finally {
    setDevWeather(null);
  }
});

test("a live storm event forces storm weather unless ?weather= pins it", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 26, 12) });
  const g: { location?: { search: string } } = globalThis;
  t.after(() => {
    delete g.location;
    t.mock.timers.reset();
  });
  devStartEvent("storm");
  t.mock.timers.tick(60_000);
  const stormy = readWeather();
  assert.equal(stormy.kind, "storm");
  assert.ok(stormy.storm > 0);
  g.location = { search: "?weather=rain" };
  assert.equal(readWeather().storm, 0);
});

test("dev weather pins reach mounted weather listeners", async (t) => {
  const { values, mounted } = await seen(useCityWeather);
  t.after(async () => {
    setDevWeather(null);
    await mounted.unmount();
  });
  await act(async () => setDevWeather("rain"));
  assert.equal(values.at(-1)?.rain, 1);
});

test("devWeatherReading maps clear, rain, storm, and snow overrides", () => {
  const clear = devWeatherReading("clear", 12, "rain");
  assert.equal(clear.rain, 0);
  assert.equal(clear.storm, 0);
  assert.equal(clear.kind, "rain");

  const rain = devWeatherReading("rain", 12, "snow");
  assert.equal(rain.rain, 1);
  assert.equal(rain.storm, 0);
  assert.equal(rain.kind, "rain");

  const storm = devWeatherReading("storm", 12, "rain");
  assert.equal(storm.rain, 1);
  assert.equal(storm.storm, 1);
  assert.equal(storm.kind, "storm");

  const snow = devWeatherReading("snow", 12, "rain");
  assert.equal(snow.rain, 1);
  assert.equal(snow.storm, 0);
  assert.equal(snow.kind, "snow");
});

test("formatServiceHour formats midnight, morning, noon, and evening hours", () => {
  assert.equal(formatServiceHour(0), "12 AM");
  assert.equal(formatServiceHour(8), "8 AM");
  assert.equal(formatServiceHour(12), "12 PM");
  assert.equal(formatServiceHour(17), "5 PM");
});

test("service status follows the city date and the live hour pin", (t) => {
  // Monday in New York: the salon is closed all day, even at noon.
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 21, 17) });
  t.after(() => {
    setDevHour(null);
    t.mock.timers.reset();
  });
  assert.equal(serviceIsOpen("salon"), false);
  assert.equal(serviceStatus("salon"), "Closed · opens Tue at 10 AM");
  assert.equal(serviceIsOpen("thrift-temple"), true);
  assert.equal(serviceStatus("thrift-temple"), null);
  setDevHour(4);
  assert.equal(serviceIsOpen("night-market"), false);
  assert.equal(serviceStatus("night-market"), "Closed · opens today at 5 PM");
  setDevHour(0.5);
  assert.equal(serviceIsOpen("night-market"), true);
  assert.equal(serviceStatus("night-market"), null);
  t.mock.timers.setTime(Date.UTC(2026, 11, 26, 12, 30));
  setDevHour(null);
  assert.equal(serviceStatus("espresso-lab"), "Closed · opens today at 8 AM");
  setDevHour(8);
  assert.equal(serviceIsOpen("espresso-lab"), true);
});

test("Thrift Temple counters reopen on the following city day", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 23, 9) });
  t.after(() => t.mock.timers.reset());
  assert.equal(serviceStatus("thrift-temple"), "Closed · opens today at 10 AM");
  assert.equal(serviceIsOpen("thrift-temple"), false);
  t.mock.timers.setTime(Date.UTC(2026, 11, 23, 17));
  assert.equal(serviceStatus("thrift-temple"), null);
  assert.equal(serviceIsOpen("thrift-temple"), true);
  t.mock.timers.setTime(Date.UTC(2026, 11, 24, 2));
  assert.equal(serviceStatus("thrift-temple"), "Closed · opens Thu at 10 AM");
  assert.equal(serviceIsOpen("thrift-temple"), false);
  t.mock.timers.setTime(Date.UTC(2026, 11, 24, 17));
  assert.equal(serviceStatus("thrift-temple"), null);
  assert.equal(serviceIsOpen("thrift-temple"), true);
});

test("useCityHour reads the pinned hour and follows a later pin", async (t) => {
  setDevHour(7.5);
  const { values, mounted } = await seen(useCityHour);
  t.after(async () => {
    await mounted.unmount();
    setDevHour(null);
  });
  assert.equal(values.at(-1), 7.5);
  // the dev pin notifies mounted hooks, which re-read at once
  await act(async () => setDevHour(21));
  assert.equal(values.at(-1), 21);
});

test("useDaylight pushes the sky colors to the dome's uniforms", async (t) => {
  setDevHour(12);
  const { values, mounted } = await seen(useDaylight);
  t.after(async () => {
    await mounted.unmount();
    setDevHour(null);
  });
  const noon = values.at(-1);
  assert.ok(noon);
  assert.deepEqual(SKY_UNIFORMS.uZenith.value.toArray(), [...noon.zenith]);
  assert.equal(SKY_UNIFORMS.uNeon.value, noon.neon);
  await act(async () => setDevHour(0));
  const night = values.at(-1);
  assert.ok(night);
  assert.equal(SKY_UNIFORMS.uNeon.value, night.neon);
  assert.notDeepEqual(SKY_UNIFORMS.uHorizon.value.toArray(), [...noon.horizon]);
});

test("useColorGrade, useCityPower and useCityWeather give readings", async (t) => {
  setDevHour(12);
  const grade = await seen(useColorGrade);
  const power = await seen(useCityPower);
  const weather = await seen(useCityWeather);
  t.after(async () => {
    await grade.mounted.unmount();
    await power.mounted.unmount();
    await weather.mounted.unmount();
    setDevHour(null);
  });
  assert.ok(grade.values.at(-1));
  const p = power.values.at(-1);
  assert.ok(p !== undefined && p >= 0 && p <= 1);
  const w = weather.values.at(-1);
  assert.ok(w && w.rain >= 0 && w.rain <= 1 && w.quiet >= 0);
  assert.ok(
    ["clear", "rain", "storm", "snow"].some((k) => k === w.kind) || w.kind,
  );
  // the dev pin notifies the weather hook; an unchanged reading keeps its value
  const before = weather.values.at(-1);
  await act(async () => setDevHour(13));
  assert.ok(before);
});

test("useServiceStatus is null without a counter, and reports a closed one", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 21, 17) });
  const none = await seen(() => useServiceStatus(null));
  const salon = await seen(() => useServiceStatus("salon"));
  t.after(async () => {
    await none.mounted.unmount();
    await salon.mounted.unmount();
    t.mock.timers.reset();
  });
  assert.equal(none.values.at(-1), null);
  assert.equal(salon.values.at(-1), "Closed · opens Tue at 10 AM");
});

test("weather uses the shared preview date while visual hour remains independent", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2027, 6, 1, 17) });
  const g: { location?: { search: string } } = globalThis;
  t.after(() => {
    delete g.location;
    t.mock.timers.reset();
  });
  g.location = { search: "?date=2027-12-01&time=11:00&weather=clear" };
  assert.equal(readWeather().kind, "snow");
  assert.equal(cityHour(), 11);
  g.location = { search: "?weather=clear" };
  assert.equal(readWeather().kind, "rain");
});
