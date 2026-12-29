// The graphics settings: the presets (Auto, Performance, Balanced, Realistic),
// the advanced switches behind them, and the checks that keep a stored value
// safe. Pure, so the menu, the save and the renderer all read one definition.
import { isLodMode, LOD_MODES, type LodMode } from "./city/lod.ts";

export { LOD_MODES, type LodMode };

/**
 * The content tiers scenes branch on. Low is the Performance preset and must
 * stay inside the low-tier budget (under 250 draw calls, 600k triangles, 4
 * real lights); high is Balanced; ultra is Realistic.
 */
export type QualityTier = "low" | "high" | "ultra";

/** How far the camera sees. */
export type DrawDistance = "near" | "medium" | "far";

/** Frame-rate cap in frames per second; 0 is uncapped. */
export type FrameCap = 0 | 30 | 60;

/** The advanced switches. A preset is one fixed set of these plus a tier. */
export type Advanced = {
  /** Full authored near models, with lighter distant variants. */
  highDetail: boolean;
  shadows: boolean;
  /** Screen-space ambient occlusion (darkens creases and contact points). */
  ao: boolean;
  /** Mirror floors; off falls back to the cheap baked stand-ins. */
  reflections: boolean;
  /** The post stack: bloom, tone mapping, vignette. */
  post: boolean;
  /** Bloom intensity, 0 to 2. */
  bloom: number;
  /**
   * Natural color: Neutral tone mapping (keeps skin and paint close to
   * their true color) and no vignette, instead of the stylized ACES look.
   */
  natural: boolean;
  /** Golden-hour and sunlit sky light shafts (GodRays) through the skyline. */
  shafts: boolean;
  /** Subtle camera depth of field focused on the player. */
  dof: boolean;
  /** Radial speed blur at the screen edges while driving fast. */
  motionBlur: boolean;
  /** Subtle organic film grain and soft lens dirt highlights. */
  film: boolean;
  distance: DrawDistance;
  /** Distance-detail (LOD) priority: performance, balanced (both), or visuals. */
  lod: LodMode;
  /** The most device pixels per CSS pixel the canvas renders at. */
  scale: number;
  fpsCap: FrameCap;
};

/** Everything the menu sets. */
export type Graphics = Advanced & {
  /** Which preset the values came from; "custom" once one is changed by hand. */
  preset: GraphicsPreset;
  /** The content tier scenes branch on; Custom keeps the tier it began from. */
  tier: QualityTier;
};

/** The presets the menu offers; Auto picks Balanced or Performance by frame rate. */
export const PRESETS = [
  "auto",
  "performance",
  "balanced",
  "realistic",
] as const;
/** One of the menu's presets. */
export type Preset = (typeof PRESETS)[number];
/** A preset, or "custom" once any advanced switch has been changed. */
export type GraphicsPreset = Preset | "custom";

/** Every content tier, lowest first; also the allowed values in a save. */
export const TIERS: readonly QualityTier[] = ["low", "high", "ultra"];
/** Every draw-distance setting, shortest first. */
export const DISTANCES: readonly DrawDistance[] = ["near", "medium", "far"];
/** Allowed frame caps in frames per second; 0 means uncapped. */
export const FRAME_CAPS: readonly FrameCap[] = [0, 30, 60];
/** The resolution scales the menu offers (also the only ones a save may hold). */
export const SCALES: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2];
/** The bloom strength ceiling the slider allows. */
export const MAX_BLOOM = 2;

/** The camera far plane per distance setting, in meters. */
export const DRAW_FAR: Record<DrawDistance, number> = {
  // past the city's sky dome (radius 440), which the fog does not hide
  near: 480,
  medium: 600,
  far: 900,
};

/** The Balanced preset; the other presets and the fallbacks derive from it. */
const BALANCED: Graphics = {
  preset: "balanced",
  tier: "high",
  highDetail: true,
  shadows: false,
  ao: true,
  reflections: true,
  post: true,
  bloom: 1.15,
  natural: false,
  shafts: false,
  dof: false,
  motionBlur: false,
  film: false,
  distance: "medium",
  lod: "balanced",
  scale: 1.5,
  fpsCap: 0,
};

