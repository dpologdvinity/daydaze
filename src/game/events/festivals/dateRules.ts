// Annual festival date rules. Resolve civil dates before converting their
// local boundaries to instants, so windows crossing DST keep their dates.
import {
  addCivilDays,
  civilDateId,
  cityInstant,
  endOfMonth,
  isCivilDate,
  isCivilYear,
  nthWeekday,
  type CivilDate,
  type CivilTime,
  type WeekOrdinal,
} from "./civilDate.ts";

/** A civil calendar anchor with an optional offset from its resolved date. */
export type DateBoundary = (
  | { kind: "fixed"; month: number; day: number }
  | { kind: "end-of-month"; month: number }
  | { kind: "weekday"; month: number; weekday: number; ordinal: WeekOrdinal }
  | { kind: "easter" }
  | { kind: "lunar-new-year" }
) & { yearOffset?: number; dayOffset?: number };

/** First and last inclusive opening dates. The close is next day's midnight
 * unless an explicit time on that following day extends the final night. */
export type DateRange = {
  start: DateBoundary;
  end: DateBoundary;
  endTime?: CivilTime;
};
/** Some annual festivals have several windows in the same calendar year. */
export type DateRule = DateRange | { ranges: readonly DateRange[] };

/** A half-open event window, plus the civil dates used in the calendar. */
export type DateWindow = {
  startDate: CivilDate;
  lastDate: CivilDate;
  startMs: number;
  endMs: number;
  /** False for provisional lunar-calendar previews outside verified years. */
  verified: boolean;
};

// cspell:ignore Meeus computus
/** Gregorian Easter Sunday (the Meeus/Jones/Butcher computus). */
export function easterDate(year: number): CivilDate {
  if (!isCivilYear(year)) throw new RangeError("Invalid Easter year");
  const golden = year % 19;
  const century = Math.floor(year / 100);
  const remainder = year % 100;
  const leapCenturies = Math.floor(century / 4);
  const correction = Math.floor((century + 8) / 25);
  const solarCorrection = Math.floor((century - correction + 1) / 3);
  const epact =
    (19 * golden + century - leapCenturies - solarCorrection + 15) % 30;
  const weekday =
    (32 +
      2 * (century % 4) +
      2 * Math.floor(remainder / 4) -
      epact -
      (remainder % 4)) %
    7;
  const adjustment = Math.floor((golden + 11 * epact + 22 * weekday) / 451);
  const offset = epact + weekday - 7 * adjustment + 114;
  return { year, month: Math.floor(offset / 31), day: (offset % 31) + 1 };
}

// Verified first lunar days from the Hong Kong Observatory conversion tables,
// https://www.weather.gov.hk/en/gts/time/conversion.htm (2025–2035 inclusive).
// ICU releases can disagree by a day, so live play uses shared published dates.
const LUNAR_ANCHORS: Readonly<
  Record<number, readonly [number, number] | undefined>
> = {
  2025: [1, 29],
  2026: [2, 17],
  2027: [2, 6],
  2028: [1, 26],
  2029: [2, 13],
  2030: [2, 3],
  2031: [1, 23],
  2032: [2, 11],
  2033: [1, 31],
  2034: [2, 19],
  2035: [2, 8],
};
const lunarCalendar = new Intl.DateTimeFormat("en-u-ca-chinese", {
  month: "numeric",
  day: "numeric",
  timeZone: "UTC",
});

/** The year's first lunar day. Outside verified coverage this is an Intl
 * approximation for distant previews, never a live festival eligibility date. */
export function lunarNewYearDate(year: number): CivilDate {
  if (!isCivilYear(year)) throw new RangeError("Invalid lunar year");
  const anchor = LUNAR_ANCHORS[year];
  if (anchor) return { year, month: anchor[0], day: anchor[1] };
  // Find the regular first month (leap month labels, such as 1bis, differ).
  // UTC noon represents the same civil day regardless of the viewer's zone.
  for (
    let date = { year, month: 1, day: 1 };
    date.month < 3;
    date = addCivilDays(date, 1)
  ) {
    const parts = lunarCalendar.formatToParts(
      new Date(Date.UTC(year, date.month - 1, date.day, 12)),
    );
    if (
      parts.find((p) => p.type === "month")?.value === "1" &&
      parts.find((p) => p.type === "day")?.value === "1"
    )
      return date;
  }
  throw new RangeError("Lunar calendar anchor unavailable");
}

/** The shared fifteen-day lantern festival window, including its first and
 * fifteenth local dates. Used by both city dressings and the annual schedule. */
export function isLunarNewYearDate(date: CivilDate): boolean {
  if (date.month > 3) return false;
  const anchor = lunarNewYearDate(date.year);
  const id = civilDateId(date);
  return (
    id >= civilDateId(anchor) && id <= civilDateId(addCivilDays(anchor, 14))
  );
}

/** Resolve an anchor and its offsets; a missing fifth weekday is a bad rule. */
export function resolveDateBoundary(
  boundary: DateBoundary,
  startYear: number,
): CivilDate {
  const year = startYear + (boundary.yearOffset ?? 0);
  let date: CivilDate | null;
  switch (boundary.kind) {
    case "fixed":
      date = { year, month: boundary.month, day: boundary.day };
      break;
    case "end-of-month":
      date = endOfMonth(year, boundary.month);
      break;
    case "weekday":
      date = nthWeekday(
        year,
        boundary.month,
        boundary.weekday,
        boundary.ordinal,
      );
      break;
    case "easter":
      date = easterDate(year);
      break;
    case "lunar-new-year":
      date = lunarNewYearDate(year);
      break;
  }
  if (!isCivilDate(date))
    throw new RangeError("Invalid festival date boundary");
  return addCivilDays(date, boundary.dayOffset ?? 0);
}

const verifiedBoundary = (boundary: DateBoundary, year: number): boolean =>
  boundary.kind !== "lunar-new-year" ||
  LUNAR_ANCHORS[year + (boundary.yearOffset ?? 0)] !== undefined;

/** Expand every annual window. End instants stay exclusive at the actual
 * New York midnight (or explicit later overnight close). */
export function resolveDateRule(
  rule: DateRule,
  startYear: number,
): readonly DateWindow[] {
  const ranges = "ranges" in rule ? rule.ranges : [rule];
  return ranges.map((range) => {
    const startDate = resolveDateBoundary(range.start, startYear);
    const lastDate = resolveDateBoundary(range.end, startYear);
    if (civilDateId(startDate) > civilDateId(lastDate))
      throw new RangeError("Festival ends before it starts");
    return {
      startDate,
      lastDate,
      startMs: cityInstant(startDate),
      endMs: cityInstant(addCivilDays(lastDate, 1), range.endTime),
      verified:
        verifiedBoundary(range.start, startYear) &&
        verifiedBoundary(range.end, startYear),
    };
  });
}
