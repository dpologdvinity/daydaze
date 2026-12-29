// Tests for apartment furnishing/appliance sound cues: cooldown gating,
// locked-bus non-suppression, and real Ogg Opus files on disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { APARTMENT_SOUND_IDS } from "../../../audio/soundIds.ts";
import {
  APARTMENT_CUE_COOLDOWN_MS,
  createApartmentSoundPlayer,
  type ApartmentSoundId,
} from "./apartmentAudio.ts";

test("all apartment sound ids have encoded Ogg Opus files in public/audio", () => {
  for (const id of APARTMENT_SOUND_IDS) {
    assert.ok(
      existsSync(
        new URL(`../../../../public/audio/${id}.ogg`, import.meta.url),
      ),
      `missing public/audio/${id}.ogg`,
    );
  }
});

test("cooldown suppresses rapid repeats of the same cue but allows other cues", () => {
  let time = 1000;
  const calls: { id: ApartmentSoundId; gain: number; rate: number }[] = [];
  const player = createApartmentSoundPlayer(
    (id, gain, rate) => {
      calls.push({ id, gain, rate });
      return true;
    },
    () => time,
  );

  assert.equal(player.play("place"), true);
  assert.equal(player.play("place"), false);
  assert.equal(player.play("switch"), true);

  time += APARTMENT_CUE_COOLDOWN_MS - 1;
  assert.equal(player.play("place"), false);

  time += 1;
  assert.equal(player.play("place"), true);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].id, "apartment-place");
  assert.equal(calls[1].id, "apartment-switch");
  assert.equal(calls[2].id, "apartment-place");
});

test("a muted or locked SFX bus does not consume the cooldown window", () => {
  let unlocked = false;
  const calls: ApartmentSoundId[] = [];
  const player = createApartmentSoundPlayer(
    (id) => {
      if (!unlocked) return false;
      calls.push(id);
      return true;
    },
    () => 500,
  );

  assert.equal(player.play("move"), false);
  unlocked = true;
  assert.equal(player.play("move"), true);
  assert.deepEqual(calls, ["apartment-move"]);
});

test("reset clears active cooldowns", () => {
  const player = createApartmentSoundPlayer(
    () => true,
    () => 0,
  );
  assert.equal(player.play("cancel"), true);
  assert.equal(player.play("cancel"), false);
  player.reset();
  assert.equal(player.play("cancel"), true);
});
