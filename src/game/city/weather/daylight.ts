// The city's day and night, on the shared New York city clock: a blue sky and
// a warm sun by day, a gold evening, and the neon of Nightlife Row by night.
// Each key hour sets the sky, fog and light colors, how strong the sun is,
// how gold the light is, and how lit the neon and windows are; hours between
// keys ease from one to the next, so the light never jumps. `?time=HH:MM` pins
// the hour for screenshots and tests. Pure: colors are [r, g, b] in 0..1
// (sRGB-style hex values divided by 255, handed to the renderer as is). The
// client's CityScene and weather code read `daylightAt` every frame.

import { cityHourOf } from "./cityClock.ts";

/** A color as [r, g, b], each 0..1. */
export type Rgb = readonly [number, number, number];

/** Everything the scene needs to light one instant of the day. */
export type Daylight = {
  /** 0 at night to 1 in full day. */
  sun: number;
  /** 0 by day to 1 at night. */
  moon: number;
  /** How gold the light is (0 by day and night, 1 at dusk, 0.7 at dawn). */
  golden: number;
  /** 0 by day to 1 at night: neon, signs and lit windows. */
  neon: number;
  zenith: Rgb;
  horizon: Rgb;
  /** The sky's glow low over the horizon (the sunset, or the city at night). */
  glow: Rgb;
  fog: Rgb;
  /** Hemisphere light: sky and ground colors, and its intensity. */
  hemiSky: Rgb;
  hemiGround: Rgb;
  hemi: number;
  /**
   * The sun: unit direction toward it ([x east, y up, z south]; its z is
   * fixed, tilting it slightly north) and its elevation, the sine of its arc:
   * 1 overhead, negative below the horizon (the direction's y is held above
   * the horizon so lights never point up from underneath).
   */
  sunDirection: Rgb;
  sunElevation: number;
  /** The moon: unit direction toward it (same axes, y held at least 0.15) and its elevation (sine of its arc, negative when set). */
  moonDirection: Rgb;
  moonElevation: number;
};

/** One key hour's look: a Daylight without the position-dependent sun and moon fields. */
type Key = Omit<
  Daylight,
  "sunDirection" | "sunElevation" | "moonDirection" | "moonElevation"
>;

/** Parses "#rrggbb" into an Rgb (no validation: only literals here). */
const hex = (h: string): Rgb => [
  parseInt(h.slice(1, 3), 16) / 255,
  parseInt(h.slice(3, 5), 16) / 255,
  parseInt(h.slice(5, 7), 16) / 255,
];

// The four looks the day moves between, keyed to hours in KEYS below.
const NIGHT: Key = {
  sun: 0,
  moon: 1,
  golden: 0,
  neon: 1,
  // a real city night: near-black blue overhead, a brown sodium glow at the
  // skyline, cool moonlit sky light over warm street-lit ground
  zenith: hex("#05070e"),
  horizon: hex("#2a221c"),
  glow: hex("#ff9a4a"),
  fog: hex("#16141a"),
  hemiSky: hex("#3c4660"),
  hemiGround: hex("#2a2118"),
  hemi: 0.45,
};
const DAWN: Key = {
  sun: 0.35,
  moon: 0,
  golden: 0.7,
  neon: 0.4,
  zenith: hex("#4a5a9a"),
  horizon: hex("#f0b494"),
  glow: hex("#ffb36b"),
  fog: hex("#c9a6a8"),
  hemiSky: hex("#ffd2b0"),
  hemiGround: hex("#5a4a52"),
  hemi: 1.5,
};
const DAY: Key = {
  sun: 1,
  moon: 0,
  golden: 0,
  neon: 0,
  zenith: hex("#3d7fd6"),
  horizon: hex("#c4e2ff"),
  glow: hex("#fff4e0"),
  fog: hex("#b9d4ea"),
  hemiSky: hex("#cfe6ff"),
  hemiGround: hex("#6b6a58"),
  hemi: 1.9,
};
const DUSK: Key = {
  sun: 0.4,
  moon: 0,
  golden: 1,
  neon: 0.5,
  zenith: hex("#2a3558"),
  horizon: hex("#e8925a"),
  glow: hex("#ff8a4a"),
  fog: hex("#9c8088"),
  hemiSky: hex("#ffb38a"),
  hemiGround: hex("#4a3346"),
  hemi: 1.5,
};

/** Key hours of the day (0..24), in order from midnight round to midnight: night until 5:00, dawn at 6:30, full day 9:00 to 17:00, dusk at 19:30, night again from 21:00. */
const KEYS: readonly (readonly [number, Key])[] = [
  [0, NIGHT],
  [5, NIGHT],
  [6.5, DAWN],
  [9, DAY],
  [17, DAY],
  [19.5, DUSK],
  [21, NIGHT],
  [24, NIGHT],
];

