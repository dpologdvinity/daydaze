// The stadium's client session, part of `activities/stadium`: the penalty
// shootout phases (aim, power, flight) over the pure rules in
// `src/game/minigames/penalty.ts`. One module-level store read by
// `PenaltyPanel.tsx` (the meters) and `../Stadium.tsx` (the keeper, ball and
// crowd). Timestamps are `performance.now()`-style milliseconds passed in by
// the caller.

import {
  goals,
  kick,
  NEW_SHOOTOUT,
  scoreKick,
  shootoutOver,
  type KickResult,
  type Shootout,
} from "../../../../game/minigames/penalty.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";
import { crowd } from "../../shared/Stands.tsx";

/**
 * The phase of the current kick in a shootout of five (`KICKS`). `off`: not
 * playing. `aim`: the direction sweeps across the goal; a press locks it and
 * starts `power`; a second press strikes. `flying`: the kick plays back until
 * `tick` scores it. `over`: all five taken; a press starts a new shootout.
 */
export type Phase = "off" | "aim" | "power" | "flying" | "over";

interface State {
  phase: Phase;
  /** Outcomes of the kicks taken so far. */
  game: Shootout;
  /** The keeper's seed for this shootout. */
  seed: number;
  /** When the current phase began (ms); the meters read from it. */
  since: number;
  /** The locked aim, -1.2..1.2 (+-1 is a post's outside edge); used from `power`. */
  direction: number;
  /** The kick in flight; non-null only in `flying`. */
  kick: KickResult | null;
}

/** The idle state, also the reset for `start` and `leave`. */
const OFF: State = {
  phase: "off",
  game: NEW_SHOOTOUT,
  seed: 1,
  since: 0,
  direction: 0,
  kick: null,
};

/** The session store. */
export const penalties = createStore(OFF);

/**
 * The direction sweep, -1.2..1.2, starting at 0 (center) and swinging out to
 * both sides: +-1 is a post's outside edge, so the extremes miss wide.
 * Period about 2.2 s.
 */
export function directionAt(now: number, since: number): number {
  return Math.sin(((now - since) / 1000) * Math.PI * 0.9) * 1.2;
}

/** The power meter, 0..1: 0 at `since`, full at about 0.71 s, then back (period ~1.43 s). */
export function powerAt(now: number, since: number): number {
  return 0.5 - Math.cos(((now - since) / 1000) * Math.PI * 1.4) * 0.5;
}

// a fresh keeper every shootout: the seed walks on from game to game (a
// Lehmer-style step plus the start time, so it also varies with when you start)
let keeperSeed = 12345;

/** Begin a new shootout at the aim sweep with a fresh keeper seed. */
export function start(now: number) {
  keeperSeed = (keeperSeed * 48271 + Math.floor(now)) % 2147483647;
  penalties.set({ ...OFF, phase: "aim", seed: keeperSeed, since: now });
}

/** Leave the penalty spot: drop the shootout and any kick in flight. */
export function leave() {
  penalties.set(OFF);
}

/** The one input: lock the aim, strike, or (when `over`) start again. Ignored otherwise. */
export function press(now: number) {
  const s = penalties.get();
  if (s.phase === "aim")
    penalties.set({
      phase: "power",
      direction: directionAt(now, s.since),
      since: now,
    });
  else if (s.phase === "power") {
    const result = kick(s.seed, s.game.results.length, {
      direction: s.direction,
      power: powerAt(now, s.since),
    });
    penalties.set({ phase: "flying", kick: result, since: now });
  } else if (s.phase === "over") start(now);
}

/**
 * The scene calls this each frame: once the kick has played out (its frames at
 * 30 per second plus 0.9 s), score it, cheer the crowd on a goal, and go on
 * to the next `aim`, or to `over` after the last kick with the goal count
 * handed to the prize desk (as "penalties").
 */
export function tick(now: number) {
  const s = penalties.get();
  if (s.phase !== "flying" || !s.kick) return;
  if ((now - s.since) / 1000 < s.kick.frames.length / 30 + 0.9) return;
  const game = scoreKick(s.game, s.kick);
  if (s.kick.outcome === "goal") crowd.cheer = 1;
  if (shootoutOver(game)) award("penalties", goals(game));
  penalties.set({
    game,
    kick: null,
    phase: shootoutOver(game) ? "over" : "aim",
    since: now,
  });
}
