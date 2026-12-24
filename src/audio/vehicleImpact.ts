// A fresh recorded cue for a meaningful vehicle impact. Contact energy picks
// the strength; distance attenuates ambient collisions and the city chase.
import { playCachedSound, playSoundFile } from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";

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
