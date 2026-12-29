// Unit tests for Flip City gym routine audio triggering and cancel cleanup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createGymAudioController } from "./audio.ts";
import { createRoutineSession } from "../../shared/routineSession.ts";
import {
  ROUTINE,
  ROUTINE_SECONDS,
} from "../../../../game/minigames/gymnastics.ts";
import type { SoundPlayback } from "../../../../audio/soundFiles.ts";
import type { OneShotId } from "../../../../audio/soundIds.ts";

type Call = { id: OneShotId; gain: number; stopped: boolean };

function makeFakePlayer() {
  const calls: Call[] = [];
  const pending: Array<{ call: Call; resolve: (p: SoundPlayback) => void }> =
    [];
  const play = (id: OneShotId, gain: number) =>
    new Promise<SoundPlayback | undefined>((resolve) => {
      const call: Call = { id, gain, stopped: false };
      calls.push(call);
      pending.push({
        call,
        resolve: (p) => resolve(p),
      });
    });
  const resolveAll = () => {
    while (pending.length) {
      const item = pending.shift();
      if (!item) break;
      item.resolve({
        setGain() {},
        stop() {
          item.call.stopped = true;
        },
      });
    }
  };
  return { play, calls, resolveAll };
}

test("gym audio plays equipment cues for start, stuck, near, miss and finish", async () => {
  const fake = makeFakePlayer();
  const audio = createGymAudioController(fake.play);

  audio.onStart();
  audio.onMark("stuck", 0, "press");
  audio.onMark("near", 1, "press");
  audio.onMark("miss", 2, "press");
  audio.onMark("miss", 3, "timeout");
  audio.onOver(10.2);

  fake.resolveAll();
  await Promise.resolve();

  assert.deepEqual(
    fake.calls.map(({ id, gain }) => [id, gain]),
    [
      ["gym-mat-land", 0.4],
      ["gym-mat-land", 0.72],
      ["gym-mat-land", 0.48],
      ["gym-stumble", 0.6],
      ["gym-stumble", 0.42],
      ["fight-cheer", 0.55],
    ],
  );
  assert.equal(audio.activeCount(), 6);

  audio.onLeave();
  assert.equal(audio.activeCount(), 0);
  assert.ok(fake.calls.every((c) => c.stopped));
});

test("cancelling a gym routine stops in-flight sounds once decoded", async () => {
  const fake = makeFakePlayer();
  const audio = createGymAudioController(fake.play);

  audio.onStart();
  audio.onMark("stuck", 0, "press");
  audio.onLeave();

  // Resolve after cancel: each handle must be stopped immediately and untracked.
  fake.resolveAll();
  await Promise.resolve();

  assert.equal(audio.activeCount(), 0);
  assert.ok(fake.calls.every((c) => c.stopped));
});

test("routine session hooks fire on start, press, timeout miss, over, and leave", async () => {
  const fake = makeFakePlayer();
  const audio = createGymAudioController(fake.play);
  const session = createRoutineSession(
    ROUTINE,
    ROUTINE_SECONDS,
    "gymnastics",
    audio,
  );

  // Start at t=0
  session.start(0);
  // Press right on Round-off (2.5s) -> stuck
  session.press(2500);
  // Tick past Back handspring (4.5s + 0.25s = 4.75s) -> timeout miss
  session.tick(4900);
  // Cancel routine
  session.leave();

  fake.resolveAll();
  await Promise.resolve();

  assert.deepEqual(
    fake.calls.map(({ id, gain }) => [id, gain]),
    [
      ["gym-mat-land", 0.4],
      ["gym-mat-land", 0.72],
      ["gym-stumble", 0.42],
    ],
  );
  assert.ok(fake.calls.every((c) => c.stopped));
});

test("onOver scales cheer volume for lower scores", async () => {
  const fake = makeFakePlayer();
  const audio = createGymAudioController(fake.play);

  audio.onOver(7.5);
  fake.resolveAll();
  await Promise.resolve();

  assert.deepEqual(
    fake.calls.map(({ id, gain }) => [id, gain]),
    [["fight-cheer", 0.35]],
  );
});
