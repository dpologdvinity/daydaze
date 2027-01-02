// Short procedural calls for the field journal's eight birds. Original sound
// cues use the shared SFX bus and never play continuously or override mute.
import { sfx } from "./worldSounds.ts";
import type { BirdId } from "../game/hobbies/birdwatching.ts";

const CALLS: Record<BirdId, readonly [number, number, number][]> = {
  robin: [
    [1800, 2400, 0.12],
    [2400, 1900, 0.12],
    [2100, 2800, 0.15],
  ],
  mallard: [
    [360, 220, 0.15],
    [340, 190, 0.14],
  ],
  heron: [[170, 110, 0.24]],
  jay: [
    [1100, 650, 0.15],
    [1150, 700, 0.15],
  ],
  woodpecker: [
    [185, 110, 0.035],
    [185, 110, 0.035],
    [185, 110, 0.035],
    [185, 110, 0.035],
  ],
  owl: [[1050, 550, 0.4]],
  peafowl: [
    [650, 980, 0.25],
    [980, 610, 0.28],
  ],
  crane: [
    [520, 820, 0.15],
    [820, 520, 0.19],
  ],
};

/** A compact distinct pitch contour for each species; no sound if audio is off. */
export function playBirdCall(id: BirdId): boolean {
  const audio = sfx();
  if (!audio) return false;
  const { ctx, dest } = audio;
  let at = ctx.currentTime;
  for (const [start, end, duration] of CALLS[id]) {
    const voice = ctx.createOscillator();
    const envelope = ctx.createGain();
    voice.type = start < 700 ? "triangle" : "sine";
    voice.frequency.setValueAtTime(start, at);
    voice.frequency.exponentialRampToValueAtTime(end, at + duration);
    envelope.gain.setValueAtTime(0.001, at);
    envelope.gain.linearRampToValueAtTime(0.075, at + 0.01);
    envelope.gain.exponentialRampToValueAtTime(0.001, at + duration);
    voice.connect(envelope).connect(dest);
    voice.start(at);
    voice.stop(at + duration);
    at += duration + 0.045;
  }
  return true;
}
