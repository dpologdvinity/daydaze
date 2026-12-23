// One-shot sound file ids (public/audio/<id>.ogg).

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

/** One-shot files (public/audio/<id>.ogg), played once per call. */
export type OneShotId =
  | "door"
  | "horn"
  | "coin"
  | "camera"
  | "elephant"
  | "lion"
  | "flamingos"
  | "zebra"
  | "penguin"
  | "cow"
  | "donkey"
  | "splash"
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
  | "step-pavement"
  | "step-wood"
  | "step-sand"
  | "farm-plant"
  | "farm-water"
  | "farm-harvest"
  | (typeof COURIER_SOUND_IDS)[number];
