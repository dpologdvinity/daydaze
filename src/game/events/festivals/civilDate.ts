// Gregorian calendar arithmetic for annual festivals. Calendar days live in
// New York; UTC is used as a representation for arithmetic, never as the
// festival's actual time zone. Convert to epoch milliseconds at the boundary.
import { cityTime } from "../../city/weather/cityClock.ts";

/** A city calendar date (month 1–12, day 1–31). */
export type CivilDate = { year: number; month: number; day: number };
/** A local 24-hour clock reading at minute precision. */
export type CivilTime = { hour: number; minute: number };
export type WeekOrdinal = 1 | 2 | 3 | 4 | 5 | "last";

const DAY_MS = 86_400_000;
const MIN_YEAR = 100; // agrees with the existing four-digit date preview parser
const MAX_YEAR = 9999;

/** Supported Gregorian years; years 0–99 have special Date.UTC behavior. */
export const isCivilYear = (year: number): boolean =>
  Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;

/** Checks actual month lengths and leap years, as well as input shape. */
export function isCivilDate(value: unknown): value is CivilDate {
  if (
    typeof value !== "object" ||
    value === null ||
    !("year" in value) ||
    !("month" in value) ||
    !("day" in value) ||
    typeof value.year !== "number" ||
    typeof value.month !== "number" ||
    typeof value.day !== "number" ||
    !isCivilYear(value.year) ||
    !Number.isInteger(value.month) ||
    !Number.isInteger(value.day)
  )
    return false;
  const d = new Date(Date.UTC(value.year, value.month - 1, value.day));
  return (
    d.getUTCFullYear() === value.year &&
    d.getUTCMonth() + 1 === value.month &&
    d.getUTCDate() === value.day
  );
}

/** A UTC civil-date representation, used solely for arithmetic. */
function civilMs(date: CivilDate): number {
  if (!isCivilDate(date)) throw new RangeError("Invalid civil date");
  return Date.UTC(date.year, date.month - 1, date.day);
}

/** A date on the New York clock for an actual epoch instant. */
export function civilDateAt(nowMs: number): CivilDate {
  const { year, month, day } = cityTime(new Date(nowMs));
  return { year, month, day };
}

/** Local ISO date, stable across time zones and calendar previews. */
export function civilDateId(date: CivilDate): string {
  return new Date(civilMs(date)).toISOString().slice(0, 10);
}

/** Days may be negative; leap days and years follow Gregorian arithmetic. */
export function addCivilDays(date: CivilDate, days: number): CivilDate {
  if (!Number.isInteger(days)) throw new RangeError("Invalid civil day offset");
  const d = new Date(civilMs(date) + days * DAY_MS);
  const result = {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
  if (!isCivilDate(result)) throw new RangeError("Civil date out of range");
  return result;
}

/** Last day of the Gregorian month, including February 29 in leap years. */
export function endOfMonth(year: number, month: number): CivilDate {
  civilMs({ year, month, day: 1 });
  return { year, month, day: new Date(Date.UTC(year, month, 0)).getUTCDate() };
}

/** The requested weekday in a month (0 Sunday to 6 Saturday). Returns null
 * for a fifth occurrence that does not exist. */
export function nthWeekday(
  year: number,
  month: number,
  weekday: number,
  ordinal: WeekOrdinal,
): CivilDate | null {
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6)
    throw new RangeError("Invalid weekday");
  const last = endOfMonth(year, month);
  if (ordinal === "last") {
    const lastWeekday = new Date(civilMs(last)).getUTCDay();
    return { ...last, day: last.day - ((lastWeekday - weekday + 7) % 7) };
  }
  const firstWeekday = new Date(civilMs({ year, month, day: 1 })).getUTCDay();
  const day = 1 + ((weekday - firstWeekday + 7) % 7) + 7 * (ordinal - 1);
  return day > last.day ? null : { year, month, day };
}

/** Interprets the local wall-clock fields of an instant as UTC for comparison. */
function localMs(ms: number): number {
  const t = cityTime(new Date(ms));
  return Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
}

/** Convert a New York date and local clock time to an instant. A repeated
 * time chooses the earlier occurrence; a skipped time chooses the first
 * valid instant after the gap (e.g. 02:30 becomes 03:00 on spring-forward). */
export function cityInstant(
  date: CivilDate,
  time: CivilTime = { hour: 0, minute: 0 },
): number {
  if (
    !Number.isInteger(time.hour) ||
    time.hour < 0 ||
    time.hour > 23 ||
    !Number.isInteger(time.minute) ||
    time.minute < 0 ||
    time.minute > 59
  )
    throw new RangeError("Invalid civil time");
  const target = civilMs(date) + (time.hour * 60 + time.minute) * 60_000;
  // The offsets on either side of the date cover both sides of NYC's DST
  // transitions. For an ordinary day the two candidates are identical.
  const before = target - DAY_MS;
  const after = target + DAY_MS;
  const a = target - (localMs(before) - before);
  const b = target - (localMs(after) - after);
  const first = Math.min(a, b);
  const last = Math.max(a, b);
  if (localMs(first) === target) return first;
  if (localMs(last) === target) return last;
  // During a spring gap neither candidate matches: find the transition
  // within the bracket to second precision, rather than shifting by an hour.
  let low = first / 1000;
  let high = last / 1000;
  while (high - low > 1) {
    const mid = Math.floor((high + low) / 2);
    if (localMs(mid * 1000) < target) low = mid;
    else high = mid;
  }
  return high * 1000;
}
