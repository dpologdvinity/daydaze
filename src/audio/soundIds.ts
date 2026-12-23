// One-shot sound file ids (public/audio/<id>.ogg).

/** Green Haze one-shots, also used wherever an adult carries the pouch. */
export const WEED_SOUND_IDS = [
  "strain-purchase",
  "strain-discovery",
  "strain-gift",
  "strain-light",
  "strain-puff",
  "strain-wrapper",
] as const;

/** One-shot files (public/audio/<id>.ogg), played once per call. */
export type OneShotId =
  | (typeof WEED_SOUND_IDS)[number]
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
  | "bus-door"
  | "bus-brake"
  | "step-pavement"
  | "step-wood"
  | "step-sand";