/** Smoothstep for 0..1: eases in and out so key hours blend without a visible seam. */
const ease = (t: number) => t * t * (3 - 2 * t);
/** Linear blend from `a` to `b` by `t`. */
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Linear blend of two colors. */
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

/**
 * Finds the two key entries around `hour` (wrapped into 0..24) and the eased
 * 0..1 blend between them: `a` at 0, `b` at 1. `keys` must be sorted by hour
 * and span 0 to 24.
 */
function sampleKeys<T>(
  hour: number,
  keys: readonly (readonly [number, T])[],
): { a: T; b: T; t: number } {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i + 2 < keys.length && (keys[i + 1]?.[0] ?? 24) <= h) i++;
  const [h0, a] = keys[i] ?? keys[0];
  const [h1, b] = keys[i + 1] ?? keys[keys.length - 1];
  const t = ease(h1 > h0 ? (h - h0) / (h1 - h0) : 0);
  return { a, b, t };
}

/** The light at `hour` (0..24, fractions for minutes; other values wrap round the day). */
export function daylightAt(hour: number): Daylight {
  const h = ((hour % 24) + 24) % 24;
  const { a, b, t } = sampleKeys(h, KEYS);
  // the sun's arc: up in the east at 6, overhead at 12.5, down in the west at 19
  const arc = (Math.PI * (h - 6)) / 13;
  const up = Math.sin(arc);
  const sunDirection: Rgb = [Math.cos(arc), Math.max(0.05, up), -0.35];
  const len = Math.hypot(...sunDirection);
  // the moon's arc: rising in the east at 18, overhead at midnight, down in the west at 6
  const moonHour = (h + 6) % 24;
  const moonArc = (Math.PI * moonHour) / 12;
  const moonUp = Math.sin(moonArc);
  const moonDirection: Rgb = [Math.cos(moonArc), Math.max(0.15, moonUp), -0.35];
  const moonLen = Math.hypot(...moonDirection);
  return {
    sun: mix(a.sun, b.sun, t),
    moon: mix(a.moon, b.moon, t),
    golden: mix(a.golden, b.golden, t),
    neon: mix(a.neon, b.neon, t),
    zenith: mixRgb(a.zenith, b.zenith, t),
    horizon: mixRgb(a.horizon, b.horizon, t),
    glow: mixRgb(a.glow, b.glow, t),
    fog: mixRgb(a.fog, b.fog, t),
    hemiSky: mixRgb(a.hemiSky, b.hemiSky, t),
    hemiGround: mixRgb(a.hemiGround, b.hemiGround, t),
    hemi: mix(a.hemi, b.hemi, t),
    sunDirection: [
      sunDirection[0] / len,
      sunDirection[1] / len,
      sunDirection[2] / len,
    ],
    sunElevation: up,
    moonDirection: [
      moonDirection[0] / moonLen,
      moonDirection[1] / moonLen,
      moonDirection[2] / moonLen,
    ],
    moonElevation: moonUp,
  };
}

/** The city (New York) hour of `date` (0 up to 24), with minutes as a fraction. */
export const hourOf = cityHourOf;

/** `?time=HH` or `?time=HH:MM` from a query string as an hour with minutes
 * as a fraction (e.g. 18.5), or null if absent or out of range (hour above
 * 23, minute above 59). */
export function parseTimeFlag(search: string): number | null {
  const m = /[?&]time=(\d{1,2})(?::(\d{2}))?(?:&|$)/.exec(search);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return h + min / 60;
}

/**
 * The tint of flat-lit street paint (lane marks, seams, manholes): white by
 * day so paint reads as paint, a dim violet at night so it does not glow
 * against the dark asphalt. `neon` is Daylight.neon (0 day, 1 night; clamped).
 */
export function laneTint(neon: number): Rgb {
  return mixRgb([1, 1, 1], [0.5, 0.45, 0.72], Math.min(1, Math.max(0, neon)));
}

/**
 * How hard a car's head and tail lamps shine: a dull glint by day, and by night
 * far past 1 so the lamp's color clips to full and, on the high tier, the
 * bloom pass (luminance threshold 1) flares it. A red lamp's luminance is a
 * fifth of a white one's, so the night gain has to be this high for the tail
 * lights to bloom at all. `neon` is Daylight.neon (0 day, 1 night; clamped),
 * so the gain runs from 0.15 to 7.15.
 */
export function lampGain(neon: number): number {
  return 0.15 + 7 * Math.min(1, Math.max(0, neon));
}

/**
 * The sky as seen through an indoor window: mostly the horizon band (a window
 * looks out, not up) with a little zenith, dimmed at night so the pane reads
 * as dark glass, not a lit panel. Interior lighting does not follow the hour;
 * only what a window shows does.
 */
