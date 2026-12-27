// The reaction clock: it runs on rendered frames, so one long frame (a cold
// shader compile on a slow renderer) cannot swallow a reaction before a frame
// has drawn it (issue #81, the sidewalk-trip browser test).
import assert from "node:assert/strict";
import { test } from "node:test";
import { reactionSeconds } from "../../game/social/reactions.ts";
import {
  MAX_FRAME_SECONDS,
  react,
  reactForFight,
  endFightReaction,
  outsideFightReaction,
  reaction,
  reactingNow,
  tickReactionClock,
} from "./reaction.ts";

test("a reaction outlasts a frame far longer than the reaction itself", () => {
  reaction.playing = null;
  assert.ok(react("trip"));
  // the frame after the trip starts takes 10 s: longer than the 2.8 s clip
  tickReactionClock(10);
  assert.equal(reactingNow(), "trip", "a frame must still draw it");
  // later frames play it out
  const frames = Math.ceil(reactionSeconds("trip") / MAX_FRAME_SECONDS) + 1;
  for (let i = 0; i < frames; i++) tickReactionClock(10);
  assert.equal(reactingNow(), null);
  reaction.playing = null;
});

test("external falls interrupt fight clips, and fight clips cannot replace external falls", () => {
  reaction.playing = null;
  assert.ok(reactForFight("fight-jab"));
  assert.equal(outsideFightReaction(), false);
  assert.ok(reactForFight("trip-fall", true));
  assert.ok(react("pass-out"));
  assert.equal(outsideFightReaction(), true);
  assert.equal(reactForFight("fight-hit", true), false);
  assert.equal(reactingNow(), "pass-out");
  reaction.playing = null;
});

test("ending a bout clears attacks but preserves falls and unrelated reactions", () => {
  reaction.playing = null;
  assert.ok(reactForFight("fight-jab"));
  endFightReaction();
  assert.equal(reactingNow(), null);
  assert.ok(reactForFight("trip-fall"));
  endFightReaction();
  assert.equal(reactingNow(), "trip-fall");
  assert.ok(react("pass-out"));
  endFightReaction();
  assert.equal(reactingNow(), "pass-out");
  reaction.playing = null;
});
