// One-shot sound file ids (public/audio/<id>.ogg). Each sound family lives in
// `src/audio/domains/`; this module re-exports them so existing imports stay
// stable.
import { ORIGINAL_FORMAT_MAP } from "./domains/index.ts";

export {
  APARTMENT_SOUND_IDS,
  ARCADE_SOUND_IDS,
  CAR_DOOR_SOUND_IDS,
  COURIER_SOUND_IDS,
  FUEL_SOUND_IDS,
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
  type OneShotId,
} from "./domains/index.ts";

/** Container formats to try for `id`, preferred first: the original upload
 * where one is kept, else Ogg, with the other as the fallback for browsers
 * that cannot decode the first. */
export function soundFileFormats(id: string): readonly [string, string] {
  const preferred = ORIGINAL_FORMAT_MAP.get(id) ?? "ogg";
  return [preferred, preferred === "ogg" ? "mp3" : "ogg"];
}
