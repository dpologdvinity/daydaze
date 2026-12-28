// The boardwalk's Skee-Ball session: aim, power and roll phases over the pure
// rules in `game/minigames/skeeBall.ts`, paying tickets at the prize desk.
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

interface State {
  phase: Phase;
  game: Game;
  since: number;
  aim: number;
  power: number;
  last: Ring | null;
}

const OFF: State = {
  phase: "off",
  game: newGame(),
  /** performance.now() the phase began. */
  since: 0,
  aim: 0,
  power: 0,
  last: null,
};

export const skee = createStore(OFF);

export function start(now: number) {
  skee.set({ ...OFF, phase: "aim", since: now });
}

export function leave() {
  skee.set(OFF);
}

const secs = (now: number) => (now - skee.get().since) / 1000;
export const aimNow = (now: number) => aimAt(secs(now));
export const powerNow = (now: number) => powerAt(secs(now));

/** `seen` is the phase the button showed: a press on a stale label drops. */
export function press(now: number, seen?: Phase) {
  const s = skee.get();
  if (seen !== undefined && seen !== s.phase) return;
  if (s.phase === "aim")
    skee.set({ phase: "power", aim: aimNow(now), since: now });
  else if (s.phase === "power") {
    const power = powerNow(now);
    skee.set({
      phase: "rolling",
      power,
      last: landing(s.aim, power),
      game: roll(s.game, s.aim, power),
      since: now,
    });
  }
}

/** Ends a roll once the ball has had its time on the lane. */
export function tick(now: number) {
  const s = skee.get();
  if (s.phase !== "rolling" || secs(now) < ROLL_TIME) return;
  if (gameOver(s.game)) {
    skee.set({ phase: "over", since: now });
    award("skee-ball", total(s.game));
  } else skee.set({ phase: "aim", since: now });
}
