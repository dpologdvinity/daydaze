// Tests for the Runway Walk's fit check: the theme and outfit are fixed at the
// start, the verdict and fit score come when the music ends, and both prizes
// reach the prize desk.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PROGRAM_SECONDS } from "../../../../game/events/catwalk.ts";
import { fitScore, npcVerdict } from "../../../../game/events/fashionShow.ts";
import { DEFAULT_LOOK } from "../../../../game/avatar/look.ts";
import { prizeDesk } from "../../../ui/state/prizeDesk.ts";
import { ownLook } from "../../../ui/state/ownLook.ts";
import { runway, walk } from "./session.ts";

test("a finished walk records the verdict and queues both prizes", (t) => {
  const desk = prizeDesk.get();
  t.after(() => {
    prizeDesk.set(desk);
    runway.leave();
    ownLook.set({ look: null });
  });
  prizeDesk.set({ pending: null, shown: null, queue: [], later: [] });
  ownLook.set({ look: DEFAULT_LOOK });

  runway.start(1000);
  const { theme, match } = walk.get();
  assert.ok(theme);
  assert.ok(match >= 0 && match <= 1);
  assert.equal(walk.get().result, null);

  runway.tick(1000 + PROGRAM_SECONDS * 1000 + 1);
  const { result } = walk.get();
  assert.ok(result);
  // the same seed (the walk's start) gives the same crowd
  assert.deepEqual(result.verdict, npcVerdict(match, result.judges, 1000));
  assert.equal(result.fit, fitScore(result.verdict, match, result.judges));
  assert.equal(prizeDesk.get().pending?.game, "runway");
  assert.deepEqual(prizeDesk.get().queue, [
    { game: "fit-check", score: result.fit },
  ]);

  // "Go again" starts a fresh walk with the result cleared
  runway.press(5000);
  assert.equal(walk.get().result, null);
  runway.leave();
  assert.equal(walk.get().theme, null);
});

test("a walk with no look loaded reads as off theme", (t) => {
  t.after(() => runway.leave());
  ownLook.set({ look: null });
  runway.start(0);
  assert.equal(walk.get().match, 0);
});
