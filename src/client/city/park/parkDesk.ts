// What the park's two places (market and dog yard) tell the overlay: the market stall in reach,
// and whether the player's pet can be let off the leash in the dog yard. The
// 3D scene (FarmersMarket, DogPark, PetFollower) writes it; ParkPanel reads it.
// `parkWorld` is the dog yard's shared simulation, so your own pet romps
// among the resident dogs (src/game/city/park/dogPark.ts).

import { newWorld } from "../../../game/city/park/dogPark.ts";
import type { PetKind } from "../../../game/venues/outdoors/pet.ts";
import { createStore } from "../../rooms/shared/store.ts";

export const parkDesk = createStore<{
  /** Id of the open market stall within reach, or null. */
  stall: string | null;
  /** Your pet's name when it is with you, else null. */
  petName: string | null;
  /** Your pet's species when it is with you, else null. */
  petKind: PetKind | null;
  /** Whether you are inside the dog yard. */
  inYard: boolean;
  /** Whether your pet is off the leash (it romps while you stand in the yard). */
  offLeash: boolean;
}>({
  stall: null,
  petName: null,
  petKind: null,
  inYard: false,
  offLeash: false,
});

/** The shared dog-yard simulation (one world for the whole session). */
export const parkWorld = newWorld();
