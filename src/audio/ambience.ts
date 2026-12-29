// Pure selection of the ambience appropriate to a place and its daylight, and
// of the one-shot sounds worth preloading for a room.
import type { RoomId } from "../game/rooms.ts";
import type { Neighborhood } from "../game/city/layout.ts";
import {
  APARTMENT_SOUND_IDS,
  ARCADE_SOUND_IDS,
  COURIER_SOUND_IDS,
  FUEL_SOUND_IDS,
  PET_SOUND_IDS,
  ROOM_DOOR_SOUND_IDS,
  CAR_DOOR_SOUND_IDS,
  SHORELINE_SOUND_IDS,
  SKATE_SOUND_IDS,
  TRANSIT_SOUND_IDS,
  VEHICLE_IMPACT_IDS,
  VENDING_SOUND_IDS,
  WEED_SOUND_IDS,
  type OneShotId,
} from "./soundIds.ts";
import { footstepsFor } from "./footstepIds.ts";
import { allows, type ContentTier } from "../game/core/age.ts";
import { daylightAt } from "../game/city/weather/daylight.ts";

/** Every looped sound file (public/audio/<id>.ogg). */
export const AMBIENCE_IDS = [
  "city-day",
  "city-night",
  "beach",
  "surf",
  "marina-harbor",
  "marina-rigging",
  "park",
  "park-atmosphere",
  "forest",
  "creek",
  "stadium",
  "fountain",
  "boardwalk",
  "underwater",
  "gym",
  "music-boardwalk",
  "music-lounge",
  "music-aquarium",
  "music-bookshop",
  "music-boardwalk-arcade",
  "music-galleria",
  "music-hotel-rooftop",
  "music-speedway",
  "music-apartment",
  "music-boba-matcha",
  "music-espresso-lab",
  "music-haunted-house",
  "music-hospital",
  "music-museum",
  "music-ramen-shop",
  "music-thrift-temple",
] as const;
/** Every looped ambience or music-bed id (files in public/audio). */
export type AmbienceId = (typeof AMBIENCE_IDS)[number];

/** Ids that are music beds: played on the music bus, instead of a jukebox track. */
export function isMusicBed(id: AmbienceId): boolean {
  return id.startsWith("music-");
}

/** Gain (0..1) of a venue's recorded music bed, kept under foreground sound. */
const BED = 0.2;
/** Rooms that share the boardwalk's surf-and-crowd bed. */
const BOARDWALK_ROOMS: readonly RoomId[] = ["surf-shack", "tiki-bar"];
/** Lounges that share the low lounge bed. */
const LOUNGE_ROOMS: readonly RoomId[] = [
  "velvet-room",
  "violet-hour",
  "green-haze",
  "wine-bar",
];

// Recorded scores with a unique assignment to a single venue.
const VENUE_MUSIC: Partial<Record<RoomId, AmbienceId>> = {
  apartment: "music-apartment",
  aquarium: "music-aquarium",
  "boba-matcha": "music-boba-matcha",
  bookshop: "music-bookshop",
  "boardwalk-arcade": "music-boardwalk-arcade",
  "espresso-lab": "music-espresso-lab",
  galleria: "music-galleria",
  "haunted-house": "music-haunted-house",
  hospital: "music-hospital",
  "hotel-rooftop": "music-hotel-rooftop",
  museum: "music-museum",
  "ramen-shop": "music-ramen-shop",
  speedway: "music-speedway",
  "thrift-temple": "music-thrift-temple",
};

/** Whether a recorded default can replace this room's procedural score. */
export function hasMusicBed(
  levels: Partial<Record<AmbienceId, number>>,
  failed: ReadonlySet<AmbienceId>,
): boolean {
  return AMBIENCE_IDS.some(
    (id) => !!levels[id] && isMusicBed(id) && !failed.has(id),
  );
}

/** Ambience plus the quiet music bed (if any) for a place: loop name to gain
 * (0..1). `submerged` replaces everything with the underwater loop; `inPark`
 * adds park loops in Uptown and halves traffic; `musicOverride` omits the
 * music bed (a jukebox or club track is already playing). */
export function ambienceFor(
  room: RoomId,
  district: Neighborhood,
  hour: number,
  inPark = false,
  submerged = false,
  musicOverride = false,
): Partial<Record<AmbienceId, number>> {
  // under the water only the muffled loop is heard
  if (submerged) return { underwater: 0.4 };
  const levels = ambienceBase(room, district, hour);
  // in Uptown's park: birdsong, lakefront park air, and the fountain, the traffic fading
  if (room === "city" && inPark) {
    levels.park = 0.3;
    levels["park-atmosphere"] = 0.22;
    levels.fountain = 0.2;
    for (const k of ["city-day", "city-night"] as const)
      if (levels[k]) levels[k] = (levels[k] ?? 0) * 0.5;
  }
  if (!musicOverride) {
    const track = VENUE_MUSIC[room];
    if (track) levels[track] = BED;
    else if (
      BOARDWALK_ROOMS.includes(room) ||
      (room === "city" && district === "beachside")
    )
      levels["music-boardwalk"] = BED;
    else if (LOUNGE_ROOMS.includes(room)) levels["music-lounge"] = BED;
  }
  // the boardwalk's crowd and gulls, on the planks and in its arcade
  if (
    room === "boardwalk-arcade" ||
    (room === "city" && district === "beachside")
  )
    levels.boardwalk = 0.22;
  return levels;
}

