// Unit tests for Flip City gym routine audio triggering and cancel cleanup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createGymAudioController } from "./audio.ts";
import { createRoutineSession } from "../../shared/routineSession.ts";
import {
  ROUTINE,
  ROUTINE_SECONDS,
} from "../../../../game/minigames/gymnastics.ts";
import { clearPending, prizeDesk } from "../../../ui/state/prizeDesk.ts";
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

test("gym audio ignores empty handles, failed loads, and stop errors", async () => {
  let mode: "undefined" | "reject" | "throw-active" | "throw-cancelled" =
    "undefined";
  let resolveCancelled: ((p: SoundPlayback) => void) | undefined;
  const audio = createGymAudioController((_id, _gain) => {
    if (mode === "undefined") return Promise.resolve(undefined);
    if (mode === "reject") return Promise.reject(new Error("decode failed"));
    if (mode === "throw-active") {
      return Promise.resolve({
        setGain() {},
        stop() {
          throw new Error("already stopped");
        },
      });
    }
    return new Promise((resolve) => {
      resolveCancelled = resolve;
    });
  });

  // Undefined handle is ignored.
  audio.onStart();
  await Promise.resolve();
  assert.equal(audio.activeCount(), 0);

  // Rejected playback promise is swallowed.
  mode = "reject";
  audio.onStart();
  await Promise.resolve();
  assert.equal(audio.activeCount(), 0);

  // Throwing stop() on an active handle does not throw on leave.
  mode = "throw-active";
  audio.onStart();
  await Promise.resolve();
  assert.equal(audio.activeCount(), 1);
  assert.doesNotThrow(() => audio.onLeave());
  assert.equal(audio.activeCount(), 0);

  // Throwing stop() on a handle resolved after cancel is swallowed.
  mode = "throw-cancelled";
  audio.onStart();
  audio.onLeave();
  resolveCancelled?.({
    setGain() {},
    stop() {
      throw new Error("already stopped");
    },
  });
  await Promise.resolve();
  assert.equal(audio.activeCount(), 0);
});

test("routine session covers idle, no-op press, finish, restart, and hookless runs", () => {
  // With hooks: exercise idle guards, no-op press, mid-routine tick, finish, restart.
  const events: string[] = [];
  const session = createRoutineSession(ROUTINE, ROUTINE_SECONDS, "gymnastics", {
    onStart: (now) => events.push(`start:${now}`),
    onMark: (mark, i, source) => events.push(`mark:${i}:${mark}:${source}`),
    onOver: (judges, startAt) => events.push(`over:${judges}:${startAt}`),
    onLeave: () => events.push("leave"),
  });

  assert.equal(session.routineTime(1000), 0);
  session.press(1000);
  session.tick(1000);
  assert.deepEqual(events, []);

  session.start(1000);
  // Press well before the first element window: no mark change.
  session.press(1100);
  // Tick before the first element times out: no miss, not over.
  session.tick(1200);
  assert.equal(session.store.get().phase, "routine");

  // Tick past the end of the routine: awards prize, marks all remaining misses, fires onOver.
  const endNow = 1000 + ROUTINE_SECONDS * 1000;
  session.tick(endNow);
  assert.equal(session.store.get().phase, "over");
  assert.equal(prizeDesk.get().pending?.game, "gymnastics");
  clearPending();

  const last = events.at(-1) ?? "";
  assert.ok(last.startsWith("over:"), `expected over event, got ${last}`);
  assert.ok(last.endsWith(":1000"));
  assert.equal(
    events.filter((e: string) => e.endsWith(":miss:timeout")).length,
    ROUTINE.length,
  );

  // Pressing while over restarts the routine.
  session.press(endNow + 500);
  assert.equal(session.store.get().phase, "routine");
  assert.equal(events.at(-1), `start:${endNow + 500}`);

  session.leave();
  assert.equal(session.store.get().phase, "off");
  assert.equal(events.at(-1), "leave");

  // Without hooks: default empty hooks handle start, press, timeout, finish, and leave.
  const bare = createRoutineSession(ROUTINE, ROUTINE_SECONDS, "gymnastics");
  bare.start(0);
  bare.press(ROUTINE[0].at * 1000);
  bare.tick(ROUTINE_SECONDS * 1000);
  assert.equal(bare.store.get().phase, "over");
  clearPending();
  bare.leave();
  assert.equal(bare.store.get().phase, "off");
});
