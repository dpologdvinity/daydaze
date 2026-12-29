// Tests for the storm scheduler: rare, deterministic, inside its slot, with a
// ramp at each end and lightning that flashes only briefly.
import assert from "node:assert/strict";
import test from "node:test";
import { hash, hash2 } from "../hash.ts";
import {
  STORM_FOG_COLOR,
  STORM_HEMI_GROUND,
  STORM_HEMI_SKY,
  STORM_LENGTH,
  STORM_RAMP,
  STORM_SLOT,
  STORM_SUN_COLOR,
  createThunderTracker,
  lightningAt,
  lightningWindow,
  nextStormIn,
  pollThunder,
  rainAudioLevels,
  recordedRainLevel,
  stormHemiFactor,
  thunderVariant,
  stormInto,
  stormOccurs,
  stormOffset,
  stormSlotFrom,
  stormStart,
  stormStrength,
  stormStrike,
  stormSunFactor,
  stormTint,
} from "./storm.ts";

const SLOT = stormSlotFrom(1000);

test("a storm is rare, and starts inside its slot", () => {
  let storms = 0;
  for (let slot = 1000; slot < 1400; slot++) {
    if (!stormOccurs(slot)) continue;
    storms++;
    const o = stormOffset(slot);
    assert.ok(o >= 0 && o + STORM_LENGTH <= STORM_SLOT);
    assert.equal(stormOffset(slot), o);
  }
  assert.ok(storms > 90 && storms < 150, `${storms} storms in 400 slots`);
  assert.ok(STORM_LENGTH / STORM_SLOT < 0.05);
});

test("stormInto is the seconds into the storm, or null outside it", () => {
  const start = stormStart(SLOT);
  assert.equal(stormInto(start - 1), null);
  assert.equal(stormInto(start), 0);
  assert.equal(stormInto(start + 30), 30);
  assert.equal(stormInto(start + STORM_LENGTH), null);
});

test("a slot without a storm is never live", () => {
  let quiet = 1000;
  while (stormOccurs(quiet)) quiet++;
  assert.equal(stormInto(quiet * STORM_SLOT + stormOffset(quiet) + 5), null);
});

test("nextStormIn counts down, is 0 during, and skips quiet slots", () => {
  const start = stormStart(SLOT);
  assert.equal(nextStormIn(start - 10), 10);
  assert.equal(nextStormIn(start + 5), 0);
  const after = start + STORM_LENGTH;
  const next = stormStart(stormSlotFrom(SLOT + 1));
  assert.equal(nextStormIn(after), next - after);
});

test("the storm builds, holds and clears", () => {
  const start = stormStart(SLOT);
  assert.equal(stormStrength(start - 1), 0);
  assert.equal(stormStrength(start), 0);
  assert.equal(stormStrength(start + STORM_RAMP / 2), 0.5);
  assert.equal(stormStrength(start + STORM_LENGTH / 2), 1);
  assert.ok(stormStrength(start + STORM_LENGTH - 1) < 0.1);
  assert.equal(stormStrength(start + STORM_LENGTH), 0);
});

test("lightning is brief and bright, in some windows only", () => {
  let lit = 0;
  let peak = 0;
  const n = 6000;
  for (let i = 0; i < n; i++) {
    const f = lightningAt(i * 0.1);
    assert.ok(f >= 0 && f <= 1);
    if (f > 0) lit++;
    peak = Math.max(peak, f);
  }
  assert.ok(peak > 0.9);
  assert.ok(lit > 0 && lit / n < 0.1, `flashing ${lit / n} of the time`);
  assert.equal(lightningAt(123.4), lightningAt(123.4));
});

test("hash2 is hash without the rest array", () => {
  for (let i = 0; i < 50; i++)
    assert.equal(hash2(i * 1.7, 6.02), hash(i * 1.7, 6.02));
});

test("stormStrike produces deterministic strikes with delayed thunder", () => {
  let strikes = 0;
  for (let w = 0; w < 200; w++) {
    const s = stormStrike(w);
    if (!s) continue;
    strikes++;
    assert.deepEqual(stormStrike(w), s);
    assert.ok(s.at >= w * 6 && s.at < w * 6 + 4);
    assert.ok(s.thunderAt > s.at && s.thunderAt <= s.at + 2.3);
    assert.ok(s.strength >= 0.55 && s.strength <= 1);
    assert.equal(lightningWindow(s.at), w);
    assert.equal(lightningAt(s.at), 1);
  }
  assert.ok(strikes > 60 && strikes < 160, `${strikes} strikes in 200 windows`);
});

