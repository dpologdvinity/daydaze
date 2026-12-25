// Recorded travel and vehicle door assets and their room preloads.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { soundsFor } from "./ambience.ts";
import { ROOM_DOOR_SOUND_IDS, CAR_DOOR_SOUND_IDS } from "./soundIds.ts";

test("recorded room doors are preloaded everywhere and car doors in the city", () => {
  for (const id of ROOM_DOOR_SOUND_IDS) {
    assert.ok(soundsFor("city").includes(id));
    assert.ok(soundsFor("apartment").includes(id));
  }
  for (const id of CAR_DOOR_SOUND_IDS) {
    assert.ok(soundsFor("city").includes(id));
    assert.ok(!soundsFor("apartment").includes(id));
  }
  for (const id of [...ROOM_DOOR_SOUND_IDS, ...CAR_DOOR_SOUND_IDS]) {
    for (const format of ["ogg", "mp3"])
      assert.ok(existsSync(`public/audio/${id}.${format}`), `${id}.${format}`);
  }
});
