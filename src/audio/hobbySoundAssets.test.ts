// Recorded hobby actions ship as short mono Opus files with source credits.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { COOK_ACTIONS } from "../game/hobbies/cooking.ts";
import { CREDITS } from "../game/core/credits.ts";
import { typedKeys } from "../game/core/typed.ts";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { soundsFor } from "./ambience.ts";
import { playCachedSound, playSoundFile, preloadSounds } from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";

const SOURCES = {
  "crop-plant": 540264,
  "crop-water": 419407,
  "crop-harvest": 178615,
  "crop-rare": 878616,
  "cooking-wash": 212177,
  "cooking-chop": 829282,
  "cooking-mix": 671469,
  "cooking-heat": 683522,
  "cooking-plate": 420440,
  "craft-paper": 398896,
  "craft-straw": 734643,
  "craft-ceramic": 460243,
  "find-pickup": 822565,
  "find-discovery": 678384,
  "museum-donation": 878620,
  "pet-click": 513862,
  "pet-applause": 241985,
} satisfies Partial<Record<OneShotId, number>>;

test("recorded hobby sounds have Opus container headers and CC0 attribution", () => {
  const credits =
    CREDITS.find((group) => group.title === "Audio")?.entries ?? [];
  for (const action of COOK_ACTIONS)
    assert.ok(Object.hasOwn(SOURCES, `cooking-${action}`));
  for (const id of typedKeys(SOURCES)) {
    const bytes = readFileSync(
      new URL(`../../public/audio/${id}.ogg`, import.meta.url),
    );
    assert.equal(bytes.toString("ascii", 0, 4), "OggS", id);
    // The first Ogg page carries the Opus identification packet.
    const header = 27 + bytes[26];
    assert.equal(bytes.toString("ascii", header, header + 8), "OpusHead", id);
    assert.equal(bytes[header + 9], 1, id);
    const lastPage = bytes.lastIndexOf("OggS");
    assert.ok(lastPage > header, id);
    assert.equal(bytes[lastPage + 5] & 4, 4, id); // end of stream
    assert.ok(
      bytes.readBigUInt64LE(lastPage + 6) >
        BigInt(bytes.readUInt16LE(header + 10)),
      id,
    );
    const credit = credits.find((entry) =>
      entry.url.endsWith(`/sounds/${SOURCES[id]}/`),
    );
    assert.equal(credit?.license, "CC0 1.0", id);
  }
});

test("pet cues and farm and garden chores are preloaded with their rooms", () => {
  for (const id of typedKeys(SOURCES)) {
    if (id.startsWith("crop-")) {
      assert.ok(soundsFor("farm").includes(id));
      assert.ok(soundsFor("garden").includes(id));
    }
    if (id.startsWith("pet-")) assert.ok(soundsFor("zoo").includes(id));
  }
});

test("recorded hobby effects do not fetch or throw before Web Audio is available", async (t) => {
  const prev: unknown = Reflect.get(globalThis, "AudioContext");
  const fetch = t.mock.method(globalThis, "fetch", () =>
    Promise.reject(new Error("Unexpected fetch")),
  );
  try {
    Reflect.deleteProperty(globalThis, "AudioContext");
    resetSharedAudioBusForTests();
    const ids = typedKeys(SOURCES);
    preloadSounds(ids);
    for (const id of ids) {
      assert.equal(playCachedSound(id), false);
      await playSoundFile(id);
    }
    assert.equal(fetch.mock.callCount(), 0);
  } finally {
    if (prev !== undefined) Reflect.set(globalThis, "AudioContext", prev);
    resetSharedAudioBusForTests();
  }
});
