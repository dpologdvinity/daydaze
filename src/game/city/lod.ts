// Perceptual distance-detail (LOD) policy: converts a quality tier ("low" |
// "high") and the user's distance-detail priority ("performance" | "balanced" |
// "visuals") into concrete distances and caps for cars, dolls, crowds, street
// props, furniture and trees. Thresholds are derived from Daydaze's 38 deg
// vertical FOV (1.68x tighter than a 60 deg lens) and rendered similarity
// sweeps over the shipped GLBs:
//   - sedan-lo (10-gon rimless discs) scores 0.917-0.946 across 8-80 m;
//     ambulance-lo scores 0.744-0.809 even at 120 m. On low tier, dropping the
//     separate -lo pool and drawing near bodies across the 80 m range actually
//     saves 2-5 draw calls while staying well inside the 580k-triangle cap.
//   - doll/body-lo hides eyeballs and flattens the silhouette at 9 m
//     (296 px tall, 4.2 px eyes at 1080p, 0.944); 18 m reaches 0.958,
//     32 m reaches 0.967.
//   - crowd-far (875 tris, 256 px texture, 2-pose flip-book) scores 0.951
//     at 9 m and 0.959 at 15 m, reaching 0.970 around 40 m.

/** The three distance-detail priorities, cheapest first. */
export const LOD_MODES = ["performance", "balanced", "visuals"] as const;
/** The player's distance-detail priority setting. */
export type LodMode = (typeof LOD_MODES)[number];
/** The quality tier the LOD tables are keyed by (the preset's model detail). */
export type DetailTier = "low" | "high";

/** Type guard for a stored setting (localStorage may hold anything). */
export function isLodMode(value: unknown): value is LodMode {
  return LOD_MODES.some((m) => m === value);
}

/** Distance (m) from the camera within which a car draws its full body. */
export const CAR_NEAR_RANGE: Readonly<
  Record<LodMode, Readonly<Record<DetailTier, number>>>
> = {
  // Low keeps 96 m (its 80 m traffic range plus ~16 m chase-camera margin) so
  // street traffic stays in one full-body pool instead of splitting into near
  // + -lo pools, avoiding extra draw calls.
  performance: { low: 96, high: 60 },
  balanced: { low: 96, high: 110 },
  visuals: { low: 120, high: 220 },
};

/** How far (m) moving lane traffic draws from the player. */
export const TRAFFIC_DRAW_RANGE: Readonly<
  Record<LodMode, Readonly<Record<DetailTier, number>>>
> = {
  performance: { low: 80, high: 160 },
  balanced: { low: 80, high: 180 },
  visuals: { low: 120, high: 220 },
};

/** Multiplier applied to parked/lot car draw ranges. */
export const PARKED_RANGE_SCALE: Readonly<
  Record<LodMode, Readonly<Record<DetailTier, number>>>
> = {
  performance: { low: 1, high: 1 },
  balanced: { low: 1, high: 1.15 },
  visuals: { low: 1.35, high: 1.4 },
};

/** Whether a car `distance` meters from the camera draws its distance twin. */
export const carFarAt = (
  tier: DetailTier,
  lod: LodMode,
  distance: number,
): boolean => distance > CAR_NEAR_RANGE[lod][tier];

/** Camera-distance hysteresis edges (m) where a doll swaps to/from body-lo. */
export const DOLL_LOD: Readonly<
  Record<
    LodMode,
    Readonly<{
      high: readonly [near: number, far: number];
      lowNpc: readonly [near: number, far: number];
    }>
  >
> = {
  performance: { high: [8, 9], lowNpc: [0, 0] },
  balanced: { high: [16, 18], lowNpc: [0, 0] },
  visuals: { high: [28, 32], lowNpc: [16, 18] },
};

/** Doll LOD swap range [near, far] in meters: dolls fade between the full and
 * `body-lo` meshes across it. On the low tier only the player's own doll
 * (`own`) gets the full-detail range; NPCs use the `lowNpc` range. */
export function dollLodRange(
  tier: DetailTier,
  lod: LodMode,
  own: boolean,
): readonly [near: number, far: number] {
  return tier === "low" && !own ? DOLL_LOD[lod].lowNpc : DOLL_LOD[lod].high;
}

/** Max animated sidewalk walkers drawn as live dolls (rest use crowd flip-books). */
export const PED_DOLL_COUNT: Readonly<
  Record<LodMode, Readonly<Record<DetailTier, number>>>
> = {
  performance: { low: 1, high: 4 },
  balanced: { low: 1, high: 8 },
  visuals: { low: 3, high: 14 },
};

/** Pick radius (m) for sidewalk walker dolls. */
export const PED_DOLL_RADIUS: Readonly<
  Record<LodMode, Readonly<Record<DetailTier, number>>>
> = {
  performance: { low: 40, high: 55 },
  balanced: { low: 40, high: 70 },
  visuals: { low: 55, high: 95 },
};

/** Max sidewalk chat-group people drawn as live dolls. */
export const CHAT_DOLL_COUNT: Readonly<
  Record<LodMode, Readonly<Record<DetailTier, number>>>
> = {
  performance: { low: 2, high: 5 },
  balanced: { low: 2, high: 8 },
  visuals: { low: 4, high: 12 },
};

/** Pick radius (m) for sidewalk chat-group dolls. */
export const CHAT_DOLL_RADIUS: Readonly<
  Record<LodMode, Readonly<Record<DetailTier, number>>>
> = {
  performance: { low: 25, high: 45 },
  balanced: { low: 25, high: 60 },
  visuals: { low: 40, high: 80 },
};

/** How far (m) the baked crowd fills in beyond the animated dolls. */
export const CROWD_DRAW_RADIUS: Readonly<
  Record<LodMode, Readonly<Record<DetailTier, number>>>
> = {
  performance: { low: 50, high: 100 },
  balanced: { low: 50, high: 130 },
  visuals: { low: 90, high: 160 },
};

/** Distance (m) within which twinned Meshy street props wear full models. */
export const MESHY_NEAR_FULL: Readonly<
  Record<LodMode, Readonly<Record<DetailTier, number>>>
> = {
  performance: { low: 0, high: 50 },
  balanced: { low: 0, high: 80 },
  visuals: { low: 24, high: 130 },
};

/** Multiplier for street-furniture `-lo` swap distances (high tier). */
export const FURNITURE_LOD_SCALE: Readonly<Record<LodMode, number>> = {
  performance: 1,
  balanced: 1.5,
  visuals: 2.4,
};

/** Distance (m) within which trees wear full models (high) or draw at all (low). */
export const TREE_NEAR_RANGE: Readonly<Record<LodMode, number>> = {
  performance: 45,
  balanced: 70,
  visuals: 110,
};

/** Distance (m) past which low-tier street trees are left out. */
export const TREE_LOW_RANGE: Readonly<Record<LodMode, number>> = {
  performance: 50,
  balanced: 50,
  visuals: 85,
};
