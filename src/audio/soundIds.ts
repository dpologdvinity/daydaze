// One-shot sound file ids (public/audio/<id>.ogg).

import type { FootstepId } from "./footstepIds.ts";

/** Retro Boardwalk Arcade one-shots, preloaded inside boardwalk-arcade. */
export const ARCADE_SOUND_IDS = [
  "arcade-select",
  "arcade-hit",
  "arcade-coin",
  "arcade-bonus",
  "arcade-fail",
  "arcade-win",
  "arcade-gameover",
] as const;

/** Green Haze one-shots, also used wherever an adult carries the pouch. */
export const WEED_SOUND_IDS = [
  "strain-purchase",
  "strain-discovery",
  "strain-gift",
  "strain-light",
  "strain-puff",
  "strain-wrapper",
] as const;

/** Courier contract cues (see courierSounds.ts). */
export const COURIER_SOUND_IDS = [
  "courier-phone",
  "courier-handoff",
  "courier-damage-box",
  "courier-damage-jars",
  "courier-damage-rattle",
  "courier-warning",
  "courier-cash",
  "courier-success",
  "courier-failed",
  "courier-seized",
] as const;

/** Interior room door open/close. */
export const ROOM_DOOR_SOUND_IDS = [
  "room-door-open",
  "room-door-close",
] as const;
/** Car door open/close. */
export const CAR_DOOR_SOUND_IDS = ["car-door-open", "car-door-close"] as const;

/** Subtle UI cues for the in-game phone, delivery notifications, and chat. */
export const PHONE_SOUND_IDS = [
  "phone-message-pop",
  "phone-message-received",
  "phone-message-sent",
  "phone-notification",
] as const;

/** Fuel pump one-shots for gas stations in the city. */
export const FUEL_SOUND_IDS = ["fuel-pump-start", "fuel-pump-stop"] as const;

/** Vending machine interaction recordings (public/audio/<id>.ogg). */
export const VENDING_SOUND_IDS = [
  "vending-button",
  "vending-payment",
  "vending-dispense",
  "vending-error",
] as const;

/** Apartment furnishing and appliance one-shots, preloaded inside the flat. */
export const APARTMENT_SOUND_IDS = [
  "apartment-place",
  "apartment-move",
  "apartment-switch",
  "apartment-fridge",
  "apartment-oven",
] as const;

/** Transit door and air-brake one-shots (the bus loops are STREET_LOOP_IDS). */
export const TRANSIT_SOUND_IDS = [
  "transit-door-open",
  "transit-door-close",
  "transit-air-brake",
] as const;
/** Looping street recordings: city bus, ice cream truck jingle, grill and
 * night market. Levels come from streetAudio.ts and the vendor players. */
export const STREET_LOOP_IDS = [
  "bus-idle-recording",
  "bus-moving-recording",
  "ice-cream-jingle",
  "street-grill",
  "night-market-crowd",
  "night-market-sizzle",
] as const;

/** Fresh vehicle collision recordings, preloaded only in the city. */
export const VEHICLE_IMPACT_IDS = [
  "vehicle-bump",
  "vehicle-bump-alt",
  "vehicle-crash",
  "vehicle-crash-alt",
  "vehicle-scrape",
  "vehicle-scrape-alt",
] as const;

/** Animal-specific pet interaction one-shots (public/audio/<id>.ogg). */
export const PET_SOUND_IDS = [
  "pet-dog",
  "pet-cat-meow",
  "pet-cat-purr",
] as const;

/** Shoreline entry and swim-stroke recordings, preloaded at Open Water. */
export const SHORELINE_SOUND_IDS = [
  "shoreline-entry",
  "shoreline-bubbles",
] as const;

/** Skatepark rolling loop, wheel spin, and ollie landing recordings. */
export const SKATE_SOUND_IDS = [
  "skate-roll",
  "skate-wheels",
  "skate-land",
] as const;

/** City weather storm recordings: rain loop and thunder one-shots. */
export const STORM_LOOP_ID = "city-rain" as const;
/** The two thunder clips. */
export const STORM_SOUND_IDS = ["storm-thunder-a", "storm-thunder-b"] as const;

/** One-shot files (public/audio/<id>.ogg), played once per call. */
export type OneShotId =
  | FootstepId
  | (typeof ROOM_DOOR_SOUND_IDS)[number]
  | (typeof CAR_DOOR_SOUND_IDS)[number]
  | (typeof FUEL_SOUND_IDS)[number]
  | (typeof APARTMENT_SOUND_IDS)[number]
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
  | "horn"
  | "coin"
  | "shop-checkout"
  | "hospital-treatment"
  | "camera"
  | "booth-countdown"
  | "booth-shutter"
  | "bowling-roll"
  | "bowling-pins"
  | "gym-mat-land"
  | "gym-stumble"
  | "wardrobe-equip"
  | "wardrobe-save"
  | "elephant"
  | "lion"
  | "flamingos"
  | "zebra"
  | "penguin"
  | "cow"
  | "donkey"
  | "splash"
  | "waterpark-dive"
  | "waterpark-splash"
  | "waterpark-jet"
  | "find-pickup"
  | "find-discovery"
  | "museum-donation"
  | "craft-paper"
  | "craft-straw"
  | "craft-ceramic"
  | "cooking-wash"
  | "cooking-chop"
  | "cooking-mix"
  | "cooking-heat"
  | "cooking-plate"
  | "pet-click"
  | "pet-applause"
  | "crop-plant"
  | "crop-rare"
  | "crop-water"
  | "crop-harvest"
  | "fish-cast"
  | "fish-lure"
  | "fish-reel"
  | "fish-land"
  | "fish-rare"
  | "bus-door"
  | "bus-brake"
  | "fight-punch"
  | "fight-fall"
  | "fight-move"
  | "fight-block"
  | "fight-gasp"
  | "fight-bell"
  | "fight-cheer"
  | "street-coffee"
  | "espresso-clink"
  | "street-popcorn"
  | "street-chop"
  | "street-ice"
  | "street-pour"
  | "street-bag"
  | "street-register"
  | "farm-plant"
  | "farm-water"
  | "farm-harvest"
  | "sneeze-a"
  | "sneeze-b"
  | "sneeze-c"
  | "sneeze-f"
  | "sneeze-f-b"
  | "sneeze-buildup"
  | "cough-mild"
  | "cough-mild-b"
  | "cough-mild-f"
  | "cough-severe"
  | "cough-severe-b"
  | "cough-severe-f"
  | "cough-wet"
  | "sniffle"
  | "nose-blow";

// The owner's original downloads retain the supplied container and audio data.
// The same Ogg preview remains available for browsers that cannot decode it.
const ORIGINAL_FORMATS = new Map<string, string>([
  ["strain-purchase", "mp3"],
  ["strain-discovery", "wav"],
  ["strain-gift", "wav"],
  ["strain-light", "wav"],
  ["strain-puff", "wav"],
  ["strain-wrapper", "wav"],
]);

/** Container formats to try for `id`, preferred first: the original upload
 * where one is kept, else Ogg, with the other as the fallback for browsers
 * that cannot decode the first. */
export function soundFileFormats(id: string): readonly [string, string] {
  const preferred = ORIGINAL_FORMATS.get(id) ?? "ogg";
  return [preferred, preferred === "ogg" ? "mp3" : "ogg"];
}