/** The place's own loop before overlays and music: the city follows the
 * district and daylight (day and night beds crossfade on the neon level);
 * a few rooms (stadium, marina, forest, plaza, gyms) have a fixed loop; the
 * rest are silent here. */
function ambienceBase(
  room: RoomId,
  district: Neighborhood,
  hour: number,
): Partial<Record<AmbienceId, number>> {
  if (room === "city") {
    if (district === "beachside") return { surf: 0.3 };
    if (district === "suburbia") return { park: 0.3 };
    const night = daylightAt(hour).neon;
    return { "city-day": 0.3 * (1 - night), "city-night": 0.3 * night };
  }
  if (room === "stadium" || room === "gridiron" || room === "speedway")
    return { stadium: 0.3 };
  if (room === "marina")
    return { "marina-harbor": 0.28, "marina-rigging": 0.22 };
  if (room === "mermaid-cove" || room === "mini-golf") return { beach: 0.3 };
  if (room === "zoo") return { park: 0.3 };
  // recorded forest birdsong over the creek
  if (room === "forest") return { forest: 0.35, creek: 0.3 };
  if (room === "plaza") return { fountain: 0.3 };
  if (room === "gym" || room === "boxing-gym") return { gym: 0.22 };
  return {};
}

/**
 * Whether the sound files cover a place's ambience: some non-music file in
 * `levels` is audible and has not `failed` (to load or decode, as on a
 * browser without Ogg Opus). When they don't, the synthesized bed plays.
 */
export function filesCover(
  levels: Partial<Record<AmbienceId, number>>,
  failed: ReadonlySet<AmbienceId>,
): boolean {
  return AMBIENCE_IDS.some(
    (id) => !!levels[id] && !isMusicBed(id) && !failed.has(id),
  );
}

/** One-shot sounds worth fetching ahead for a room (after the first gesture),
 * so the first step or splash is already a recording. */
export function soundsFor(
  room: RoomId,
  tier: ContentTier = "teen",
): readonly OneShotId[] {
  const sounds: OneShotId[] = [...footstepsFor(room), ...ROOM_DOOR_SOUND_IDS];
  if (allows(tier, "drugs")) sounds.push(...WEED_SOUND_IDS);
  if (room === "apartment") {
    sounds.push(...APARTMENT_SOUND_IDS, ...PET_SOUND_IDS);
    if (allows(tier, "drugs"))
      sounds.push("farm-plant", "farm-water", "farm-harvest");
  }
  if (room === "hospital") sounds.push("hospital-treatment");
  if (room === "espresso-lab")
    sounds.push(
      "espresso-clink",
      "street-coffee",
      "street-ice",
      "street-pour",
      "craft-ceramic",
      "shop-checkout",
    );
  if (room === "bowling") sounds.push("bowling-roll", "bowling-pins");
  if (room === "boardwalk-arcade") sounds.push(...ARCADE_SOUND_IDS);
  if (room === "gym") sounds.push("gym-mat-land", "gym-stumble", "fight-cheer");
  if (room === "skatepark") sounds.push(...SKATE_SOUND_IDS);
  if (room === "city")
    sounds.push(
      ...CAR_DOOR_SOUND_IDS,
      ...FUEL_SOUND_IDS,
      "shop-checkout",
      ...TRANSIT_SOUND_IDS,
      ...COURIER_SOUND_IDS,
      ...VEHICLE_IMPACT_IDS,
      ...PET_SOUND_IDS,
      ...VENDING_SOUND_IDS,
    );
  else if (
    room === "market" ||
    room === "arcade-bar" ||
    room === "boardwalk-arcade"
  )
    sounds.push(...VENDING_SOUND_IDS);
  else if (room === "farm" || room === "garden") {
    sounds.push("crop-plant", "crop-water", "crop-harvest", "crop-rare");
    if (room === "farm") sounds.push("splash");
  } else if (room === "zoo")
    sounds.push(
      "zebra",
      "penguin",
      "cow",
      "donkey",
      "pet-click",
      "pet-applause",
      ...PET_SOUND_IDS,
    );
  else if (room === "kamayan-hall")
    sounds.push("cooking-chop", "cooking-heat", "cooking-plate");
  else if (room === "water-park")
    sounds.push(
      "splash",
      "waterpark-dive",
      "waterpark-splash",
      "waterpark-jet",
    );
  else if (room === "open-water")
    sounds.push(
      "footstep-sand",
      "footstep-sand-alt",
      "footstep-puddle",
      "footstep-puddle-alt",
      "splash",
      "waterpark-splash",
      ...SHORELINE_SOUND_IDS,
    );
  else if (
    room === "marina" ||
    room === "mermaid-cove" ||
    room === "hotel-rooftop"
  )
    sounds.push("splash");
  return sounds;
}
