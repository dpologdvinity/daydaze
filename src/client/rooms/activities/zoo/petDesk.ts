// The bridge between the Zoo's adoption panel and the saved pet: App mirrors
// the saved pet in here and installs `act`, which applies a change to the
// save (the panel never touches the save itself).
import { playPetSound } from "../../../../audio/petSounds.ts";
import { playSoundFile } from "../../../../audio/soundFiles.ts";
import {
  equipPetAccessory,
  type PetAccessory,
} from "../../../../game/hobbies/petAccessories.ts";
import { account } from "../../../net/account.ts";
import type { PetShow, Trick } from "../../../../game/hobbies/petTraining.ts";
import type { PetSave } from "../../../../game/venues/outdoors/pet.ts";
import { createStore } from "../../shared/store.ts";

/** What the App needs to record a finished pet show: the show result and the
 * pet it was for. `accountId` is undefined for a guest. */
export type ShowEntry = {
  show: PetShow;
  name: string;
  accountId: string | undefined;
  kind: PetSave["kind"];
  /** When the pet was adopted (ms epoch), so a prize can be tied to this
   * adoption and not a later one with the same name. */
  adoptedAt: number;
};

/** `pet` is the saved pet (null before adoption), `name` its display name,
 * `accountBound` whether the save belongs to a signed-in account, `complete`
 * records a finished show, and `act` applies a change to the saved pet. The
 * handlers are null until App installs them. */
export const petDesk = createStore<{
  pet: PetSave | null;
  name: string;
  accountBound: boolean;
  complete: ((entry: ShowEntry) => void) | null;
  act: ((change: (pet: PetSave | null) => PetSave | null) => void) | null;
}>({
  pet: null,
  name: "",
  accountBound: false,
  complete: null,
  act: null,
});

/** A brief command received by the player's animal in the zoo: the trick to
 * perform until `until` (a `performance.now()` time), after which the scene
 * ignores it. */
export const petCue = createStore<{ trick: Trick | null; until: number }>({
  trick: null,
  until: 0,
});

/** Gives the pet a trick cue for three seconds and plays its click and
 * species cue sounds. */
export function cuePet(trick: Trick): void {
  petCue.set({ trick, until: performance.now() + 3000 });
  void playSoundFile("pet-click", 0.7);
  const pet = petDesk.get().pet;
  if (pet) playPetSound(pet.kind, "cue");
}

/** Equip an earned portrait accessory only on the adoption that selected it. */
export function choosePetAccessory(
  pet: PetSave,
  accessory: PetAccessory | null,
): void {
  const { act, name } = petDesk.get();
  const owner = account.get().me?.id;
  act?.((current) =>
    current &&
    current.kind === pet.kind &&
    current.adoptedAt === pet.adoptedAt &&
    petDesk.get().name === name &&
    account.get().me?.id === owner
      ? equipPetAccessory(current, accessory)
      : current,
  );
}
