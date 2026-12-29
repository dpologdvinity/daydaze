// Courier contract recordings route through the shared SFX playback bus.
import { playSoundFile, type OneShotId } from "./soundFiles.ts";

/** Courier contract event to its recorded one-shot file id. */
const FILES = {
  accepted: "courier-phone",
  handoff: "courier-handoff",
  warning: "courier-warning",
  delivered: "courier-success",
  failed: "courier-failed",
  seized: "courier-seized",
} as const satisfies Record<string, OneShotId>;

/** Damage recordings, cycled round-robin so repeated bumps do not repeat. */
const DAMAGE = [
  "courier-damage-box",
  "courier-damage-jars",
  "courier-damage-rattle",
] as const;
/** Index into DAMAGE of the next clip (module state, per page load). */
let nextDamage = 0;

/** Plays a courier cue. `delivered` layers the success clip with a cash clip;
 * `damage` rotates through the damage clips. `play` is injectable for tests. */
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
