// Procedural Web Audio cues for the metal detector: proximity pings routed
// through the shared SFX bus, earthy probe feedback, and discovery chimes.
// Silent and safe when Web Audio is unavailable or muted; the UI stays fully
// usable via visual signal bands and compass bearings without audio.
import { getSharedAudioBus } from "./audioBus.ts";
import type { SignalBand } from "../game/hobbies/metalDetecting.ts";

/** Maps a proximity band to its beep pitch (Hz), or null when silent. */
export function pingFrequencyForBand(band: SignalBand): number | null {
  switch (band) {
    case "faint":
      return 520;
    case "warm":
      return 680;
    case "strong":
      return 860;
    case "target":
      return 1120;
    case "none":
      return null;
  }
}

/** Plays one short metallic tone on the shared SFX bus if available. */
function playTone(
  frequency: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType,
  startOffsetSec = 0,
): void {
  const bus = getSharedAudioBus();
  const ctx = bus.getContext();
  const dest = bus.getSfxDestination();
  if (!ctx || !dest) return;
  const start = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

/** Plays a proximity ping scaled to `band`. No-op for `"none"`. */
export function playDetectorPing(band: SignalBand): void {
  const freq = pingFrequencyForBand(band);
  if (freq === null) return;
  playTone(freq, band === "target" ? 0.07 : 0.09, 0.08, "sine");
}

/** Plays feedback for one dig probe attempt (`hit` = crisp chime, else dull thud). */
export function playDigProbe(hit: boolean): void {
  if (hit) {
    playTone(740, 0.12, 0.09, "triangle");
    playTone(988, 0.14, 0.07, "sine", 0.06);
  } else {
    playTone(170, 0.14, 0.09, "sawtooth");
  }
}

/** Plays the discovery chime when a treasure is recovered. */
export function playTreasureFound(isNew: boolean): void {
  if (isNew) {
    playTone(523.25, 0.18, 0.09, "triangle", 0);
    playTone(659.25, 0.18, 0.09, "triangle", 0.08);
    playTone(783.99, 0.28, 0.1, "sine", 0.16);
  } else {
    playTone(587.33, 0.14, 0.07, "sine", 0);
    playTone(783.99, 0.18, 0.07, "sine", 0.07);
  }
}
