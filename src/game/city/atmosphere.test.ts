// Tests for city atmospheric parameters: exponential height-fog density,
// golden-hour light shafts, driving motion blur and dust mote visibility.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cityFogDensity,
  drivingBlurStrength,
  dustVisibility,
  rainSplashY,
  sunShaftsLook,
} from "./atmosphere.ts";

test("cityFogDensity grows at night and in storms, and eases with far draw distance", () => {
  const clearDay = cityFogDensity({ sun: 1, rain: 0, storm: false, far: 600 });
  const night = cityFogDensity({ sun: 0, rain: 0, storm: false, far: 600 });
  const stormDay = cityFogDensity({ sun: 0.7, rain: 1, storm: true, far: 600 });
  const farDay = cityFogDensity({ sun: 1, rain: 0, storm: false, far: 900 });
  assert.ok(clearDay > 0.002 && clearDay < 0.006);
  assert.ok(night > clearDay);
  assert.ok(stormDay > clearDay);
  assert.ok(farDay < clearDay);
});

test("sunShaftsLook peaks at golden hour when facing the sun and turns off at night", () => {
  const goldenFacing = sunShaftsLook({
    sun: 0.4,
    golden: 1,
    rain: 0,
    storm: false,
    alignment: 0.9,
  });
  const middayFacing = sunShaftsLook({
    sun: 1,
    golden: 0,
    rain: 0,
    storm: false,
    alignment: 0.9,
  });
  const turnedAway = sunShaftsLook({
    sun: 0.4,
    golden: 1,
    rain: 0,
    storm: false,
    alignment: -0.2,
  });
  const night = sunShaftsLook({
    sun: 0,
    golden: 0,
    rain: 0,
    storm: false,
    alignment: 1,
  });
  assert.equal(goldenFacing.active, true);
  assert.ok(goldenFacing.exposure > middayFacing.exposure);
  assert.ok(goldenFacing.weight > middayFacing.weight);
  assert.equal(turnedAway.active, false);
  assert.equal(turnedAway.exposure, 0);
  assert.equal(night.active, false);
});

test("drivingBlurStrength stays zero while walking or crawling and ramps smoothly at speed", () => {
  assert.equal(drivingBlurStrength(0), 0);
  assert.equal(drivingBlurStrength(3.5), 0);
  const medium = drivingBlurStrength(15);
  const fast = drivingBlurStrength(32);
  const reverse = drivingBlurStrength(-18);
  assert.ok(medium > 0 && medium < fast);
  assert.ok(fast <= 1 && fast > 0.7);
  assert.ok(reverse > 0);
});

test("dustVisibility is warmer and brighter in daylight than at night or in heavy rain", () => {
  const golden = dustVisibility({ sun: 0.4, golden: 1, rain: 0, storm: false });
  const night = dustVisibility({ sun: 0, golden: 0, rain: 0, storm: false });
  const storm = dustVisibility({ sun: 0.5, golden: 0, rain: 1, storm: true });
  assert.ok(golden.opacity > storm.opacity);
  assert.ok(golden.warmth > night.warmth);
  assert.ok(night.opacity >= 0);
});

test("rainSplashY places splashes at road/sand level and raised sidewalk/boardwalk level", () => {
  assert.equal(rainSplashY(0, 0), 0.03);
  assert.equal(rainSplashY(0, 9.5), 0.16);
  assert.equal(rainSplashY(40, 283), 0.16);
  assert.equal(rainSplashY(40, 295), 0.03);
});
