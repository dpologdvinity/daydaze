// SPIKE (throwaway): speed along a track from its height, so a coaster crawls
// up the lift and screams down the drop. Maps ride progress (0..1, which the
// ride state machine runs at a constant rate) to distance along the track,
// keeping the ride's length in seconds the same. Not tested, not for merging.
import type { Track } from "./amusementPark.ts";

const G = 9.81;
const LIFT_SPEED = 7;
const MIN_SPEED = 3;
/** Energy lost to friction and air: the car never quite reaches the lift's height again. */
const KEEP = 0.82;
const STEP = 0.25;

export type Profile = {
  length: number;
  /** Distance and normalized time (0..1) at each step. */
  s: number[];
  t: number[];
  /** Simulated speed (m/s) at each step. */
  v: number[];
  /** Simulated seconds for a whole lap. */
  total: number;
};

/** Height of the track at distance d (linear between samples). */
function heightAt(track: Track, d: number): number {
  const { samples, distances, length } = track;
  const x = ((d % length) + length) % length;
  let i = 0;
  while (i + 1 < distances.length && distances[i + 1] <= x) i++;
  const j = (i + 1) % samples.length;
  const span = (distances[j] || length) - distances[i];
  const f = span > 0 ? (x - distances[i]) / span : 0;
  return samples[i][1] + (samples[j][1] - samples[i][1]) * f;
}

export function profileOf(track: Track): Profile {
  const n = Math.ceil(track.length / STEP);
  // the lift ends at the highest point of the track
  let top = 0;
  let topH = -Infinity;
  for (let i = 0; i < n; i++) {
    const h = heightAt(track, i * STEP);
    if (h > topH) {
      topH = h;
      top = i;
    }
  }
  const s: number[] = [];
  const v: number[] = [];
  const t: number[] = [0];
  const brakeFrom = n * 0.9;
  for (let i = 0; i <= n; i++) {
    s.push(i * STEP);
    let speed = LIFT_SPEED;
    if (i > top) {
      const drop = topH - heightAt(track, i * STEP);
      speed = Math.sqrt(LIFT_SPEED ** 2 + 2 * G * KEEP * Math.max(0, drop));
      if (i > brakeFrom) {
        const k = (i - brakeFrom) / (n - brakeFrom);
        speed = speed + (MIN_SPEED - speed) * k * k;
      }
    }
    v.push(Math.max(MIN_SPEED, speed));
    if (i > 0) t.push(t[i - 1] + STEP / ((v[i] + v[i - 1]) / 2));
  }
  const total = t[n];
  return { length: track.length, s, t: t.map((x) => x / total), v, total };
}

/** Index of the last step whose time is at or before `p`. */
function at(profile: Profile, p: number): number {
  let lo = 0;
  let hi = profile.t.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (profile.t[mid] <= p) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Distance along the track after `p` of the ride. */
export function distanceAt(profile: Profile, p: number): number {
  const k = Math.min(1, Math.max(0, p));
  const i = at(profile, k);
  if (i >= profile.t.length - 1) return profile.length;
  const f = (k - profile.t[i]) / (profile.t[i + 1] - profile.t[i]);
  return profile.s[i] + (profile.s[i + 1] - profile.s[i]) * f;
}

/** Real speed (m/s) at progress `p` of a ride that lasts `seconds`. */
export function speedAt(profile: Profile, p: number, seconds: number): number {
  return profile.v[at(profile, Math.min(1, Math.max(0, p)))] * (profile.total / seconds);
}
