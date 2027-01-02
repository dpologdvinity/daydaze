// Aggregator for all audio domain modules: re-exports every id list, builds
// the combined original-format map, and computes each room's preload list in
// deterministic order.
import type { ContentTier } from "../../game/core/age.ts";
import type { RoomId } from "../../game/rooms.ts";
import type { FootstepId } from "../footstepIds.ts";
import {
  APARTMENT_CHORE_SOUND_IDS,
  APARTMENT_SOUND_IDS,
  preloadApartment,
  preloadApartmentChores,
} from "./apartment.ts";
import { ARCADE_SOUND_IDS, preloadArcade } from "./arcade.ts";
import { COURIER_SOUND_IDS, preloadCourier } from "./courier.ts";
import {
  CAR_DOOR_SOUND_IDS,
  ROOM_DOOR_SOUND_IDS,
  preloadCarDoors,
  preloadRoomDoors,
} from "./doors.ts";
import { FUEL_SOUND_IDS, preloadFuel } from "./fuel.ts";
import { PET_SOUND_IDS, preloadPets } from "./pets.ts";
import { PHONE_SOUND_IDS } from "./phone.ts";
import { SKATE_SOUND_IDS, preloadSkate } from "./skate.ts";
import { STORM_LOOP_ID, STORM_SOUND_IDS } from "./storm.ts";
import {
  STREET_LOOP_IDS,
  TRANSIT_SOUND_IDS,
  preloadTransit,
} from "./transit.ts";
import { VEHICLE_IMPACT_IDS, preloadVehicleImpacts } from "./vehicles.ts";
import { VENDING_SOUND_IDS, preloadVending } from "./vending.ts";
import { MISC_SOUND_IDS, preloadVenueExtras } from "./venues.ts";
import { SHORELINE_SOUND_IDS, preloadShoreline } from "./water.ts";
import { WEED_ORIGINAL_FORMATS, WEED_SOUND_IDS, preloadWeed } from "./weed.ts";

export {
  APARTMENT_CHORE_SOUND_IDS,
  APARTMENT_SOUND_IDS,
  ARCADE_SOUND_IDS,
  CAR_DOOR_SOUND_IDS,
  COURIER_SOUND_IDS,
  FUEL_SOUND_IDS,
  MISC_SOUND_IDS,
  PET_SOUND_IDS,
  PHONE_SOUND_IDS,
  ROOM_DOOR_SOUND_IDS,
  SHORELINE_SOUND_IDS,
  SKATE_SOUND_IDS,
  STORM_LOOP_ID,
  STORM_SOUND_IDS,
  STREET_LOOP_IDS,
  TRANSIT_SOUND_IDS,
  VEHICLE_IMPACT_IDS,
  VENDING_SOUND_IDS,
  WEED_SOUND_IDS,
};

/** One-shot files (public/audio/<id>.ogg), played once per call. */
export type OneShotId =
  | FootstepId
  | (typeof ROOM_DOOR_SOUND_IDS)[number]
  | (typeof CAR_DOOR_SOUND_IDS)[number]
  | (typeof FUEL_SOUND_IDS)[number]
  | (typeof APARTMENT_SOUND_IDS)[number]
  | (typeof APARTMENT_CHORE_SOUND_IDS)[number]
  | (typeof WEED_SOUND_IDS)[number]
  | (typeof COURIER_SOUND_IDS)[number]
  | (typeof TRANSIT_SOUND_IDS)[number]
  | (typeof VEHICLE_IMPACT_IDS)[number]
  | (typeof ARCADE_SOUND_IDS)[number]
  | (typeof PET_SOUND_IDS)[number]
  | (typeof SHORELINE_SOUND_IDS)[number]
  | (typeof PHONE_SOUND_IDS)[number]
  | (typeof SKATE_SOUND_IDS)[number]
  | (typeof STORM_SOUND_IDS)[number]
  | (typeof VENDING_SOUND_IDS)[number]
  | (typeof MISC_SOUND_IDS)[number];

/** Merged original container overrides across every domain. */
export const ORIGINAL_FORMAT_MAP = new Map<string, string>(
  Object.entries(WEED_ORIGINAL_FORMATS),
);

/** Collects domain one-shots to preload for `room` at `tier` (in stable order). */
export function domainSoundsFor(room: RoomId, tier: ContentTier): OneShotId[] {
  const sounds: OneShotId[] = [...preloadRoomDoors(), ...preloadWeed(tier)];
  if (room === "apartment") {
    sounds.push(
      ...preloadApartment(room),
      ...preloadPets(room),
      ...preloadApartmentChores(room, tier),
    );
    return sounds;
  }
  sounds.push(
    ...preloadVenueExtras(room),
    ...preloadArcade(room),
    ...preloadSkate(room),
  );
  if (room === "city") {
    sounds.push(
      ...preloadCarDoors(room),
      ...preloadFuel(room),
      "shop-checkout",
      ...preloadTransit(room),
      ...preloadCourier(room),
      ...preloadVehicleImpacts(room),
      ...preloadPets(room),
      ...preloadVending(room),
    );
    return sounds;
  }
  sounds.push(...preloadVending(room));
  if (room === "zoo") sounds.push(...preloadPets(room));
  if (room === "open-water") {
    sounds.push(
      "footstep-sand",
      "footstep-sand-alt",
      "footstep-puddle",
      "footstep-puddle-alt",
      "splash",
      "waterpark-splash",
      ...preloadShoreline(room),
    );
  }
  return sounds;
}