/** Full settings for each fixed preset (Auto resolves to one of these). */
const PRESET_VALUES: Record<Exclude<Preset, "auto">, Graphics> = {
  // today's low tier
  performance: {
    ...BALANCED,
    preset: "performance",
    tier: "low",
    highDetail: false,
    reflections: false,
    post: false,
    // occlusion is baked into the city instead (contact shadows under cars)
    ao: false,
    lod: "performance",
    scale: 1,
  },
  // today's high tier
  balanced: BALANCED,
  realistic: {
    ...BALANCED,
    preset: "realistic",
    tier: "ultra",
    shadows: true,
    ao: true,
    // bloom only on the real light sources, at a low intensity
    bloom: 0.4,
    natural: true,
    shafts: true,
    dof: true,
    motionBlur: true,
    film: true,
    distance: "far",
    lod: "visuals",
    scale: 2,
  },
};

/** How the screen-space ambient occlusion pass is set (the N8AO options). */
export type AoLook = {
  /** N8AO's own sample count and noise-filter preset. */
  quality: "performance" | "low" | "medium";
  /** Meters: wall bases, curbs and car undersides, not whole buildings. */
  radius: number;
  /** How fast it fades with distance, as a share of the radius (less halos). */
  falloff: number;
  /** Strength: 2 is soft, 5 prominent. */
  intensity: number;
};

/**
 * The occlusion look per tier: Balanced a soft, cheap pass (8 samples),
 * Realistic a finer one. Radius is in meters, tuned for the city's scale.
 */
export function aoLook(tier: QualityTier): AoLook {
  return tier === "ultra"
    ? { quality: "medium", radius: 3, falloff: 0.8, intensity: 4 }
    : { quality: "performance", radius: 2.5, falloff: 0.7, intensity: 3 };
}

/** The preset a tier forced by the `?quality=` flag stands for. */
const TIER_PRESET: Record<QualityTier, Exclude<Preset, "auto">> = {
  low: "performance",
  high: "balanced",
  ultra: "realistic",
};

/**
 * The detail level scenes with a two-entry table (counts, radii) index by:
 * Performance is low, and both Balanced and Realistic get high's numbers.
 */
export function detailOf(tier: QualityTier): "low" | "high" {
  return tier === "low" ? "low" : "high";
}

/** Model detail is independent of lighting, post effects and resolution. */
export function modelDetailOf(graphics: Graphics): "low" | "high" {
  return graphics.highDetail ? "high" : "low";
}

/**
 * The model detail a scene shows: the player's setting when the scene's tier
 * is the one that setting belongs to, else the tier's own detail (standalone
 * previews and shots provide only a quality tier).
 */
export function resolveModelDetail(
  graphics: Graphics,
  tier: QualityTier,
): "low" | "high" {
  return graphics.tier === tier ? modelDetailOf(graphics) : detailOf(tier);
}

/** Model distance ranges keep Realistic's wider reach and let the detail
 * setting promote Performance to Balanced ranges or reduce any tier to low. */
export function modelDistanceTier(
  graphics: Graphics,
  tier: QualityTier,
): QualityTier {
  if (resolveModelDetail(graphics, tier) === "low") return "low";
  return tier === "ultra" ? "ultra" : "high";
}

/** A fresh copy of a preset's values. */
export function presetGraphics(preset: Preset): Graphics {
  return preset === "auto"
    ? { ...BALANCED, preset: "auto" }
    : { ...PRESET_VALUES[preset] };
}

/** What a new player gets: Auto. */
export function defaultGraphics(): Graphics {
  return presetGraphics("auto");
}

/** The values for a tier forced from the URL, whatever the saved preset. */
export function forcedGraphics(tier: QualityTier): Graphics {
  return presetGraphics(TIER_PRESET[tier]);
}

/**
 * What Auto renders after `step` declines of the frame-rate monitor: first it
 * gives up the extra resolution and the ambient occlusion, then it drops to the Performance tier.
 */
export function autoGraphics(step: number): Graphics {
  if (step >= 2) return { ...PRESET_VALUES.performance, preset: "auto" };
  return {
    ...BALANCED,
    preset: "auto",
    scale: step === 1 ? 1 : BALANCED.scale,
    ao: step === 0,
    lod: step === 1 ? "performance" : BALANCED.lod,
  };
}

/** Changes advanced settings and flips the preset to Custom. */
export function changeAdvanced(
  graphics: Graphics,
  patch: Partial<Advanced>,
): Graphics {
  return { ...graphics, ...patch, preset: "custom" };
}

// Type guards below validate stored values before they reach the renderer. */
function isPreset(value: unknown): value is Preset {
  return PRESETS.some((p) => p === value);
}

function isTier(value: unknown): value is QualityTier {
  return TIERS.some((t) => t === value);
}

