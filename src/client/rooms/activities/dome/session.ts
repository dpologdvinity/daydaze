// The dome's Hot Shots session: a timed basketball shootout with aim and power
// sweeps, scored by `game/minigames/hoops.ts`.
import {
  AIM_LIMIT,
  GAME_SECONDS,
  NEW_SHOOTOUT,
  type Shootout,
  scoreShot,
  shoot,
  spotFor,
  type ShotKind,
  type ShotResult,
} from "../../../../game/minigames/hoops.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";
import { crowd } from "../../shared/Stands.tsx";

/**
 * A Hot Shots game: sixty seconds to score from the spots round the hoop.
 * A shot: press to start the aim sweeping, press to lock it and start the
 * power, press to shoot.
 */
export type Phase = "off" | "aim" | "power" | "flying" | "over";

/** One Hot Shots game: the phase, the running score, and the shot in flight. */
interface State {
  phase: Phase;
  /** Shots, makes and points so far (the next spot follows from it). */
  game: Shootout;
  /** `performance.now()` ms when the 60 s clock runs out (0 while off). */
  endsAt: number;
  /** `performance.now()` ms when the current sweep, or the shot's flight, started. */
  since: number;
  /** The locked aim in radians, kept for the power phase. */
  aim: number;
  /** The shot in flight, or null outside the flying phase. */
  shot: ShotResult | null;
  /** How the previous shot went, for the call line. */
  last: ShotKind | null;
}

const OFF: State = {
  phase: "off",
  game: NEW_SHOOTOUT,
  endsAt: 0,
  since: 0,
  aim: 0,
  shot: null,
  last: null,
};

/** The session store the panel and the scene read. */
export const hoops = createStore(OFF);

/** The sweeping aim meter at `now` (ms): a 0.6 Hz sine over 90% of the aim limit, in radians, starting centered. */
export function aimAt(now: number, since: number): number {
  return Math.sin(((now - since) / 1000) * Math.PI * 1.2) * AIM_LIMIT * 0.9;
}

/** The power meter at `now` (ms): 0 to 1 and back, a 1.33 s cycle that starts at 0. */
export function powerAt(now: number, since: number): number {
  return 0.5 - Math.cos(((now - since) / 1000) * Math.PI * 1.5) * 0.5;
}

/** Seconds left on the clock at `now`. */
export function timeLeft(now: number): number {
  const s = hoops.get();
  return s.phase === "off"
    ? GAME_SECONDS
    : Math.max(0, (s.endsAt - now) / 1000);
}

/** Starts the clock and the first aim sweep (also "Play again"). */
export function start(now: number) {
  hoops.set({
    ...OFF,
    phase: "aim",
    endsAt: now + GAME_SECONDS * 1000,
    since: now,
  });
}

/** Leaves the court, dropping the game (no prize). */
export function leave() {
  hoops.set(OFF);
}

/** The one button: locks the aim, then shoots at the power on the meter; after the game it starts over. */
export function press(now: number) {
  const s = hoops.get();
  if (s.phase === "aim")
    hoops.set({ phase: "power", aim: aimAt(now, s.since), since: now });
  else if (s.phase === "power") {
    const shot = shoot(spotFor(s.game).at, {
      aim: s.aim,
      power: powerAt(now, s.since),
    });
    hoops.set({ phase: "flying", shot, since: now });
  } else if (s.phase === "over") start(now);
}

/**
 * The scene calls this each frame. A shot is scored once its flight (frames at
 * 30 per second) plus 0.4 s has played; a shot in the air when the clock ends
 * still counts, then the game is over. Awards the points to the prize desk
 * exactly once, on the way into "over".
 */
export function tick(now: number) {
  const s = hoops.get();
  if (s.phase === "flying" && s.shot) {
    const flight = s.shot.frames.length / 30;
    if ((now - s.since) / 1000 < flight + 0.4) return;
    const game = scoreShot(s.game, s.shot);
    if (s.shot.made) crowd.cheer = s.shot.kind === "swish" ? 1 : 0.7;
    const over = now >= s.endsAt;
    if (over) award("hoops", game.points);
    hoops.set({
      game,
      shot: null,
      last: s.shot.kind,
      phase: over ? "over" : "aim",
      since: now,
    });
  } else if ((s.phase === "aim" || s.phase === "power") && now >= s.endsAt) {
    award("hoops", s.game.points);
    hoops.set({ phase: "over" });
  }
}
