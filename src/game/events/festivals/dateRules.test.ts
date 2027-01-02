// Annual festival windows resolve religious/calendar anchors and local times.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  easterDate,
  isLunarNewYearDate,
  lunarNewYearDate,
  resolveDateRule,
  type DateRule,
} from "./dateRules.ts";

const date = (year: number, month: number, day: number) => ({
  year,
  month,
  day,
});

test("Gregorian Easter and Carnival move between years", () => {
  assert.deepEqual(easterDate(2027), date(2027, 3, 28));
  assert.deepEqual(easterDate(2028), date(2028, 4, 16));
  const carnival: DateRule = {
    start: { kind: "easter", dayOffset: -51 },
    end: { kind: "easter", dayOffset: -47 },
  };
  assert.deepEqual(
    resolveDateRule(carnival, 2027).map((w) => [w.startDate, w.lastDate]),
    [[date(2027, 2, 5), date(2027, 2, 9)]],
  );
  assert.deepEqual(
    resolveDateRule(carnival, 2028).map((w) => [w.startDate, w.lastDate]),
    [[date(2028, 2, 25), date(2028, 2, 29)]],
  );
});

test("verified Chinese New Year anchors agree with the published calendar independently of ICU", () => {
  const anchors = [
    [2025, 1, 29],
    [2026, 2, 17],
    [2027, 2, 6],
    [2028, 1, 26],
    [2029, 2, 13],
    [2030, 2, 3],
    [2031, 1, 23],
    [2032, 2, 11],
    [2033, 1, 31],
    [2034, 2, 19],
    [2035, 2, 8],
  ];
  for (const [year, month, day] of anchors)
    assert.deepEqual(lunarNewYearDate(year), date(year, month, day));
  assert.equal(isLunarNewYearDate(date(2027, 2, 5)), false);
  assert.equal(isLunarNewYearDate(date(2027, 2, 6)), true);
  assert.equal(isLunarNewYearDate(date(2027, 2, 20)), true);
  assert.equal(isLunarNewYearDate(date(2027, 2, 21)), false);
  const rule: DateRule = {
    start: { kind: "lunar-new-year" },
    end: { kind: "lunar-new-year", dayOffset: 14 },
  };
  assert.deepEqual(resolveDateRule(rule, 2028), [
    {
      startDate: date(2028, 1, 26),
      lastDate: date(2028, 2, 9),
      startMs: Date.UTC(2028, 0, 26, 5),
      endMs: Date.UTC(2028, 1, 10, 5),
      verified: true,
    },
  ]);
  assert.equal(resolveDateRule(rule, 2036)[0]?.verified, false);
});

test("fixed year-spanning ranges include leap day and account for New York midnight", () => {
  const rule: DateRule = {
    start: { kind: "fixed", month: 12, day: 21 },
    end: { kind: "end-of-month", month: 2, yearOffset: 1 },
  };
  assert.deepEqual(resolveDateRule(rule, 2027), [
    {
      startDate: date(2027, 12, 21),
      lastDate: date(2028, 2, 29),
      startMs: Date.UTC(2027, 11, 21, 5),
      endMs: Date.UTC(2028, 2, 1, 5),
      verified: true,
    },
  ]);
});

test("ordinal weekdays and civil offsets resolve overnight market closing on Monday", () => {
  const rule: DateRule = {
    start: { kind: "weekday", month: 12, weekday: 5, ordinal: 1 },
    end: { kind: "weekday", month: 12, weekday: 5, ordinal: 1, dayOffset: 2 },
    endTime: { hour: 2, minute: 0 },
  };
  assert.deepEqual(resolveDateRule(rule, 2027), [
    {
      startDate: date(2027, 12, 3),
      lastDate: date(2027, 12, 5),
      startMs: Date.UTC(2027, 11, 3, 5),
      endMs: Date.UTC(2027, 11, 6, 7),
      verified: true,
    },
  ]);
  const pride: DateRule = {
    start: { kind: "weekday", month: 6, weekday: 6, ordinal: "last" },
    end: { kind: "weekday", month: 6, weekday: 6, ordinal: "last" },
  };
  assert.deepEqual(
    resolveDateRule(pride, 2027)[0]?.startDate,
    date(2027, 6, 26),
  );
  assert.deepEqual(
    resolveDateRule(pride, 2028)[0]?.startDate,
    date(2028, 6, 24),
  );
});

test("multiple windows resolve independently and invalid rules are rejected", () => {
  const rule: DateRule = {
    ranges: [
      {
        start: { kind: "fixed", month: 1, day: 3 },
        end: { kind: "fixed", month: 1, day: 5 },
      },
      {
        start: { kind: "fixed", month: 4, day: 3 },
        end: { kind: "fixed", month: 4, day: 5 },
      },
    ],
  };
  assert.equal(resolveDateRule(rule, 2027).length, 2);
  assert.throws(
    () =>
      resolveDateRule(
        {
          start: { kind: "fixed", month: 4, day: 31 },
          end: { kind: "fixed", month: 5, day: 1 },
        },
        2027,
      ),
    RangeError,
  );
  assert.throws(
    () =>
      resolveDateRule(
        {
          start: { kind: "weekday", month: 2, weekday: 5, ordinal: 5 },
          end: { kind: "fixed", month: 3, day: 1 },
        },
        2027,
      ),
    RangeError,
  );
  assert.throws(
    () =>
      resolveDateRule(
        {
          start: { kind: "fixed", month: 3, day: 1 },
          end: { kind: "fixed", month: 2, day: 1 },
        },
        2027,
      ),
    RangeError,
  );
});
