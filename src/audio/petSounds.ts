// Animal-specific pet interaction sounds routed through the shared SFX bus,
// with cooldowns, pet-change resets, and cancellation on venue exit.
import type { PetKind } from "../game/venues/outdoors/pet.ts";
import { playControlledSoundFile, type SoundPlayback } from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";

export type PetInteraction = "adopt" | "treat" | "leash" | "wake" | "cue";

/** Minimum gap (ms) between consecutive pet vocalizations to avoid overlap. */
export const PET_SOUND_COOLDOWN_MS = 1200;

/** Default gain per interaction type so purrs sit gently and cues stay clear. */
export const PET_INTERACTION_GAIN: Record<PetInteraction, number> = {
  adopt: 0.65,
  treat: 0.6,
  leash: 0.55,
  wake: 0.5,
  cue: 0.55,
};

/** Picks the verified recording for a pet species and interaction, or null
 * when no species-appropriate recording ships (e.g. rabbits). */
export function petSoundFor(
  kind: PetKind,
  interaction: PetInteraction,
): OneShotId | null {
  if (kind === "cat")
    return interaction === "treat" ? "pet-cat-purr" : "pet-cat-meow";
  if (kind === "husky" || kind === "shibainu" || kind === "labrador")
    return "pet-dog";
  return null;
}

type ControlledPlay = (
  id: OneShotId,
  gain: number,
) => Promise<SoundPlayback | undefined>;

export type PetSoundController = {
  play: (
    kind: PetKind,
    interaction: PetInteraction,
    gain?: number,
  ) => OneShotId | null;
  stop: () => void;
  reset: () => void;
};

/** Stateful controller for pet voices: enforces cooldowns, cancels previous
 * playback when the pet species changes, and stops active clips on exit. */
export function createPetSoundController(
  playFile: ControlledPlay = playControlledSoundFile,
  now: () => number = () => performance.now(),
  cooldownMs: number = PET_SOUND_COOLDOWN_MS,
): PetSoundController {
  let lastKind: PetKind | null = null;
  let lastPlayedAt = -Infinity;
  let active: SoundPlayback | undefined;
  let token = 0;

  const stopActive = () => {
    token += 1;
    if (active) {
      active.stop();
      active = undefined;
    }
  };

  return {
    play(kind, interaction, gain = PET_INTERACTION_GAIN[interaction]) {
      const id = petSoundFor(kind, interaction);
      if (!id) return null;
      const t = now();
      if (lastKind !== null && lastKind !== kind) {
        // Switching pets resets cooldown and silences the previous species.
        stopActive();
        lastPlayedAt = -Infinity;
      } else if (t - lastPlayedAt < cooldownMs) {
        return null;
      }
      lastKind = kind;
      lastPlayedAt = t;
      stopActive();
      const myToken = token;
      void playFile(id, gain).then((handle) => {
        if (myToken !== token) {
          handle?.stop();
          return;
        }
        active = handle;
      });
      return id;
    },
    stop() {
      stopActive();
    },
    reset() {
      stopActive();
      lastKind = null;
      lastPlayedAt = -Infinity;
    },
  };
}

const sharedPetSound = createPetSoundController();

/** Plays a species-appropriate pet interaction sound on the shared SFX bus. */
export function playPetSound(
  kind: PetKind,
  interaction: PetInteraction,
  gain?: number,
): OneShotId | null {
  return sharedPetSound.play(kind, interaction, gain);
}

/** Stops any playing pet sound (e.g. when leaving a venue or unmounting). */
export function stopPetSound(): void {
  sharedPetSound.stop();
}

/** Stops playback and clears cooldown state (e.g. on pet change or tests). */
export function resetPetSound(): void {
  sharedPetSound.reset();
}
