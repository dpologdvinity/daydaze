// Transit and vendor sound decisions are independent of the browser clock.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { TRANSIT_SOUND_IDS, STREET_LOOP_IDS } from "./soundIds.ts";
import { soundsFor } from "./ambience.ts";
import {
  busAudioFrame,
  streetAudioLevel,
  marketAudioLevels,
} from "./streetAudio.ts";

test("an arrival and a departure trigger once, even for a passenger", () => {
  const state = { stop: null };
  const first = busAudioFrame(state, true, -1, 0, false);
  assert.equal(first.cue, null);
  assert.ok(first.moving > 0);
  assert.equal(first.idle, 0);
  const arrival = busAudioFrame(state, true, 0, 0, false);
  assert.equal(arrival.cue, "arrive");
  assert.ok(arrival.idle > 0);
  assert.equal(arrival.moving, 0);
  assert.equal(busAudioFrame(state, true, 0, 0, true).cue, null);
  assert.equal(busAudioFrame(state, true, -1, 0, true).cue, "depart");
  assert.equal(busAudioFrame(state, true, -1, 0, true).cue, null);
});

test("far away, inactive and closed sources are silent", () => {
  const state = { stop: null };
  busAudioFrame(state, true, -1, 90, false);
  assert.deepEqual(busAudioFrame(state, true, 2, 90, false), {
    idle: 0,
    moving: 0,
    cue: "arrive",
    door: 0,
  });
  assert.deepEqual(busAudioFrame(state, false, 2, 0, true), {
    idle: 0,
    moving: 0,
    cue: null,
    door: 0,
  });
  assert.equal(busAudioFrame(state, true, 2, 0, false).cue, null);
  assert.equal(streetAudioLevel(false, 0, 35, 0.2), 0);
  assert.equal(streetAudioLevel(true, 35, 35, 0.2), 0);
  assert.equal(streetAudioLevel(true, 17.5, 35, 0.2), 0.05);
  assert.deepEqual(marketAudioLevels(false, 0, 0), { crowd: 0, sizzle: 0 });
  assert.deepEqual(marketAudioLevels(true, 50, 10), { crowd: 0, sizzle: 0 });
  const near = marketAudioLevels(true, 0, 0);
  assert.ok(near.crowd > 0 && near.sizzle > 0);
});

test("all street recordings ship in both formats, with only city one-shots preloaded", () => {
  for (const id of [...TRANSIT_SOUND_IDS, ...STREET_LOOP_IDS])
    for (const format of ["ogg", "mp3"])
      assert.ok(
        existsSync(
          new URL(`../../public/audio/${id}.${format}`, import.meta.url),
        ),
        id,
      );
  const city = soundsFor("city");
  for (const id of TRANSIT_SOUND_IDS) {
    assert.ok(city.includes(id));
    assert.ok(!soundsFor("apartment").includes(id));
  }
  assert.ok(!city.includes("bus-door"));
});
