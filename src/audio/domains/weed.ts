// Green Haze one-shot sound ids, original formats, and tier-gated preload.
import { allows, type ContentTier } from "../../game/core/age.ts";

/** Green Haze one-shots, also used wherever an adult carries the pouch. */
export const WEED_SOUND_IDS = [
  "strain-purchase",
  "strain-discovery",
  "strain-gift",
  "strain-light",
  "strain-puff",
  "strain-wrapper",
] as const;

/** Original upload formats kept for the Green Haze recordings before Ogg fallback. */
export const WEED_ORIGINAL_FORMATS: Readonly<Record<string, string>> = {
  "strain-purchase": "mp3",
  "strain-discovery": "wav",
  "strain-gift": "wav",
  "strain-light": "wav",
  "strain-puff": "wav",
  "strain-wrapper": "wav",
};

export function preloadWeed(
  tier: ContentTier,
): readonly (typeof WEED_SOUND_IDS)[number][] {
  return allows(tier, "drugs") ? WEED_SOUND_IDS : [];
}
