// A fresh recorded cue for a meaningful vehicle impact. Contact energy picks
// the strength; distance attenuates ambient collisions and the city chase.
import { playCachedSound, playSoundFile } from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";

/** Picks the recording and gain for an impact, or null when inaudible.
 * `energy` is contact energy (joule-like units from the vehicle physics):
 * <= 500 is ignored (even a scrape), >= 4500 is a crash, else a bump; once
 * audible, `scrape` picks the scrape clip instead of crash or bump.
 * Strength is sqrt(energy / 45000) capped at 1, then squared-falloff over
 * `distance` out to `range` meters. `alternate` selects the "-alt" clip. */
export function vehicleImpactCue(
  energy: number,
  scrape: boolean,
  distance = 0,
  range = 45,
  alternate = false,
): { id: OneShotId; gain: number } | null {
  if (!Number.isFinite(energy) || energy <= 500 || distance >= range)
    return null;
  const strength = Math.min(1, Math.sqrt(energy / 45000));
  const gain = strength * (1 - Math.max(0, distance) / range) ** 2;
  const kind = scrape ? "scrape" : energy >= 4500 ? "crash" : "bump";
  return { id: `vehicle-${kind}${alternate ? "-alt" : ""}`, gain };
}

// Alternate the recordings and pitch for successive audible impacts.
let alternateImpact = false;

/** Plays the impact cue if audible: the cached decoded buffer when ready,
 * else the lazy file load. Alternating rate (0.95/1.05) varies the pitch. */
export function playVehicleImpact(
  energy: number,
  scrape: boolean,
  distance = 0,
  range = 45,
): void {
  const cue = vehicleImpactCue(
    energy,
    scrape,
    distance,
    range,
    alternateImpact,
  );
  if (!cue) return;
  const rate = alternateImpact ? 1.05 : 0.95;
  alternateImpact = !alternateImpact;
  if (!playCachedSound(cue.id, cue.gain, rate))
    void playSoundFile(cue.id, cue.gain);
}
