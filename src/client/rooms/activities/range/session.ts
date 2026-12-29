// The driving range's client session, part of `activities/range`: the swing
// phases (power, strike, ball flight) over the pure bucket rules in
// `src/game/venues/outdoors/golfRange.ts`. It is one module-level store read
// by `RangePanel.tsx` (the swing meters) and `../DrivingRange.tsx` (ball
// flight and the camera hold). All timestamps are `performance.now()`-style
// milliseconds supplied by the caller, so the logic stays clock-free.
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

/**
 * The swing's state machine for one ball. `off`: not at the range. `power`:
 * the power meter sweeps; one press locks it. `strike`: the strike meter
 * sweeps; a press as it crosses the middle (0) is a pure strike. `flying`:
 * the shot plays back until `tick` banks it. `over`: the bucket is empty and
 * a press starts a fresh one.
 */
export type Phase = "off" | "power" | "strike" | "flying" | "over";

interface State {
  phase: Phase;
  /** Shots banked so far; the bucket is empty at `BALLS` (10) of them. */
  bucket: Bucket;
  /** When the current phase began (ms); the meters read from it. */
  since: number;
  /** The locked power, 0..1; meaningful from `strike` through `flying`. */
  power: number;
  /** The shot in flight; non-null only in `flying`. */
  shot: Shot | null;
}

/** The idle state, also the reset value for `start` and `leave`. */
const OFF: State = {
  phase: "off",
  bucket: NEW_BUCKET,
  since: 0,
  power: 0,
  shot: null,
};

/** The session store. */
export const range = createStore(OFF);

/**
 * The power meter, 0..1: a cosine sweep from 0 at `since` to 1 after about
 * 0.91 s and back, repeating every ~1.82 s (1.1 half-turns per second).
 */
export function powerAt(now: number, since: number): number {
  return 0.5 - Math.cos(((now - since) / 1000) * Math.PI * 1.1) * 0.5;
}
/**
 * The strike meter, -1 (early) .. 1 (late), sweeping from -1 at `since`:
 * 0 (a pure strike) at about 0.31 s, the peak at 0.63 s, repeating every
 * 1.25 s.
 */
export function strikeAt(now: number, since: number): number {
  return Math.sin(((now - since) / 1000) * Math.PI * 1.6 - Math.PI / 2);
}

/** Begin a fresh bucket at the power meter. */
export function start(now: number) {
  range.set({ ...OFF, phase: "power", since: now });
}
/** Walk away from the tee: drop the bucket and any shot in flight. */
export function leave() {
  range.set(OFF);
}
/**
 * The one input: lock the power, then strike (the swing is scored through
 * `hit`), or start a new bucket after `over`. Ignored while `off` or `flying`.
 */
export function press(now: number) {
  const s = range.get();
  if (s.phase === "power")
    range.set({ phase: "strike", power: powerAt(now, s.since), since: now });
  else if (s.phase === "strike") {
    const shot = hit({ power: s.power, strike: strikeAt(now, s.since) });
    range.set({ phase: "flying", shot, since: now });
  } else if (s.phase === "over") start(now);
}
/**
 * Per-frame step. Once a shot has played its frames (30 per second) plus a
 * 0.8 s pause, bank it and return to `power`, or to `over` with the bucket
 * score handed to the prize desk (as "driving-range") when it was the last.
 */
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
