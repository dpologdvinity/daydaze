// The browser controller uses live event clocks, blocks stale capture callbacks
// and emits a single terminal receipt after real inputs.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  flashMobStart,
  flashMobSpot,
} from "../../../game/city/events/flashMob.ts";
import {
  celebrityStart,
  celebrityWhere,
} from "../../../game/city/events/celebrity.ts";
import type {
  ChallengeKind,
  CompletedChallenge,
} from "../../../game/city/events/challenges.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import {
  createCityChallengeSession,
  challengeMapTarget,
} from "./cityChallengeSession.ts";

function fixture(
  kind: ChallengeKind,
  start: number,
  position: Vec2,
  preview = false,
) {
  let time = start,
    mono = 0,
    at: Vec2 | null = position,
    pinned = preview;
  const released: number[] = [];
  const captures: (() => void)[] = [],
    completions: CompletedChallenge[] = [],
    sounds: string[] = [],
    dances: string[] = [];
  const session = createCityChallengeSession({
    clock: (candidate) => ({
      seconds: candidate === kind ? time : -1,
      preview: pinned,
    }),
    monotonic: () => mono,
    position: () => at,
    capture: (done) => {
      captures.push(done);
      const index = captures.length;
      return () => {
        released.push(index);
      };
    },
    complete: (run) => completions.push(run),
    sound: (cue) => sounds.push(cue),
    dance: (move) => dances.push(move),
  });
  return {
    session,
    captures,
    released,
    completions,
    sounds,
    dances,
    advance(s: number) {
      time += s;
      mono += s;
      session.tick();
    },
    setAt(value: Vec2 | null) {
      at = value;
    },
    setPreview(value: boolean) {
      pinned = value;
    },
    advanceMono(s: number) {
      mono += s;
      session.tick();
    },
  };
}

test("flash mob controller emits one completion with real dance choices", () => {
  const f = fixture("flashmob", flashMobStart(1000), flashMobSpot(1000));
  f.session.tick();
  assert.equal(f.session.store.get().offer?.kind, "flashmob");
  f.session.start();
  for (let i = 0; i < 4; i++) {
    const cue = f.session.store.get().prompt;
    assert.ok(cue);
    f.session.press(cue.action);
    if (i !== 3) f.advance(4);
  }
  assert.equal(f.session.store.get().run?.state, "completed");
  assert.equal(f.completions.length, 1);
  assert.equal(f.dances.length, 4);
  assert.equal(f.sounds.at(-1), "success");
  f.session.press("groove");
  f.advance(1);
  assert.equal(f.completions.length, 1);
  f.session.close();
  assert.equal(f.session.store.get().offer, null);
});

test("held preview progresses on elapsed time and changing clock or leaving aborts", () => {
  const f = fixture("flashmob", flashMobStart(1000), flashMobSpot(1000), true);
  f.session.tick();
  f.session.start();
  f.advanceMono(4);
  assert.equal(f.session.store.get().run?.step, 1);
  f.setPreview(false);
  f.session.tick();
  assert.equal(f.session.store.get().run?.state, "aborted");
  f.session.close();
  assert.equal(f.completions.length, 0);
  const g = fixture("flashmob", flashMobStart(1000), flashMobSpot(1000));
  g.session.tick();
  g.session.start();
  g.setAt(null);
  g.session.tick();
  assert.equal(g.session.store.get().run?.state, "aborted");
});

test("photo award waits for capture, rejects out-of-range or stale callbacks and can retry", () => {
  const star = celebrityStart(1000) + 60;
  const at = celebrityWhere(1000, 60);
  const f = fixture("celebrity", star, at);
  f.session.tick();
  f.session.start();
  f.session.press("discover");
  f.session.press("photo");
  f.session.press("photo");
  assert.equal(f.captures.length, 1);
  assert.equal(f.completions.length, 0);
  f.advance(13);
  assert.deepEqual(f.released, [1]);
  f.session.press("photo");
  assert.equal(f.captures.length, 2);
  f.captures[0]?.();
  assert.deepEqual(f.released, [1]);
  assert.equal(f.completions.length, 0);
  f.setAt([at[0] + 15, at[1]]);
  f.captures[1]?.();
  assert.deepEqual(f.released, [1, 2]);
  assert.equal(f.completions.length, 0);
  f.setAt(at);
  f.session.press("photo");
  f.captures[2]?.();
  assert.deepEqual(f.released, [1, 2, 3]);
  assert.equal(f.completions.length, 1);
  f.captures[2]?.();
  assert.equal(f.completions.length, 1);
  f.session.close();
  f.session.dispose();
});

test("cancel, replay, dismissal and preview completion remain local and restore the offer", () => {
  const f = fixture("flashmob", flashMobStart(1000), flashMobSpot(1000), true);
  f.session.start();
  f.session.cancel();
  assert.equal(f.session.store.get().run?.state, "aborted");
  f.session.replay();
  f.session.start();
  for (let i = 0; i < 4; i++) {
    const cue = f.session.store.get().prompt;
    assert.ok(cue);
    f.session.press(cue.action);
    if (i < 3) f.advanceMono(4);
  }
  assert.equal(f.session.store.get().run?.state, "completed");
  assert.equal(f.completions.length, 0);
  f.session.close();
  f.session.tick();
  assert.equal(f.session.store.get().offer, null);
  f.session.cancel();
  f.session.dispose();
});

test("a preview clock moving to a different occurrence aborts instead of carrying progress", () => {
  const f = fixture("flashmob", flashMobStart(1000), flashMobSpot(1000), true);
  f.session.start();
  f.advance(3000);
  assert.equal(f.session.store.get().run?.state, "aborted");
  assert.equal(f.completions.length, 0);
});

test("ineligible and failed rounds do not pay; a requested map marker expires with the event", () => {
  const start = flashMobStart(1000);
  const f = fixture("flashmob", start, [900, 900]);
  f.session.start();
  assert.equal(f.session.store.get().run, null);
  f.setAt(null);
  f.session.tick();
  assert.equal(f.session.store.get().offer, null);
  f.session.start();
  f.setAt(flashMobSpot(1000));
  f.session.tick();
  const offer = f.session.store.get().offer;
  assert.ok(offer);
  challengeMapTarget.set({ event: offer });
  f.session.start();
  f.session.start();
  f.session.press("photo");
  const cue = f.session.store.get().prompt;
  assert.ok(cue);
  f.session.press(cue.action === "groove" ? "shimmy" : "groove");
  assert.equal(f.sounds.at(-1), "miss");
  f.advance(15.1);
  assert.equal(f.session.store.get().run?.state, "completed");
  assert.equal(f.sounds.at(-1), "fail");
  assert.equal(f.completions.length, 0);
  f.advance(100);
  assert.equal(challengeMapTarget.get().event, null);
  f.session.dispose();
});

test("a capture arriving after leaving the eligible area cannot settle", () => {
  const at = celebrityWhere(1000, 60);
  const f = fixture("celebrity", celebrityStart(1000) + 60, at);
  f.session.start();
  f.session.press("discover");
  f.session.press("photo");
  assert.equal(f.captures.length, 1);
  f.setAt(null);
  f.captures[0]?.();
  assert.deepEqual(f.released, [1]);
  assert.equal(f.completions.length, 0);
  assert.equal(f.session.store.get().run?.state, "aborted");
});
