// The driving range's client session: the swing phases (power, strike, ball
// flight) over the pure bucket rules in `src/game/`, read by the panel and scene.
import {
  addShot,
  bucketEmpty,
  hit,
  NEW_BUCKET,
  type Bucket,
  type Shot,
} from "../../../../game/venues/outdoors/golfRange.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/** A bucket of balls: press to start the backswing, press at the top for
 * the power, then press as the strike meter crosses the middle. */
export type Phase = "off" | "power" | "strike" | "flying" | "over";

interface State {
  phase: Phase;
  bucket: Bucket;
  since: number;
  power: number;
  shot: Shot | null;
}

const OFF: State = {
  phase: "off",
  bucket: NEW_BUCKET,
  since: 0,
  power: 0,
  shot: null,
};

export const range = createStore(OFF);

export function powerAt(now: number, since: number): number {
  return 0.5 - Math.cos(((now - since) / 1000) * Math.PI * 1.1) * 0.5;
}
/** The strike meter, -1..1 sweeping: 0 is a pure strike. */
export function strikeAt(now: number, since: number): number {
  return Math.sin(((now - since) / 1000) * Math.PI * 1.6 - Math.PI / 2);
}

export function start(now: number) {
  range.set({ ...OFF, phase: "power", since: now });
}
export function leave() {
  range.set(OFF);
}
export function press(now: number) {
  const s = range.get();
  if (s.phase === "power")
    range.set({ phase: "strike", power: powerAt(now, s.since), since: now });
  else if (s.phase === "strike") {
    const shot = hit({ power: s.power, strike: strikeAt(now, s.since) });
    range.set({ phase: "flying", shot, since: now });
  } else if (s.phase === "over") start(now);
}
export function tick(now: number) {
  const s = range.get();
  if (s.phase !== "flying" || !s.shot) return;
  if ((now - s.since) / 1000 < s.shot.frames.length / 30 + 0.8) return;
  const bucket = addShot(s.bucket, s.shot);
  const over = bucketEmpty(bucket);
  const score = bucket.shots.reduce((t, x) => t + x.points, 0);
  if (over) award("driving-range", score);
  range.set({
    bucket,
    shot: null,
    phase: over ? "over" : "power",
    since: now,
  });
}
