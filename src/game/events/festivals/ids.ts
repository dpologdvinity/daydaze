// Stable annual festival and reference identities shared by registry and game adapters.
// cspell:ignore patricks
import type { ContentTier } from "../../core/age.ts";

/** Stable IDs for annual passport and activity records, independent of theme versions. */
export const FESTIVAL_IDS = [
  "boardwalk-fair",
  "haunted-october",
  "halloween-night",
  "winter-rink-market",
  "lunar-new-year",
  "valentine-masquerade",
  "carnival",
  "flower-festival",
  "cherry-blossom",
  "st-patricks-hunt",
  "easter-hunt",
  "earth-day",
  "fashion-week",
  "pride",
  "beach-festival",
  "fireworks-festival",
  "mermaid-festival",
  "outdoor-music",
  "oktoberfest",
  "night-food",
  "harvest-market",
  "holiday-market",
  "city-lights",
  "new-years-eve",
  "city-anniversary",
  "yacht-week",
  "film-festival",
  "comic-convention",
  "midnight-shopping",
  "formal-weekend",
  "food-truck-championship",
  "beauty-expo",
  "car-culture",
  "pet-festival",
  "art-festival",
  "sports-championship",
  "retro-weekend",
  "mystery-weekend",
  "meteor-shower",
  "traveling-attractions",
] as const;
export type FestivalId = (typeof FESTIVAL_IDS)[number];
/** A reference to a registered activity or vendor, including its own age gate. */
export type FestivalReference = { id: string; minimumTier: ContentTier };
