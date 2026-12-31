// What cars have done on the city's street this visit, shared by the frame
// loops: Traffic.tsx posts a car hitting the player on foot and counts the
// hard stops, CarHits.tsx plays them and runs the player's own car into
// walkers, and Pedestrians.tsx draws each walker where her street state
// (game/city/traffic/streetKnocks.ts) puts her. Plain module values, read each frame.

import {
  newStreet,
  streetPose,
  type StreetPose,
  type StreetState,
} from "../../../game/city/traffic/streetKnocks.ts";
import { PEDESTRIANS } from "../../../game/city/crowd/pedestrians.ts";
import type { TrafficHit } from "../../../game/city/traffic/traffic.ts";
import type { HeistFrame } from "../../../game/city/events/heist.ts";
import type { ChaseFrame } from "../../../game/city/traffic/chase.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import { mountedWalkers } from "../../world/cold.ts";
import { getTimeScale } from "../../timeScale.ts";

/** The shared street state (see the header); reset between rooms by its owners. */
export const streetHits: {
  /** Walkers a car has come near, by their PEDESTRIANS index. */
  walkers: Map<number, StreetState>;
  /** A traffic car that just hit the player on foot, until CarHits plays it. */
  hit: TrafficHit | null;
  /** The hard stops traffic has made for the player in the road. */
  alarms: number;
  heist: HeistFrame | null;
  chase: ChaseFrame | null;
} = { walkers: new Map(), hit: null, alarms: 0, heist: null, chase: null };

/** Reused scratch pose so the per-frame scan allocates nothing. */
const livePose: StreetPose = {
  x: 0,
  z: 0,
  yaw: 0,
  held: false,
  reaction: null,
};

/**
 * A changed walker's pose, or undefined if no car has come near her. The
 * returned object is one shared scratch pose, overwritten by the next call, so
 * read it at once and never keep it.
 */
export function liveStreetPose(
  index: number,
  time: number,
): StreetPose | undefined {
  const state = streetHits.walkers.get(index);
  return state && streetPose(PEDESTRIANS[index], state, time, livePose);
}

/** Allocates a small object. Use the displayed position, including cold-related avoidance and pauses. */
export function encounterPose(index: number, time: number) {
  const live = liveStreetPose(index, time);
  const displayed = mountedWalkers.get(index);
  return displayed ? { ...displayed, held: live?.held ?? false } : live;
}

/** Walker `i`'s street state, made the first time a car comes near her. */
export function walkerState(i: number): StreetState {
  let s = streetHits.walkers.get(i);
  if (!s) {
    s = newStreet();
    streetHits.walkers.set(i, s);
  }
  return s;
}

/** Scaled street clock in seconds; 0 means not started yet. */
let streetClock = 0;

/**
 * Advances the street events clock by one rendered frame: `dt` seconds, scaled
 * by `TIME_SCALE` (?timescale, so walker reactions and get-ups slow down with the
 * dolls on a slow renderer). Unscaled wall clock time is used when TIME_SCALE is 1.
 */
export function tickStreetClock(dt: number, scale = getTimeScale()): void {
  if (scale === 1) return;
  if (streetClock === 0) streetClock = wallSeconds();
  if (dt > 0) streetClock += Math.min(dt, 0.25) * scale;
}

/** The clock street events run on (wall seconds, scaled when ?timescale is on). */
export function streetSeconds(scale = getTimeScale()): number {
  if (scale === 1) return wallSeconds();
  if (streetClock === 0) streetClock = wallSeconds();
  return streetClock;
}

/** Resets the scaled street clock (on room unload or between tests). */
export function resetStreetClock(): void {
  streetClock = 0;
}
