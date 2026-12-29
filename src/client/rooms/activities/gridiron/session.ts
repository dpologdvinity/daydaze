// The gridiron's field-goal session: a series of kicks with aim and power,
// scored by `game/minigames/fieldGoal.ts`, with the crowd reacting.
import {
  AIM_LIMIT,
  kick,
  KICKS,
  made,
  NEW_SERIES,
  scoreKick,
  seriesOver,
  type Series,
  type KickResult,
} from "../../../../game/minigames/fieldGoal.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";
import { crowd } from "../../shared/Stands.tsx";

/** Five field goals: press to sweep the aim, lock it, then the power. */
export type Phase = "off" | "aim" | "power" | "flying" | "over";

/** One field-goal session: the phase, the kicks so far, and the kick in flight. */
interface State {
  phase: Phase;
  series: Series;
  /** `performance.now()` ms when the current phase began (drives the meters and the flight clock). */
  since: number;
  /** The locked aim in radians (0 is straight; limited to +/-AIM_LIMIT), kept for the power phase. */
  aim: number;
  /** The kick in flight, or null outside the flying phase. */
  kick: KickResult | null;
}

/** The idle state: also what a leave resets to. */
const OFF: State = {
  phase: "off",
  series: NEW_SERIES,
  since: 0,
  aim: 0,
  kick: null,
};

/** The session store the panel reads (and the scene, for the ball). */
export const fieldGoals = createStore(OFF);

/** The sweeping aim meter at `now` (ms): a sine, 0.4 Hz, so it starts centered; radians in +/-AIM_LIMIT. */
export function aimAt(now: number, since: number): number {
  return Math.sin(((now - since) / 1000) * Math.PI * 0.8) * AIM_LIMIT;
}
/** The power meter at `now` (ms): 0 to 1 and back, a 1.54 s cycle that starts at 0. */
export function powerAt(now: number, since: number): number {
  return 0.5 - Math.cos(((now - since) / 1000) * Math.PI * 1.3) * 0.5;
}
/** The kick up next: its distance and wind. */
export function current() {
  const s = fieldGoals.get();
  return KICKS[Math.min(s.series.results.length, KICKS.length - 1)];
}

/** Begins a series (also "Kick again"). */
export function start(now: number) {
  fieldGoals.set({ ...OFF, phase: "aim", since: now });
}
/** Steps off the field and drops the series. */
export function leave() {
  fieldGoals.set(OFF);
}
/** The one button: locks the aim, then kicks at the power on the meter; after the series it starts over. */
export function press(now: number) {
  const s = fieldGoals.get();
  if (s.phase === "aim")
    fieldGoals.set({ phase: "power", aim: aimAt(now, s.since), since: now });
  else if (s.phase === "power") {
    const { distance, wind } = current();
    const k = kick(distance, wind, {
      aim: s.aim,
      power: powerAt(now, s.since),
    });
    fieldGoals.set({ phase: "flying", kick: k, since: now });
  } else if (s.phase === "over") start(now);
}
/**
 * Called every frame: once a kick's flight has played out (its frames at 30 per
 * second, plus 0.8 s of reaction) scores it, cheers for a good one and moves on
 * to the next aim, or to "over" after the last kick (which awards the prize).
 */
export function tick(now: number) {
  const s = fieldGoals.get();
  if (s.phase !== "flying" || !s.kick) return;
  if ((now - s.since) / 1000 < s.kick.frames.length / 30 + 0.8) return;
  const series = scoreKick(s.series, s.kick);
  if (s.kick.result === "good") crowd.cheer = 1;
  if (seriesOver(series)) award("field-goals", made(series));
  fieldGoals.set({
    series,
    kick: null,
    phase: seriesOver(series) ? "over" : "aim",
    since: now,
  });
}
