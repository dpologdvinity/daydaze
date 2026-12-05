// Daylight: noon is full day, midnight is night with neon, evening glows gold,
// light changes smoothly and wraps, and the hour comes from the clock or ?time.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  colorGradeAt,
  daylightAt,
  HDRI_DAY_IRRADIANCE,
  HEMI_SHARE_WITH_HDRI,
  hemiShareWithHdri,
  SUN_NOON_INTENSITY,
  hdriDayIntensity,
  hourOf,
  lampGain,
  laneTint,
  parseTimeFlag,
  windowSky,
} from "./daylight.ts";

test("midnight is night: no sun, the neon at full, moon is up", () => {
  const d = daylightAt(0);
  assert.equal(d.sun, 0);
  assert.equal(d.moon, 1);
  assert.equal(d.neon, 1);
  assert.ok(d.moonElevation > 0, "moon overhead at midnight");
});

test("noon is full day: sun up, no moon or neon, a blue sky", () => {
  const d = daylightAt(12);
  assert.equal(d.sun, 1);
  assert.equal(d.moon, 0);
  assert.equal(d.neon, 0);
  const [r, , b] = d.zenith;
  assert.ok(b > r, "a blue zenith");
});

test("the evening glows gold, between day and night", () => {
  const d = daylightAt(19.5);
  assert.ok(d.golden > 0.6, `golden ${d.golden}`);
  assert.ok(d.sun > 0 && d.sun < 1);
  assert.ok(d.neon > 0 && d.neon < 1);
});

test("light changes smoothly through the whole day, and wraps at midnight", () => {
  let last = daylightAt(0);
  for (let m = 1; m <= 24 * 60; m++) {
    const d = daylightAt(m / 60);
    assert.ok(Math.abs(d.sun - last.sun) < 0.02, `jump at ${m} min`);
    assert.ok(Math.abs(d.neon - last.neon) < 0.02, `neon jump at ${m} min`);
    last = d;
  }
  assert.deepEqual(daylightAt(24), daylightAt(0));
});

test("the sun rises in the east, peaks at noon and sets in the west", () => {
  assert.ok(daylightAt(12).sunElevation > daylightAt(9).sunElevation);
  assert.ok(daylightAt(9).sunDirection[0] > 0, "morning sun in the east (+x)");
  assert.ok(daylightAt(16).sunDirection[0] < 0, "afternoon sun in the west");
});

test("the moon peaks at midnight and arcs across the night sky", () => {
  assert.ok(daylightAt(0).moonElevation > daylightAt(21).moonElevation);
  assert.ok(daylightAt(21).moonDirection[0] > 0, "evening moon in east (+x)");
  assert.ok(daylightAt(3).moonDirection[0] < 0, "late night moon in west");
});

test("directional celestial light never reaches zero intensity", () => {
  for (let m = 0; m < 24 * 60; m++) {
    const d = daylightAt(m / 60);
    // Even at dusk/dawn transition, combined celestial light maintains presence
    const celestialPresence = d.sun + d.moon;
    assert.ok(
      celestialPresence > 0.2,
      `low celestial light at ${m} min: ${celestialPresence}`,
    );
  }
});

test("the hour comes from the local clock, or ?time=HH:MM for screenshots", () => {
  assert.equal(hourOf(new Date("2026-10-26T18:30:00Z")), 14.5);
  assert.equal(parseTimeFlag("?time=21:15"), 21.25);
  assert.equal(parseTimeFlag("?time=8"), 8);
  assert.equal(parseTimeFlag("?time=25"), null);
  assert.equal(parseTimeFlag("?room=city"), null);
});

test("street paint is untinted by day and dim violet at night", () => {
  assert.deepEqual(laneTint(daylightAt(12).neon), [1, 1, 1]);
  const night = laneTint(daylightAt(23).neon);
  assert.ok(night[0] < 0.6 && night[2] > night[0], "dim and violet");
  assert.deepEqual(laneTint(5), laneTint(1));
});

