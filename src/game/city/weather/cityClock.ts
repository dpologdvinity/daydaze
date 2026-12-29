// The city's one shared clock: every player sees New York time, whatever their
// own time zone, so the sky, pedestrians, events and shop hours agree. The zone
// lives in one constant so a later regional server can use its own. Pure.
// Everything time-of-day in src/game/city (daylight, schedules, season) reads
// this, and src/game/core/clock.ts holds the separate shared event clock.

/** The IANA time zone the whole city runs on (DST included). */
export const CITY_TIME_ZONE = "America/New_York";

/** A moment on the city clock. */
export type CityTime = {
  year: number;
  /** 1-12. */
  month: number;
  /** 1-31, day of the month. */
  day: number;
  /** 0 is Sunday, like `Date.getDay()`. */
  weekday: number;
  /** 0-23 (the 24-hour clock; midnight is 0, never 24). */
  hour: number;
  minute: number;
  second: number;
};

/** Formats an instant in CITY_TIME_ZONE; `h23` keeps midnight as hour 0. */
const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CITY_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  weekday: "short",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

/** The formatter's short weekday names, in `Date.getDay()` order. */
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// One-entry cache: callers read the clock every frame, so format once a second.
let cachedSecond = Number.NaN;
let cached: Readonly<CityTime> | null = null;

/** `date` as the city clock shows it (the object is shared: do not mutate).
 * Only the latest second is cached, so alternating dates re-formats each call. */
export function cityTime(date: Date): Readonly<CityTime> {
  const second = Math.floor(date.getTime() / 1000);
  if (cached && second === cachedSecond) return cached;
  const parts = formatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? "";
  cachedSecond = second;
  cached = {
    year: Number(part("year")),
    month: Number(part("month")),
    day: Number(part("day")),
    weekday: WEEKDAYS.indexOf(part("weekday")),
    hour: Number(part("hour")),
    minute: Number(part("minute")),
    second: Number(part("second")),
  };
  return cached;
}

/** The city hour of `date` (0 up to 24), with minutes as a fraction: 13.5 is 1:30 pm. */
export const cityHourOf = (date: Date): number => {
  const t = cityTime(date);
  return t.hour + t.minute / 60;
};

/** Seconds since city midnight (0..86399; a daylight-saving day is still
 * counted from the wall clock, so it can skip or repeat an hour). */
export const citySecondsOf = (date: Date): number => {
  const t = cityTime(date);
  return t.hour * 3600 + t.minute * 60 + t.second;
};
