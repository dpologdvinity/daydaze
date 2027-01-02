// New York civil dates: validation, calendar arithmetic and timezone boundaries.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addCivilDays,
  civilDateAt,
  civilDateId,
  cityInstant,
  endOfMonth,
  isCivilDate,
  nthWeekday,
} from "./civilDate.ts";

const date = (year: number, month: number, day: number) => ({
  year,
  month,
  day,
});

test("only real Gregorian dates are accepted", () => {
  assert.ok(isCivilDate(date(2028, 2, 29)));
  assert.ok(isCivilDate(date(2000, 2, 29)));
  for (const invalid of [
    null,
    {},
    date(2027, 2, 29),
    date(1900, 2, 29),
    date(2028, 4, 31),
    date(2028, 0, 1),
    date(2028, 13, 1),
    date(2028, 1, 0),
    date(2028, 1, 1.5),
    date(0, 1, 1),
    date(10000, 1, 1),
  ]) {
    assert.equal(isCivilDate(invalid), false);
  }
});

test("date arithmetic crosses leap days, months and years", () => {
  assert.deepEqual(addCivilDays(date(2028, 2, 28), 1), date(2028, 2, 29));
  assert.deepEqual(addCivilDays(date(2027, 12, 31), 1), date(2028, 1, 1));
  assert.deepEqual(addCivilDays(date(2028, 3, 1), -2), date(2028, 2, 28));
  assert.deepEqual(endOfMonth(2028, 2), date(2028, 2, 29));
  assert.deepEqual(endOfMonth(2027, 2), date(2027, 2, 28));
  assert.equal(civilDateId(date(2027, 1, 2)), "2027-01-02");
  assert.throws(() => addCivilDays(date(2027, 2, 29), 1), RangeError);
  assert.throws(() => addCivilDays(date(2027, 1, 1), 1.5), RangeError);
  assert.throws(() => endOfMonth(2027, 13), RangeError);
});

test("ordinal weekday selects the requested Friday or last Saturday", () => {
  assert.deepEqual(nthWeekday(2027, 9, 5, 2), date(2027, 9, 10));
  assert.deepEqual(nthWeekday(2027, 6, 6, "last"), date(2027, 6, 26));
  assert.deepEqual(nthWeekday(2028, 6, 6, "last"), date(2028, 6, 24));
  assert.equal(nthWeekday(2027, 2, 5, 5), null);
  assert.throws(() => nthWeekday(2027, 2, 7, 1), RangeError);
});

test("New York midnight advances by 23 or 25 hours at DST boundaries", () => {
  const spring = cityInstant(date(2027, 3, 14));
  assert.equal(spring, Date.UTC(2027, 2, 14, 5));
  assert.equal(cityInstant(date(2027, 3, 15)) - spring, 23 * 3_600_000);
  const fall = cityInstant(date(2027, 11, 7));
  assert.equal(fall, Date.UTC(2027, 10, 7, 4));
  assert.equal(cityInstant(date(2027, 11, 8)) - fall, 25 * 3_600_000);
  assert.deepEqual(civilDateAt(spring - 1), date(2027, 3, 13));
  assert.deepEqual(civilDateAt(spring), date(2027, 3, 14));
});

test("a skipped local time uses the first valid instant and a repeated time uses the earlier instant", () => {
  assert.equal(
    cityInstant(date(2027, 3, 14), { hour: 2, minute: 30 }),
    Date.UTC(2027, 2, 14, 7),
  );
  assert.equal(
    cityInstant(date(2027, 11, 7), { hour: 1, minute: 30 }),
    Date.UTC(2027, 10, 7, 5, 30),
  );
  assert.equal(
    cityInstant(date(2027, 7, 10), { hour: 22, minute: 30 }),
    Date.UTC(2027, 6, 11, 2, 30),
  );
  assert.throws(
    () => cityInstant(date(2027, 7, 10), { hour: 24, minute: 0 }),
    RangeError,
  );
  assert.throws(
    () => cityInstant(date(2027, 7, 10), { hour: 0, minute: 60 }),
    RangeError,
  );
});
