// Short original courier cues. Generated through the shared SFX bus, so they
// respect the game's audio unlock and mute controls.
import { burst, sfx } from "./worldSounds.ts";

type Cue = "accepted" | "damage" | "warning" | "delivered" | "failed";
type Note = readonly [frequency: number, offset: number, duration: number];

const NOTES: Record<Cue, readonly Note[]> = {
  // Two pairs of telephone keypad tones.
  accepted: [
    [697, 0, 0.1],
    [1209, 0, 0.1],
    [770, 0.12, 0.14],
    [1336, 0.12, 0.14],
  ],
  damage: [
    [150, 0, 0.14],
    [100, 0.12, 0.12],
  ],
  warning: [
    [880, 0, 0.13],
    [880, 0.2, 0.13],
  ],
  delivered: [
    [523.25, 0, 0.16],
    [659.25, 0.09, 0.16],
    [783.99, 0.18, 0.3],
  ],
  failed: [
    [440, 0, 0.18],
    [293.66, 0.17, 0.3],
  ],
};

export function playCourierCue(cue: Cue): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  for (const [frequency, offset, duration] of NOTES[cue]) {
    const at = ctx.currentTime + offset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.055, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }
  // A scuffed package has a short rustle and rattle over the vehicle impact.
  if (cue === "damage") {
    burst(ctx, dest, "bandpass", 950, 0.06, 0.1);
    burst(ctx, dest, "bandpass", 1700, 0.04, 0.07, 0.1);
  }
  return true;
}