test("car lamps are dull by day and well past the bloom threshold at night", () => {
  assert.ok(lampGain(daylightAt(12).neon) < 1);
  // even a red tail lamp (luminance about 0.2 of white) clears 1 at night
  assert.ok(lampGain(daylightAt(23).neon) * 0.2 > 1);
  assert.equal(lampGain(5), lampGain(1));
  assert.equal(lampGain(-1), lampGain(0));
});

// The sky seen through a room's window follows the hour (issue #110).
const lum = ([r, g, b]: readonly [number, number, number]) =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

test("windowSky: a blue day sky, a warm dusk, a dark night", () => {
  const noon = windowSky(daylightAt(12));
  assert.ok(noon[2] > noon[0], "blue at noon");
  const dusk = windowSky(daylightAt(19));
  assert.ok(dusk[0] > dusk[2], "warm at dusk");
  const night = windowSky(daylightAt(23.5));
  assert.ok(lum(night) < lum(noon) / 2, "much darker at night than noon");
  assert.ok(lum(night) > 0, "night is dim, not black");
});

test("windowSky: stays in 0..1 at every hour and wraps past midnight", () => {
  for (let h = 0; h < 24; h += 0.25) {
    for (const c of windowSky(daylightAt(h))) assert.ok(c >= 0 && c <= 1);
  }
  assert.deepEqual(windowSky(daylightAt(25)), windowSky(daylightAt(1)));
});

test("colorGradeAt: neutral by day, warm at dusk, cool at night", () => {
  const noon = colorGradeAt(12);
  assert.deepEqual(noon.shadows, [1, 1, 1]);
  assert.deepEqual(noon.mids, [1, 1, 1]);
  assert.deepEqual(noon.highlights, [1, 1, 1]);
  assert.equal(noon.saturation, 1);

  const dusk = colorGradeAt(19.5);
  assert.ok(dusk.highlights[0] > dusk.highlights[2], "warm dusk highlights");
  assert.ok(dusk.mids[0] > dusk.mids[2], "warm dusk mids");

  const night = colorGradeAt(0);
  assert.ok(night.shadows[2] > night.shadows[0], "cool night shadows");
  assert.ok(night.mids[2] > night.mids[0], "cool night mids");
  assert.ok(night.saturation < 1, "subtle night muted color");
});

test("colorGradeAt: smooth across every minute and wraps at midnight", () => {
  let last = colorGradeAt(0);
  for (let m = 1; m <= 24 * 60; m++) {
    const g = colorGradeAt(m / 60);
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(g.shadows[i] - last.shadows[i]) < 0.01);
      assert.ok(Math.abs(g.mids[i] - last.mids[i]) < 0.01);
      assert.ok(Math.abs(g.highlights[i] - last.highlights[i]) < 0.01);
    }
    assert.ok(Math.abs(g.saturation - last.saturation) < 0.01);
    last = g;
  }
  assert.deepEqual(colorGradeAt(24), colorGradeAt(0));
  assert.deepEqual(colorGradeAt(-1), colorGradeAt(23));
});

test("hdriDayIntensity: sky light follows the sun, never zero or past the noon level", () => {
  assert.ok(hdriDayIntensity(0) > 0);
  assert.ok(hdriDayIntensity(0.35) < hdriDayIntensity(1));
  assert.equal(hdriDayIntensity(2), hdriDayIntensity(1));
  // noon: the hemisphere's remaining share plus the panorama stays near a third of the sun
  const ambient =
    daylightAt(12).hemi * HEMI_SHARE_WITH_HDRI +
    hdriDayIntensity(1) * HDRI_DAY_IRRADIANCE;
  assert.ok(ambient / (SUN_NOON_INTENSITY * daylightAt(12).sun) < 0.4);
});

test("hemiShareWithHdri: a small share by day, a full one by the day/night swap, never jumping", () => {
  assert.equal(hemiShareWithHdri(0), HEMI_SHARE_WITH_HDRI);
  assert.equal(hemiShareWithHdri(0.5), 1);
  assert.equal(hemiShareWithHdri(1), 1);
  let last = 0;
  for (let n = 0; n <= 100; n++) {
    const share = hemiShareWithHdri(n / 100);
    assert.ok(share >= last);
    last = share;
  }
});
