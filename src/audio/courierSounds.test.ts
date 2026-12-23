// Courier sounds use licensed one-shots, preload in the city, and share mute.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { playCourierCue } from "./courierSounds.ts";
import { soundsFor } from "./ambience.ts";
import { COURIER_SOUND_IDS, type OneShotId } from "./soundIds.ts";

test("courier one-shots have both formats and preload in the city", () => {
  for (const id of COURIER_SOUND_IDS) {
    assert.ok(soundsFor("city").includes(id));
    for (const extension of ["ogg", "mp3"])
      assert.ok(
        existsSync(
          new URL(`../../public/audio/${id}.${extension}`, import.meta.url),
        ),
      );
  }
});

test("courier events play dedicated recordings and vary cargo impacts", async () => {
  const played: OneShotId[] = [];
  const play = (id: OneShotId) => {
    played.push(id);
    return Promise.resolve();
  };
  for (const cue of [
    "accepted",
    "handoff",
    "warning",
    "delivered",
    "failed",
    "seized",
    "damage",
    "damage",
    "damage",
  ] as const)
    await playCourierCue(cue, play);
  assert.deepEqual(played.slice(0, 7), [
    "courier-phone",
    "courier-handoff",
    "courier-warning",
    "courier-success",
    "courier-cash",
    "courier-failed",
    "courier-seized",
  ]);
  assert.deepEqual(
    new Set(played.slice(7)),
    new Set([
      "courier-damage-box",
      "courier-damage-jars",
      "courier-damage-rattle",
    ]),
  );
});

test("courier recordings stay safe when Web Audio is unavailable", async () => {
  resetSharedAudioBusForTests();
  await playCourierCue("accepted");
  await playCourierCue("delivered");
});
