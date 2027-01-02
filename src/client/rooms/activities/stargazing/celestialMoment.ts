// Reads the rendered city's date, light and weather at the instant of an
// observation; use the full city calendar to rotate the extended sky.
import { cityTime } from "../../../../game/city/weather/cityClock.ts";
import { parseDateFlag } from "../../../../game/city/weather/season.ts";
import type { CelestialMoment } from "../../../../game/hobbies/celestial.ts";
import {
  cityDate,
  cityHour,
  readWeather,
} from "../../../city/weather/daylight.ts";
import { locationSearch } from "../../../flags.ts";

export function celestialMoment(
  hour = cityHour(),
  rain = readWeather().rain,
): CelestialMoment {
  const date = cityTime(parseDateFlag(locationSearch()) ?? cityDate());
  return {
    hour,
    rain,
    day: date.day,
    month: date.month,
    cycle: Math.floor(
      Date.UTC(date.year, date.month - 1, date.day) / 86_400_000,
    ),
  };
}