function isDistance(value: unknown): value is DrawDistance {
  return DISTANCES.some((d) => d === value);
}

function isFrameCap(value: unknown): value is FrameCap {
  return FRAME_CAPS.some((c) => c === value);
}

function isScale(value: unknown): value is number {
  return typeof value === "number" && SCALES.includes(value);
}

/** The pre-menu setting: auto, high or low. */
function legacyPreset(legacy: unknown): Preset {
  return legacy === "high"
    ? "balanced"
    : legacy === "low"
      ? "performance"
      : "auto";
}

/**
 * Validates stored graphics settings field by field. A named preset takes its
 * own values (what is stored under it cannot drift from the menu); Custom keeps
 * every valid field and fills the rest from Balanced. Anything else falls back
 * to `legacy`, the old `quality` setting (auto, high or low), else Auto.
 */
export function cleanGraphics(raw: unknown, legacy?: unknown): Graphics {
  // Read through a Map so unknown or malformed input never throws or leaks
  // prototype keys; only the checked fields below reach the result.
  const fields: Map<string, unknown> = new Map(
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? Object.entries(raw)
      : [],
  );
  const preset = fields.get("preset");
  if (isPreset(preset)) return presetGraphics(preset);
  if (preset !== "custom") return presetGraphics(legacyPreset(legacy));
  const shadows = fields.get("shadows");
  const ao = fields.get("ao");
  const reflections = fields.get("reflections");
  const post = fields.get("post");
  const bloom = fields.get("bloom");
  const natural = fields.get("natural");
  const shafts = fields.get("shafts");
  const dof = fields.get("dof");
  const motionBlur = fields.get("motionBlur");
  const film = fields.get("film");
  const storedTier = fields.get("tier");
  const tier = isTier(storedTier) ? storedTier : BALANCED.tier;
  const highDetail = fields.get("highDetail");
  const distance = fields.get("distance");
  const lod = fields.get("lod");
  const scale = fields.get("scale");
  const fpsCap = fields.get("fpsCap");
  const fallbackLod: LodMode =
    tier === "low" ? "performance" : tier === "ultra" ? "visuals" : "balanced";
  return {
    preset: "custom",
    tier,
    highDetail: typeof highDetail === "boolean" ? highDetail : tier !== "low",
    shadows: typeof shadows === "boolean" ? shadows : BALANCED.shadows,
    ao: typeof ao === "boolean" ? ao : BALANCED.ao,
    reflections:
      typeof reflections === "boolean" ? reflections : BALANCED.reflections,
    post: typeof post === "boolean" ? post : BALANCED.post,
    bloom:
      typeof bloom === "number" && bloom >= 0 && bloom <= MAX_BLOOM
        ? bloom
        : BALANCED.bloom,
    natural: typeof natural === "boolean" ? natural : BALANCED.natural,
    shafts: typeof shafts === "boolean" ? shafts : BALANCED.shafts,
    dof: typeof dof === "boolean" ? dof : BALANCED.dof,
    motionBlur:
      typeof motionBlur === "boolean" ? motionBlur : BALANCED.motionBlur,
    film: typeof film === "boolean" ? film : BALANCED.film,
    distance: isDistance(distance) ? distance : BALANCED.distance,
    lod: isLodMode(lod) ? lod : fallbackLod,
    scale: isScale(scale) ? scale : BALANCED.scale,
    fpsCap: isFrameCap(fpsCap) ? fpsCap : BALANCED.fpsCap,
  };
}

/** Available detail for a static prop with three authored geometry/texture
 * variants. Squared distance is measured from the camera to its center. */
export type StaticAssetDetail = "low" | "medium" | "high";

/**
 * Picks the variant for a static prop: nearer than the tier's cutoff (m)
 * gets a richer one. Only high and ultra ever reach "high" (within 8 m and
 * 14 m); the medium radius grows with the tier (7, 20, 30 m for low, high,
 * ultra), so a stronger device keeps detail farther out.
 */
export function staticAssetDetail(
  tier: QualityTier,
  distanceSquared: number,
): StaticAssetDetail {
  if (tier === "ultra" && distanceSquared <= 14 ** 2) return "high";
  if (tier === "high" && distanceSquared <= 8 ** 2) return "high";
  const mediumDistance = tier === "low" ? 7 : tier === "high" ? 20 : 30;
  return distanceSquared <= mediumDistance ** 2 ? "medium" : "low";
}
