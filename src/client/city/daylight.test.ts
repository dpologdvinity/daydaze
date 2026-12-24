// The dev panel's live hour pin: it overrides the city hour and the band's
// day clock, and letting go hands both back to ?time= or the real clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cityHour,
  devDaySeconds,
  devWeatherReading,
  serviceIsOpen,
  serviceStatus,
  setDevHour,
  setDevWeather,
} from "./daylight.ts";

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

test("setDevWeather is a safe no-op outside dev builds", () => {
  assert.doesNotThrow(() => {
    setDevWeather("rain");
    setDevWeather("storm");
    setDevWeather("clear");
    setDevWeather(null);
  });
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
