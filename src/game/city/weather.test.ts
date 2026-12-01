// Rain follows a repeatable city date, and quiet streets follow the hour.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseWeatherFlag,
  quietAt,
  rainAt,
  weatherKind,
  weatherKindFor,
} from "./weather.ts";

test("a city date gives a repeatable shower with dry hours and gentle edges", () => {
  const date = { year: 2026, month: 11, day: 1 };
  const samples = (day: number) =>
    Array.from({ length: 1440 }, (_, minute) =>
      rainAt({ ...date, day }, minute / 60),
    );
  const days = Array.from({ length: 28 }, (_, i) => samples(i + 1));
  const rain = days.find((day) => day.includes(1));
  assert.ok(rain);
  assert.ok(days.some((day) => day.every((value) => value === 0)));
  assert.ok(rain.some((value) => value > 0 && value < 1));
  assert.ok(
    rain.every((value, i) => Math.abs(value - (rain[i - 1] ?? 0)) <= 0.5),
  );
  assert.equal(rain[1439], 0);
  assert.ok(days.every((day) => day[0] === 0));
  assert.deepEqual(samples(12), days[11]);
});

test("the rain preview validates explicit clear and rain values", () => {
  assert.equal(parseWeatherFlag("?time=04:00&weather=clear"), 0);
  assert.equal(parseWeatherFlag("?weather=rain"), 1);
  assert.equal(parseWeatherFlag("?weather=storm"), 1);
  assert.equal(parseWeatherFlag("?weather=snow"), 1);
  assert.equal(parseWeatherFlag("?weather=unknown"), null);
  assert.equal(
    weatherKindFor("?weather=snow", { year: 2026, month: 7, day: 1 }),
    "snow",
  );
  assert.equal(
    weatherKindFor("?weather=storm", { year: 2026, month: 1, day: 1 }),
    "storm",
  );
});

test("ordinary street activity is quietest at 4 a.m. and normal by day", () => {
  assert.equal(quietAt(4), 1);
  assert.equal(quietAt(12), 0);
  assert.equal(quietAt(0), 0);
  assert.ok(quietAt(3) > 0 && quietAt(3) < quietAt(4));
  assert.ok(quietAt(5) > 0 && quietAt(5) < quietAt(4));
});

test("precipitation is deterministic, with winter snow and storms outside winter", () => {
  const winter = Array.from({ length: 31 }, (_, i) =>
    weatherKind({ year: 2026, month: 1, day: i + 1 }),
  );
  const summer = Array.from({ length: 31 }, (_, i) =>
    weatherKind({ year: 2026, month: 7, day: i + 1 }),
  );
  assert.ok(winter.includes("snow"));
  assert.ok(summer.includes("storm"));
  assert.ok(
    winter.some(
      (kind, i) =>
        kind === "snow" &&
        Array.from({ length: 24 }, (_, hour) =>
          rainAt({ year: 2026, month: 1, day: i + 1 }, hour),
        ).some((amount) => amount > 0),
    ),
  );
  assert.ok(
    summer.some(
      (kind, i) =>
        kind === "storm" &&
        Array.from({ length: 24 }, (_, hour) =>
          rainAt({ year: 2026, month: 7, day: i + 1 }, hour),
        ).some((amount) => amount > 0),
    ),
  );
  assert.ok(!summer.includes("snow"));
  assert.equal(weatherKind({ year: 2026, month: 1, day: 1 }), winter[0]);
});
