// The reaction the player's doll is playing (a flinch from a tag, a trip, a
// hard landing; game/social/reactions.ts decides which and when one may start).
// Games call `react`; PlayerController plays it on her doll and holds her in
// place while it runs; OnlinePeers sends it so everyone sees it.

import {
  isReactionId,
  reactionAt,
  startReaction,
  type Playing,
  type ReactionId,
} from "../../game/social/reactions.ts";

/**
 * The play under way, if any. A plain module value, read each frame. `fight`
 * marks a fight clip (these may replace each other; see reactForFight).
 */
export const reaction: { playing: Playing | null; fight: boolean } = {
  playing: null,
  fight: false,
};

/** The longest a single frame may advance the reaction clock, seconds: the
 * walker's catch-up cap, so a long frame (a cold shader compile on a slow
 * renderer) cannot end a reaction before any frame has drawn it. */
export const MAX_FRAME_SECONDS = 0.25;

let clock = 0;

/** Advances the reaction clock by one rendered frame: `dt` seconds, already
 * scaled like the dolls' (`?timescale`, so a fall's get-up follows the fall on
 * the doll's own clock in a slowed frame strip). PlayerController calls it
 * once a frame. */
export function tickReactionClock(dt: number): void {
  if (dt > 0) clock += Math.min(dt, MAX_FRAME_SECONDS);
}

/** The clock reactions run on: seconds of rendered frames. */
export const reactionClock = (): number => clock;

/** Starts a reaction unless a non-fight one is playing (it replaces a fight clip); says whether it began. */
export function react(id: ReactionId, now = reactionClock()): boolean {
  const next = startReaction(reaction.fight ? null : reaction.playing, id, now);
  if (!next) return false;
  reaction.playing = next;
  reaction.fight = false;
  return true;
}

/** The reaction on its clip now, or null when none is playing. */
export function reactingNow(now = reactionClock()): ReactionId | null {
  const p = reaction.playing;
  return p && now < p.until ? reactionAt(p, now) : null;
}

/** Fight clips may replace each other, while external reactions take priority. */
export function reactForFight(id: ReactionId, replace = false): boolean {
  if (outsideFightReaction()) return false;
  const next = startReaction(
    replace ? null : reaction.playing,
    id,
    reactionClock(),
  );
  if (!next) return false;
  reaction.playing = next;
  reaction.fight = true;
  return true;
}

/** Leaving a bout cancels its attack clips; a fall and get-up play through. */
export function endFightReaction(): void {
  if (reaction.fight && reaction.playing?.id !== "trip-fall") {
    reaction.playing = null;
    reaction.fight = false;
  }
}

/** True while a reaction from outside a fight (a tag, a trip) is playing. */
export function outsideFightReaction(): boolean {
  return !reaction.fight && reactingNow() !== null;
}

// ?debug=1 puts `daydazeReact("hit-left")` on the page, for screenshots and
// tests: it plays that reaction now, as a tag or a trip would
if (
  typeof window !== "undefined" &&
  new URLSearchParams(location.search).get("debug") === "1"
)
  Object.assign(window, {
    daydazeReact: (id: unknown) => isReactionId(id) && react(id),
  });