export function windowSky(day: Daylight): Rgb {
  const sky = mixRgb(day.horizon, day.zenith, 0.3);
  const dim = mix(1, 0.55, Math.min(1, Math.max(0, day.neon)));
  return [sky[0] * dim, sky[1] * dim, sky[2] * dim];
}

/** The directional sun's light intensity at noon, in three.js light units (CityScene scales it by Daylight.sun). */
export const SUN_NOON_INTENSITY = 8;

/**
 * Upward cosine-weighted irradiance of the daytime panorama
 * (`wide_street_01.hdr`), measured as the sum of radiance * cos * solid angle
 * over its upper hemisphere. The file is sunless and overcast-style, so
 * `environmentIntensity` k adds about k * 0.99 of ambient light.
 */
export const HDRI_DAY_IRRADIANCE = 0.99;

/**
 * The hemisphere light's share of its usual strength while the daytime
 * panorama lights the city (Realistic tier with reflections). A clear sky adds
 * about a third of the sun's light (real noon: ~100k lux of sun, ~20k of sky);
 * the two-color hemisphere (1.5-1.9) is a flat stand-in for the same sky, so
 * by day it keeps only the golden-hour tint.
 */
export const HEMI_SHARE_WITH_HDRI = 0.15;

/**
 * The hemisphere's share at a given neon level (Daylight.neon, 0 day to 1
 * night) while the daytime panorama is loaded. It rises back to a full share
 * by neon 0.5, where CityScene swaps to the night panorama, so the lights do
 * not jump at the swap.
 */
export function hemiShareWithHdri(neon: number): number {
  const t = Math.min(1, Math.max(0, neon / 0.5));
  return mix(HEMI_SHARE_WITH_HDRI, 1, t);
}

/**
 * `environmentIntensity` for the daytime panorama at a given sun strength
 * (Daylight.sun, 0..1): sky light follows the sun, with a twilight floor.
 */
export function hdriDayIntensity(sun: number): number {
  // high enough that a facade in shadow still reads (Street View's clear-day
  // shadows are a few stops under the sun, not black): 0.15 at night, 1.2 at noon
  return 0.15 + 1.05 * Math.min(1, Math.max(0, sun));
}

/** Subtle per-hour color grade for the Realistic (Neutral tone-mapped) look. */
export type ColorGrade = {
  /** Multiplier for dark tones. */
  shadows: Rgb;
  /** Multiplier for mid tones. */
  mids: Rgb;
  /** Multiplier for bright tones. */
  highlights: Rgb;
  /** Saturation multiplier (1 = unchanged). */
  saturation: number;
};

// Grade looks: cool and slightly desaturated at night, warm highlights at
// dawn and (more so) at dusk, none (all 1) by day. Keyed like KEYS.
const GRADE_NIGHT: ColorGrade = {
  shadows: [0.94, 0.97, 1.06],
  mids: [0.96, 0.98, 1.04],
  highlights: [0.97, 0.99, 1.03],
  saturation: 0.95,
};
const GRADE_DAWN: ColorGrade = {
  shadows: [0.98, 0.99, 1.03],
  mids: [1.01, 1.0, 0.98],
  highlights: [1.04, 1.01, 0.95],
  saturation: 1.02,
};
const GRADE_DAY: ColorGrade = {
  shadows: [1, 1, 1],
  mids: [1, 1, 1],
  highlights: [1, 1, 1],
  saturation: 1,
};
const GRADE_DUSK: ColorGrade = {
  shadows: [0.97, 0.97, 1.02],
  mids: [1.02, 0.99, 0.96],
  highlights: [1.06, 1.0, 0.91],
  saturation: 1.04,
};

/** Key hours for the grade; the same schedule as KEYS. */
const GRADE_KEYS: readonly (readonly [number, ColorGrade])[] = [
  [0, GRADE_NIGHT],
  [5, GRADE_NIGHT],
  [6.5, GRADE_DAWN],
  [9, GRADE_DAY],
  [17, GRADE_DAY],
  [19.5, GRADE_DUSK],
  [21, GRADE_NIGHT],
  [24, GRADE_NIGHT],
];

/** The Realistic-look color grade at `hour` (0..24, smooth across key hours). */
export function colorGradeAt(hour: number): ColorGrade {
  const { a, b, t } = sampleKeys(hour, GRADE_KEYS);
  return {
    shadows: mixRgb(a.shadows, b.shadows, t),
    mids: mixRgb(a.mids, b.mids, t),
    highlights: mixRgb(a.highlights, b.highlights, t),
    saturation: mix(a.saturation, b.saturation, t),
  };
}
