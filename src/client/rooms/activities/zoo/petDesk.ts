// The bridge between the Zoo's adoption panel and the saved pet: App mirrors
// the saved pet in here and installs `act`, which applies a change to the
// save (the panel never touches the save itself).
import { playPetSound } from "../../../../audio/petSounds.ts";
import { playSoundFile } from "../../../../audio/soundFiles.ts";
import type { PetShow, Trick } from "../../../../game/hobbies/petTraining.ts";
import type { PetSave } from "../../../../game/venues/outdoors/pet.ts";
import { createStore } from "../../shared/store.ts";

export type ShowEntry = {
  show: PetShow;
  name: string;
  accountId: string | undefined;
  kind: PetSave["kind"];
  adoptedAt: number;
};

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

// A brief command received by the player's animal in the zoo.
export const petCue = createStore<{ trick: Trick | null; until: number }>({
  trick: null,
  until: 0,
});

export function cuePet(trick: Trick): void {
  petCue.set({ trick, until: performance.now() + 3000 });
  void playSoundFile("pet-click", 0.7);
  const pet = petDesk.get().pet;
  if (pet) playPetSound(pet.kind, "cue");
}
