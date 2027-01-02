// The local player's doses (a joint, a vape, an edible, mushroom tea, an LSD tab, a
// molly pill, a line of cocaine) and the meters they make, in memory like the
// buzz: a reload sobers the doll up. Drugs exist only on 18+ servers, so at 13+ a dose does
// nothing. The curves and the body language are in
// game/effects/substances.ts.

import { playSoundFile } from "../../audio/soundFiles.ts";
import { activeTier, allows } from "../../game/core/age.ts";
import {
  readMeters,
  soberMeters,
  spent,
  takeMollyHint,
  takeWeedHint,
  type Dose,
  type HighLook,
  type Meters,
  type SoftParanoia,
  type Strain,
  type Taken,
} from "../../game/effects/substances.ts";
import { hasAlcohol } from "./drunk.ts";

// Doses still working, oldest first; `ageHigh` drops each one once it is spent.
const taken: Taken[] = [];
/** Seconds of play: doses are timed on it, so a hidden tab doesn't age them. */
let clock = 0;
/** Per-substance meters, refilled in place by `readMeters` each frame. */
const meters: Meters = soberMeters();
// Redraw listeners from `onHighChange`.
const listeners = new Set<() => void>();
// Shows a harm-reduction hint; the food store registers it.
let doseToastListener: ((text: string) => void) | null = null;
const changed = () => {
  for (const listen of listeners) listen();
};

/** This frame's screen look, rewritten by DrunkState. */
export const liveHigh: HighLook = {
  glow: 0,
  hue: 0,
  breathe: 0,
  drift: 1,
  radiance: 0,
  geometry: 0,
  tracer: 0,
  wiggle: 0,
};

/** This frame's opt-in soft paranoia state, rewritten by DrunkState and read by useWander. */
export const liveParanoia: SoftParanoia = {
  intensity: 0,
  ambientGain: 1,
  glanceChance: 0,
};

/** The live meters, refreshed once a frame by `ageHigh`. Read only: the doll
 * reads them every frame, so this is the object itself, not a copy. */
export const getMeters = (): Readonly<Meters> => meters;

/** Takes one dose (a weed dose may name its strain; none is hybrid). Returns
 * false at 13+, where nothing happens; true once it is queued and its onset
 * timer starts. May toast a hint and play a sound for a joint, vape or edible. */
export function take(dose: Dose, strain?: Strain): boolean {
  if (!allows(activeTier(), "drugs")) return false;
  const hint =
    takeWeedHint(dose, taken, clock, hasAlcohol()) ??
    takeMollyHint(dose, taken, clock, hasAlcohol());
  taken.push(strain ? { dose, at: clock, strain } : { dose, at: clock });
  changed();
  if (hint) doseToastListener?.(hint);
  if (dose === "joint") void playSoundFile("strain-light", 0.45);
  else if (dose === "vape") void playSoundFile("strain-puff", 0.35);
  else if (dose === "edible") void playSoundFile("strain-wrapper", 0.9);
  return true;
}

/** Registers (replaces) the single listener that shows harm-reduction hints when doses are taken. */
export function setDoseToastListener(
  listener: ((text: string) => void) | null,
): void {
  doseToastListener = listener;
}

/** How many doses are still working (read by tests). */
export const dosesOnboard = (): number => taken.length;

/** Whether any molly dose is onboard or active in meters. */
export function hasMolly(): boolean {
  return (
    meters.molly.level > 0 ||
    taken.some((t) => t.dose === "pill" && !spent(t, clock))
  );
}

/** Moves the play clock on by `seconds`, drops spent doses and refreshes
 * the meters. Called once a frame. */
export function ageHigh(seconds: number): void {
  if (Number.isFinite(seconds) && seconds > 0) clock += seconds;
  for (let i = taken.length - 1; i >= 0; i--) {
    const t = taken[i];
    if (t && spent(t, clock)) taken.splice(i, 1);
  }
  readMeters(taken, clock, meters);
}

/** Dev only: jumps every dose `seconds` further along its curve. */
export function skipAhead(seconds: number): void {
  for (const t of taken) t.at -= seconds;
  changed();
}

/** Dev only: drops every dose at once, so the next frame is sober. */
export function clearDoses(): void {
  taken.length = 0;
  changed();
}

/** Lets the canvas redraw when a dose is taken, skipped or cleared; returns the unsubscribe. */
export function onHighChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
