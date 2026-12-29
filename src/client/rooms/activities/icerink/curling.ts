// The ice rink's curling session, part of `activities/icerink`: aim, weight
// and sweep phases over the pure rules in `src/game/minigames/curling.ts`, six
// stones to an end. One module-level store read by `CurlingPanel.tsx` (the
// meters and buttons) and `CurlingSheet.tsx` (the stones, player and camera,
// which also calls `tick` every frame). Timestamps are `performance.now()`
// milliseconds passed in by the caller. Sheet space: the stone slides along
// +x from the hack to the house; z is across the sheet (+z is the thrower's
// right).
import {
  aimAt,
  endOver,
  endScore,
  type End,
  newEnd,
  rest,
  slide,
  weightAt,
} from "../../../../game/minigames/curling.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/**
 * One stone's phases in a curling end of six. `off`: not playing. `aim`: the
 * aim meter sweeps; a press locks it. `weight`: the weight meter sweeps; a
 * press throws. `sliding`: the stone runs and each press is a sweep. `over`:
 * all six are down and the end is scored.
 */
export type Phase = "off" | "aim" | "weight" | "sliding" | "over";

interface State {
  phase: Phase;
  /** The stones at rest so far this end. */
  end: End;
  /** `performance.now()` when the current phase began. */
  since: number;
  /** The locked aim, -1 (left) .. 1 (right). */
  aim: number;
  /** The locked weight, 0..1. */
  weight: number;
  /** Seconds into the slide at each press of Sweep. */
  sweeps: number[];
}

/** The idle state, also the reset value for `start` and `leave`. */
const OFF: State = {
  phase: "off",
  end: newEnd(),
  since: 0,
  aim: 0,
  weight: 0,
  sweeps: [],
};

/** The session store. */
export const curling = createStore(OFF);

/** Seconds since the current phase began, at `now` (ms). */
const secs = (now: number) => (now - curling.get().since) / 1000;
/** The aim meter now, -1..1 (it starts at 0 and swings from the phase start). */
export const aimNow = (now: number) => aimAt(secs(now));
/** The weight meter now, 0..1 (a triangle wave from 0 at the phase start). */
export const weightNow = (now: number) => weightAt(secs(now));

/** Begin a new end at the aim phase. */
export function start(now: number) {
  curling.set({ ...OFF, phase: "aim", since: now });
}

/** Walk away: drop the end (no score is paid). */
export function leave() {
  curling.set(OFF);
}

/** Where the stone in play is now, or null between throws. */
export function stoneNow(now: number) {
  const s = curling.get();
  if (s.phase !== "sliding") return null;
  return slide({ aim: s.aim, weight: s.weight }, s.sweeps, secs(now));
}

/**
 * The one input: lock the aim, throw at the weight shown, or (while sliding)
 * record a sweep. `seen` is the phase the button showed; a press whose label
 * is stale (the phase moved on) is dropped, so a late click cannot throw a
 * stone the player did not mean to. Keyboard presses omit it.
 */
export function press(now: number, seen?: Phase) {
  const s = curling.get();
  if (seen !== undefined && seen !== s.phase) return;
  if (s.phase === "aim")
    curling.set({ phase: "weight", aim: aimNow(now), since: now });
  else if (s.phase === "weight")
    curling.set({
      phase: "sliding",
      weight: weightNow(now),
      sweeps: [],
      since: now,
    });
  else if (s.phase === "sliding")
    curling.set({ sweeps: [...s.sweeps, secs(now)] });
}

/**
 * Rests the stone once it stops and returns to the aim phase, or ends the end
 * after the sixth with its score handed to the prize desk ("curling"). Called
 * every frame by the sheet; does nothing while no stone is sliding.
 */
export function tick(now: number) {
  const s = curling.get();
  const at = stoneNow(now);
  if (!at?.stopped) return;
  const end = rest(s.end, at);
  if (endOver(end)) {
    curling.set({ phase: "over", end, since: now });
    award("curling", endScore(end));
  } else curling.set({ phase: "aim", end, since: now });
}
