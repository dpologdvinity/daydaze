// The boardwalk's Skee-Ball session: aim, power and roll phases over the pure
// rules in `game/minigames/skeeBall.ts`, paying tickets at the prize desk.
import {
  playArcadeSound,
  skeeEndSound,
  skeeScoreSound,
  type ArcadeSoundId,
} from "../../../../audio/arcadeSounds.ts";
import {
  aimAt,
  gameOver,
  landing,
  newGame,
  type Game,
  powerAt,
  roll,
  total,
  type Ring,
} from "../../../../game/minigames/skeeBall.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/** A Skee-Ball game: stop the aim, stop the power, watch it roll. */
export type Phase = "off" | "aim" | "power" | "rolling" | "over";
/** Seconds a ball takes up the lane. */
export const ROLL_TIME = 1.3;
/** Fraction of the roll where the ball reaches the ring board. */
export const SCORE_AT = 0.75;
/** Delay between a skipped final score cue and the end-of-game fanfare. */
export const END_CUE_DELAY_MS = (1 - SCORE_AT) * ROLL_TIME * 1000;

/** End-of-game fanfare waiting for a skipped final score cue to finish. */
let pendingEnd: { id: ArcadeSoundId; playAt: number } | null = null;

interface State {
  phase: Phase;
  game: Game;
  since: number;
  aim: number;
  power: number;
  last: Ring | null;
  /** True once the current roll's score cue has played. */
  scored: boolean;
}

const OFF: State = {
  phase: "off",
  game: newGame(),
  /** performance.now() the phase began. */
  since: 0,
  aim: 0,
  power: 0,
  last: null,
  scored: false,
};

export const skee = createStore(OFF);

export function start(now: number) {
  pendingEnd = null;
  skee.set({ ...OFF, phase: "aim", since: now });
  playArcadeSound("arcade-select", 0.5, now);
}

export function leave() {
  pendingEnd = null;
  skee.set(OFF);
}

const secs = (now: number) => (now - skee.get().since) / 1000;
export const aimNow = (now: number) => aimAt(secs(now));
export const powerNow = (now: number) => powerAt(secs(now));

/** `seen` is the phase the button showed: a press on a stale label drops. */
export function press(now: number, seen?: Phase) {
  const s = skee.get();
  if (seen !== undefined && seen !== s.phase) return;
  if (s.phase === "aim") {
    skee.set({ phase: "power", aim: aimNow(now), since: now });
    playArcadeSound("arcade-select", 0.55, now);
  } else if (s.phase === "power") {
    const power = powerNow(now);
    skee.set({
      phase: "rolling",
      power,
      last: landing(s.aim, power),
      game: roll(s.game, s.aim, power),
      since: now,
      scored: false,
    });
    playArcadeSound("arcade-hit", 0.6, now);
  }
}

function playScore(ring: Ring, now: number) {
  const id = skeeScoreSound(ring);
  playArcadeSound(id, ring >= 50 ? 0.65 : ring === 0 ? 0.5 : 0.55, now);
}

/** Ends a roll once the ball has had its time on the lane. */
export function tick(now: number) {
  if (pendingEnd && now >= pendingEnd.playAt) {
    const { id } = pendingEnd;
    pendingEnd = null;
    playArcadeSound(id, 0.65, now);
  }
  const s = skee.get();
  if (s.phase !== "rolling") return;
  const elapsed = secs(now);
  if (elapsed >= ROLL_TIME) {
    if (gameOver(s.game)) {
      const score = total(s.game);
      const endId = skeeEndSound(score);
      if (!s.scored) {
        playScore(s.last ?? 0, now);
        pendingEnd = { id: endId, playAt: now + END_CUE_DELAY_MS };
      } else {
        playArcadeSound(endId, 0.65, now);
      }
      skee.set({ phase: "over", scored: true, since: now });
      award("skee-ball", score);
    } else {
      if (!s.scored) playScore(s.last ?? 0, now);
      skee.set({ phase: "aim", scored: true, since: now });
    }
  } else if (!s.scored && elapsed >= ROLL_TIME * SCORE_AT) {
    skee.set({ scored: true });
    playScore(s.last ?? 0, now);
  }
}
