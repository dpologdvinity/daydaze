// Courier contract recordings route through the shared SFX playback bus.
import { playSoundFile, type OneShotId } from "./soundFiles.ts";

const FILES = {
  accepted: "courier-phone",
  handoff: "courier-handoff",
  warning: "courier-warning",
  delivered: "courier-success",
  failed: "courier-failed",
  seized: "courier-seized",
} as const satisfies Record<string, OneShotId>;

const DAMAGE = [
  "courier-damage-box",
  "courier-damage-jars",
  "courier-damage-rattle",
] as const;
let nextDamage = 0;

export async function playCourierCue(
  cue: keyof typeof FILES | "damage",
  play = playSoundFile,
): Promise<void> {
  if (cue === "damage") {
    const sound = DAMAGE[nextDamage];
    nextDamage = (nextDamage + 1) % DAMAGE.length;
    await play(sound, 0.8);
    return;
  }
  if (cue === "delivered") {
    await Promise.all([play(FILES.delivered, 0.7), play("courier-cash", 0.6)]);
    return;
  }
  await play(FILES[cue], 0.8);
}
