// Animal-specific pet interaction recordings, species mapping, cooldowns,
// pet-change resets, and cancellation on venue exit.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CREDITS } from "../game/core/credits.ts";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { soundsFor } from "./ambience.ts";
import {
  PET_SOUND_COOLDOWN_MS,
  createPetSoundController,
  petSoundFor,
  playPetSound,
  resetPetSound,
  stopPetSound,
  type PetInteraction,
} from "./petSounds.ts";
import { preloadSounds } from "./soundFiles.ts";
import { PET_SOUND_IDS, type OneShotId } from "./soundIds.ts";

const PET_SOURCES: Record<(typeof PET_SOUND_IDS)[number], number> = {
  "pet-dog": 137981,
  "pet-cat-meow": 95516,
  "pet-cat-purr": 690620,
};

test("pet interaction audio files are valid mono Opus with CC0 attribution", () => {
  const credits =
    CREDITS.find((group) => group.title === "Audio")?.entries ?? [];
  for (const id of PET_SOUND_IDS) {
    const bytes = readFileSync(
      new URL(`../../public/audio/${id}.ogg`, import.meta.url),
    );
    assert.equal(bytes.toString("ascii", 0, 4), "OggS", id);
    const header = 27 + bytes[26];
    assert.equal(bytes.toString("ascii", header, header + 8), "OpusHead", id);
    assert.equal(bytes[header + 9], 1, id); // mono
    const lastPage = bytes.lastIndexOf("OggS");
    assert.ok(lastPage > header, id);
    assert.equal(bytes[lastPage + 5] & 4, 4, id); // end of stream
    const credit = credits.find((entry) =>
      entry.url.endsWith(`/sounds/${PET_SOURCES[id]}/`),
    );
    assert.equal(credit?.license, "CC0 1.0", id);
  }
});

test("pet interaction recordings are preloaded where pets live", () => {
  for (const room of ["zoo", "city", "apartment"] as const) {
    const list = soundsFor(room);
    for (const id of PET_SOUND_IDS) {
      assert.ok(list.includes(id), `${room} should preload ${id}`);
    }
  }
});

test("petSoundFor maps species to appropriate sounds and leaves rabbits silent", () => {
  const all: PetInteraction[] = ["adopt", "treat", "leash", "wake", "cue"];
  for (const dog of ["husky", "shibainu", "labrador"] as const) {
    for (const action of all) {
      assert.equal(petSoundFor(dog, action), "pet-dog");
    }
  }
  assert.equal(petSoundFor("cat", "treat"), "pet-cat-purr");
  for (const action of ["adopt", "leash", "wake", "cue"] as const) {
    assert.equal(petSoundFor("cat", action), "pet-cat-meow");
  }
  for (const action of all) {
    assert.equal(petSoundFor("rabbit", action), null);
  }
});

test("controller enforces cooldown, resets on pet change, and stops on exit", async () => {
  let now = 1000;
  const calls: { id: OneShotId; gain: number; stopped: boolean }[] = [];
  const controller = createPetSoundController(
    async (id, gain) => {
      const entry = { id, gain, stopped: false };
      calls.push(entry);
      return {
        setGain: () => undefined,
        stop: () => {
          entry.stopped = true;
        },
      };
    },
    () => now,
  );

  // First play fires.
  assert.equal(controller.play("cat", "treat"), "pet-cat-purr");
  await Promise.resolve();
  assert.equal(calls.length, 1);

  // Repeated input within cooldown is suppressed.
  now += PET_SOUND_COOLDOWN_MS - 1;
  assert.equal(controller.play("cat", "adopt"), null);
  assert.equal(calls.length, 1);

  // Switching pet species resets cooldown and stops the previous voice.
  assert.equal(controller.play("shibainu", "adopt"), "pet-dog");
  await Promise.resolve();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].stopped, true);

  // After cooldown expires, same pet can speak again.
  now += PET_SOUND_COOLDOWN_MS;
  assert.equal(controller.play("shibainu", "leash"), "pet-dog");
  await Promise.resolve();
  assert.equal(calls.length, 3);
  assert.equal(calls[1].stopped, true);

  // Venue exit stops active playback.
  controller.stop();
  assert.equal(calls[2].stopped, true);

  // Reset clears cooldown so the next interaction plays immediately.
  controller.reset();
  assert.equal(controller.play("cat", "wake"), "pet-cat-meow");
  await Promise.resolve();
  assert.equal(calls.length, 4);

  // Rabbit never invokes playback.
  now += PET_SOUND_COOLDOWN_MS * 2;
  assert.equal(controller.play("rabbit", "adopt"), null);
  assert.equal(calls.length, 4);
});

test("pet sounds do not fetch or throw before Web Audio is available", async (t) => {
  const prev: unknown = Reflect.get(globalThis, "AudioContext");
  const fetch = t.mock.method(globalThis, "fetch", () =>
    Promise.reject(new Error("Unexpected fetch")),
  );
  try {
    Reflect.deleteProperty(globalThis, "AudioContext");
    resetSharedAudioBusForTests();
    resetPetSound();
    preloadSounds(PET_SOUND_IDS);
    assert.equal(playPetSound("cat", "treat"), "pet-cat-purr");
    stopPetSound();
    resetPetSound();
    await Promise.resolve();
    assert.equal(fetch.mock.callCount(), 0);
  } finally {
    if (prev !== undefined) Reflect.set(globalThis, "AudioContext", prev);
    resetSharedAudioBusForTests();
  }
});