test("createThunderTracker and pollThunder play future strikes once and skip past ones", () => {
  let sample = 0;
  while (!stormStrike(sample)) sample++;
  const strike = stormStrike(sample);
  assert.ok(strike);

  // Mounting before thunder inside the SAME window still catches that strike once.
  const sameWindow = createThunderTracker(strike.at);
  assert.equal(pollThunder(sameWindow, strike.at), 0);
  assert.equal(pollThunder(sameWindow, strike.thunderAt - 0.01), 0);
  assert.equal(
    pollThunder(sameWindow, strike.thunderAt + 0.01),
    strike.strength,
  );
  assert.equal(pollThunder(sameWindow, strike.thunderAt + 0.1), 0);

  // Mounting after thunder inside the same window must NOT replay it.
  const afterStrike = createThunderTracker(strike.thunderAt + 0.01);
  assert.equal(pollThunder(afterStrike, strike.thunderAt + 0.05), 0);

  // A strike whose thunder arrives just past the next window boundary still fires.
  let cross = -1;
  for (let w = 0; w < 2000; w++) {
    const s = stormStrike(w);
    if (s && s.thunderAt >= (w + 1) * 6 && !stormStrike(w + 1)) {
      cross = w;
      break;
    }
  }
  assert.ok(cross >= 0, "found a strike crossing a window boundary");
  const late = stormStrike(cross);
  assert.ok(late);
  const crossTracker = createThunderTracker(late.at);
  assert.equal(pollThunder(crossTracker, late.thunderAt - 0.05), 0);
  assert.equal(pollThunder(crossTracker, late.thunderAt + 0.05), late.strength);

  // Forward jump skips stale cached strikes; backward clock jump resets cleanly.
  const jumped = createThunderTracker(strike.at);
  assert.equal(pollThunder(jumped, strike.thunderAt + 600), 0);
  assert.ok(
    jumped.checkedWindow >= lightningWindow(strike.thunderAt + 600) - 1,
  );
  assert.equal(pollThunder(jumped, strike.at), 0);
  assert.equal(pollThunder(jumped, strike.thunderAt + 0.01), strike.strength);
});

test("stormTint, sun and hemi factors darken daytime lighting smoothly", () => {
  const clearDay = [0.72, 0.83, 0.92] as const;
  assert.deepEqual(stormTint(clearDay, STORM_FOG_COLOR, 0), [...clearDay]);
  assert.deepEqual(stormTint(clearDay, STORM_FOG_COLOR, 1), [
    ...STORM_FOG_COLOR,
  ]);
  const mid = stormTint(clearDay, STORM_SUN_COLOR, 0.5);
  assert.ok(mid[0] < clearDay[0] && mid[0] > STORM_SUN_COLOR[0]);
  const out: [number, number, number] = [0, 0, 0];
  assert.equal(stormTint(clearDay, STORM_HEMI_SKY, 1, out), out);
  assert.ok(STORM_HEMI_GROUND[0] < STORM_HEMI_SKY[0]);

  assert.equal(stormSunFactor(0, false), 1);
  assert.equal(stormSunFactor(0, true), 1);
  assert.ok(stormSunFactor(1, true) < stormSunFactor(1, false));
  assert.ok(stormSunFactor(1, true) > 0 && stormSunFactor(1, true) < 0.2);

  assert.equal(stormHemiFactor(0, 0), 1);
  assert.ok(stormHemiFactor(1, 1) < stormHemiFactor(1, 0));
  assert.ok(stormHemiFactor(1, 1) > 0.3 && stormHemiFactor(1, 1) < 0.5);
});

test("rainAudioLevels scales hiss and wind with rain, storm and shelter", () => {
  const dry = rainAudioLevels(0, 0);
  assert.equal(dry.hiss, 0);
  assert.equal(dry.wind, 0);

  const drizzle = rainAudioLevels(0.5, 0);
  const storm = rainAudioLevels(1, 1);
  const indoor = rainAudioLevels(1, 1, true);
  assert.ok(drizzle.hiss > 0 && storm.hiss > drizzle.hiss);
  assert.ok(storm.hissFreq > drizzle.hissFreq);
  assert.ok(storm.wind > drizzle.wind);
  assert.ok(indoor.hiss < storm.hiss && indoor.wind < storm.wind);
  assert.ok(indoor.hissFreq < storm.hissFreq);
});

test("recordedRainLevel scales cleanly, clamps inputs, and muffles indoors", () => {
  assert.equal(recordedRainLevel(0, 0), 0);
  assert.equal(recordedRainLevel(0, 1), 0);
  assert.equal(recordedRainLevel(-0.5, 1), 0);

  const light = recordedRainLevel(0.4, 0);
  const fullRain = recordedRainLevel(1, 0);
  const fullStorm = recordedRainLevel(1, 1);
  const overClamped = recordedRainLevel(2, 2);
  const indoor = recordedRainLevel(1, 1, true);

  assert.ok(light > 0 && light < fullRain);
  assert.ok(fullRain < fullStorm);
  assert.equal(overClamped, fullStorm);
  assert.ok(indoor > 0 && indoor < fullStorm);
});

test("thunderVariant splits distant and close strikes", () => {
  assert.equal(thunderVariant(0.55), 0);
  assert.equal(thunderVariant(0.79), 0);
  assert.equal(thunderVariant(0.8), 1);
  assert.equal(thunderVariant(1), 1);
});
