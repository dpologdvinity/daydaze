// Colds: NPC prevalence, realistic sneeze-cone transmission, mask protection,
// incubation, mild vs severe symptoms, sneezing, energy drain, pass-out/forced
// bed rest, and care actions (medicine, water/tea, resting in bed). Pure:
// every time is wall-clock ms passed in by the caller, every roll a 0..1 value
// or function, so tests are deterministic. The cold lives in the save as a
// `ColdSave` (validateCold reads it back); coldArgs.ts and coldReach.ts build
// on these chances.

import { isRecord } from "../core/typed.ts";
import { turnBetween } from "../walker.ts";
import { yawTowards, type Vec2 } from "../core/walk.ts";
import { spend } from "../economy/wallet.ts";

/** How bad a cold is once symptoms start; "flu" is the worst. */
export type ColdSeverity = "mild" | "severe" | "flu";
/** Where a cold is now: healthy, incubating (infected, no symptoms yet), or a
 * symptomatic severity. */
export type ColdStage = "healthy" | "incubating" | "mild" | "severe" | "flu";

/** The player's cold and its care items, saved with the player. */
export type ColdSave = {
  /** Wall-clock ms when infected; null when healthy. */
  infectedAt: number | null;
  /** Wall-clock ms when symptoms begin; null when healthy. */
  symptomsAt: number | null;
  /** Wall-clock ms when the cold resolves; null when healthy. */
  endsAt: number | null;
  /** Severity once symptoms start. */
  severity: ColdSeverity | null;
  /** Number of infectious sneeze exposures accumulated for this cold. */
  exposures: number;
  /** Player energy, 0..100. Reaching 0 makes the player pass out and fall. */
  energy: number;
  /** True while resting (voluntarily or forced by severe cold / pass-out). */
  resting: boolean;
  /** True while passed out from 0 energy until energy recovers. */
  passedOut: boolean;
  /** Wearing a face mask blocks incoming and outgoing sneeze droplets. */
  masked: boolean;
  /** Last time cold medicine was taken (wall-clock ms). */
  lastMedicineAt: number | null;
  /** Temporary symptom suppression expiry from medicine (wall-clock ms). */
  suppressedUntil: number | null;
  /** Cough drops in your pocket (specifically soothe coughing). */
  coughDrops: number;
  /** Temporary cough suppression expiry from a cough drop (wall-clock ms). */
  coughDropUntil: number | null;
  /** Cooling fever patches in your pocket. */
  feverPatches: number;
  /** Active fever patch expiry (wall-clock ms). */
  feverPatchUntil: number | null;
  /** Short post-recovery immunity window expiry (wall-clock ms). */
  immuneUntil: number | null;
  /** Result of a hospital check-up/flu test for the current illness. */
  diagnosed: boolean;
  /** Tissues in your pocket. */
  tissues: number;
  /** A tissue is in hand until this time (ms): your next sneeze is covered. */
  tissueUntil: number | null;
  /** Hydration boost expiry (wall-clock ms) from drinking water/tea/drinks. */
  hydratedUntil: number | null;
  /** Last time the player sneezed (wall-clock ms). */
  lastSneezeAt: number | null;
};

/** A healthy player with a starter kit: full energy, 2 cough drops, 2 fever
 * patches and 3 tissues. */
export const DEFAULT_COLD: ColdSave = {
  infectedAt: null,
  symptomsAt: null,
  endsAt: null,
  severity: null,
  exposures: 0,
  energy: 100,
  resting: false,
  passedOut: false,
  masked: false,
  lastMedicineAt: null,
  suppressedUntil: null,
  coughDrops: 2,
  coughDropUntil: null,
  feverPatches: 2,
  feverPatchUntil: null,
  immuneUntil: null,
  diagnosed: false,
  tissues: 3,
  tissueUntil: null,
  hydratedUntil: null,
  lastSneezeAt: null,
};

/** Share of NPCs with a cold in a given hour bucket (~8%, realistic seasonal rate). */
export const NPC_COLD_CHANCE = 0.08;
/** Share of sick NPCs whose illness is the flu (much rarer than a cold). */
export const FLU_SHARE_OF_SICK = 0.18;

/** Realistic droplet reach for a sneeze in meters (forward, uncovered). */
export const SNEEZE_MAX_DIST = 2.6;
/**
 * Whether a mounted NPC sneezes now. She must be sick and past her cooldown; a
 * dev-forced sneeze reaches from any distance, otherwise only within reach of
 * the player (an NPC farther away would sneeze unseen and unheard). Scalar
 * arguments, so the per-frame caller allocates nothing.
 */
export function npcSneezeDue(
  forced: boolean,
  sick: boolean,
  dist: number,
  now: number,
  readyAt: number,
): boolean {
  if (!sick || now < readyAt) return false;
  return forced || dist <= SNEEZE_MAX_DIST;
}

/** Height gap, in meters, past which an NPC is on another floor than the player. */
export const NPC_FLOOR_GAP = 1.5;

/**
 * Ground distance from an NPC to the player, or Infinity when they stand on
 * different floors (a sneeze doesn't carry through a ceiling).
 */
export function npcReachDist(dx: number, dy: number, dz: number): number {
  return Math.abs(dy) > NPC_FLOOR_GAP ? Infinity : Math.hypot(dx, dz);
}

/** A cold id for a talking NPC from her `npcKey` (venue and name), so
 * same-named NPCs in different venues don't share one infection. */
export function npcColdId(key: string): string {
  return `npc-${key}`;
}

/**
 * A stable cold id for a room-crowd figure, from her room, seed and look, so
 * her infection and healing survive the room unmounting and mounting again.
 */
export function crowdColdId(
  room: string,
  seed: number,
  lookParts: readonly string[],
): string {
  let h = 5381;
  for (const part of lookParts)
    for (let i = 0; i < part.length; i++)
      h = ((h << 5) + h + part.charCodeAt(i)) | 0;
  return `crowd-${room}-${seed}-${(h >>> 0).toString(36)}`;
}

/** Whether a sick NPC coughs instead of sneezing: ~30% of the time, ~45% with the flu. */
export function npcCoughsInstead(
  severity: ColdSeverity,
  roll: number,
): boolean {
  return roll < (severity === "flu" ? 0.45 : 0.3);
}

/** Seconds before an NPC may sneeze again: 25-44 s, spread by her seed. */
export function npcSneezeCooldown(seed: number): number {
  return 25 + (Math.abs(seed * 11) % 20);
}

/** Shorter droplet reach for an uncovered cough in meters. */
export const COUGH_MAX_DIST = 1.8;
/** Half-angle of the forward sneeze spray cone (35 deg each side = 70 deg cone). */
export const SNEEZE_HALF_ANGLE = (35 * Math.PI) / 180;
/** Peak infection chance face-to-face at point-blank range (unmasked). */
export const SNEEZE_PEAK_CHANCE = 0.65;
/** Peak infection chance for an uncovered cough at point-blank range. */
export const COUGH_PEAK_CHANCE = 0.4;
/** Indoor vs outdoor droplet transmission multipliers (1 when unknown). */
export const INDOOR_SPREAD_MULT = 1.35;
export const OUTDOOR_SPREAD_MULT = 0.8;
/** Share of droplets blocked by elbow vs tissue cover. */
export const ELBOW_BLOCK_CHANCE = 0.85;
export const TISSUE_BLOCK_CHANCE = 0.99;
/** Forward-reach multipliers for elbow and tissue cover (realistic reduction). */
export const ELBOW_RANGE_MULT = 0.45;
export const TISSUE_RANGE_MULT = 0.2;

/** How a sneezer covers up: not at all, with an elbow or with a tissue. */
export type CoverKind = "none" | "elbow" | "tissue";

/** Fraction of droplets that still escape a given cover method. */
export function coverLeakChance(kind: CoverKind): number {
  if (kind === "tissue") return 1 - TISSUE_BLOCK_CHANCE;
  if (kind === "elbow") return 1 - ELBOW_BLOCK_CHANCE;
  return 1;
}

/** Distance multiplier for a given cover method (cover cuts forward reach). */
export function coverRangeMult(kind: CoverKind): number {
  if (kind === "tissue") return TISSUE_RANGE_MULT;
  if (kind === "elbow") return ELBOW_RANGE_MULT;
  return 1;
}

/** Incubation window before symptoms appear (wall-clock ms: 1.5 to 3 minutes). */
export const INCUBATION_MIN_MS = 90_000;
export const INCUBATION_MAX_MS = 180_000;

/** Natural duration of a mild cold (resolves on its own), bad cold, and flu. */
export const MILD_COLD_MS = 480_000;
export const SEVERE_COLD_MS = 1_080_000;
export const FLU_MS = 1_500_000;

/** Chance a newly caught cold is severe rather than mild. */
export const SEVERE_COLD_CHANCE = 0.3;

/** Typical gap between sneezes while symptomatic (ms). */
export const SNEEZE_INTERVAL_MILD_MS = 42_000;
export const SNEEZE_INTERVAL_SEVERE_MS = 15_000;
export const SNEEZE_INTERVAL_FLU_MS = 11_000;

/** Care tuning: coins, cooldowns and durations (wall-clock ms), energy points
 * (0..100). Medicine eases severity, shortens the cold and suppresses
 * symptoms; packs are how many items one purchase adds, up to the max. */
export const MEDICINE_COST = 15;
export const MEDICINE_COOLDOWN_MS = 90_000;
export const MEDICINE_SUPPRESS_MS = 120_000;
export const MEDICINE_REDUCTION_MS = 240_000;
export const MEDICINE_ENERGY_BOOST = 20;

export const COUGH_DROP_COST = 5;
export const COUGH_DROP_PACK = 5;
export const COUGH_DROP_MAX = 10;
export const COUGH_DROP_MS = 90_000;
export const FEVER_PATCH_COST = 4;
export const FEVER_PATCH_PACK = 3;
export const FEVER_PATCH_MAX = 6;
export const FEVER_PATCH_MS = 180_000;
export const FLU_TEST_COST = 10;
export const IMMUNITY_MS = 300_000;

export const WATER_ENERGY_BOOST = 10;
export const WATER_HYDRATE_MS = 180_000;
export const WATER_REDUCTION_MS = 60_000;

/** Energy thresholds: a passed-out player wakes at WAKE_ENERGY; pace starts
 * slowing below SLOW_ENERGY_FROM, down to LOW_ENERGY_PACE at 0. */
export const WAKE_ENERGY = 40;
export const SLOW_ENERGY_FROM = 50;
export const LOW_ENERGY_PACE = 0.72;

// Energy change per second (points, 0..100 scale).
const HEALTHY_RECOVERY_PER_S = 1.2;
const MILD_DRAIN_PER_S = 0.55;
const SEVERE_DRAIN_PER_S = 1.8;
const FLU_DRAIN_PER_S = 2.6;
const MOVING_DRAIN_MULT = 1.35;
const HYDRATED_DRAIN_MULT = 0.65;
const REST_RECOVERY_PER_S = 3.2;
const BED_REST_RECOVERY_PER_S = 5.0;
// Extra cold-duration reduction while resting or hydrated, as extra seconds
// shaved off the cold's end per real second (on top of the 1 s it passes
// anyway), so resting ends it 3x as fast and a bed 4x.
const REST_HEAL_RATE = 2.0;
const BED_REST_HEAL_RATE = 3.0;
const HYDRATED_HEAL_RATE = 0.5;

// FNV-1a hash of `str` as a number in [0, 1): a stable per-NPC, per-hour roll.
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

const rngBuf = new Uint32Array(1);

type RandomSource = { getRandomValues: (arr: Uint32Array) => unknown };

function isRandomSource(v: unknown): v is RandomSource {
  return (
    typeof v === "object" &&
    v !== null &&
    "getRandomValues" in v &&
    typeof v.getRandomValues === "function"
  );
}

/** Uniform [0, 1) roll using Web Crypto when available so static security
 * checks stay clean; a fixed 0.5 when there is no crypto. */
export function coldRoll(): number {
  const c: unknown = Reflect.get(globalThis, "crypto");
  if (!isRandomSource(c)) return 0.5;
  c.getRandomValues(rngBuf);
  return rngBuf[0] / 4294967296;
}

/** Realistic NPC cold prevalence multiplier from hour of day (0..23) and rain. */
export function npcColdRateMultiplier(hourOfDay = 12, raining = false): number {
  const h = ((hourOfDay % 24) + 24) % 24;
  // Cooler night/early-morning hours bump rate slightly; sunny afternoon dips slightly.
  const timeMult = h >= 21 || h < 6 ? 1.25 : h >= 12 && h < 17 ? 0.85 : 1;
  return timeMult * (raining ? 1.3 : 1);
}

/** Deterministic check for whether an NPC has a cold in this hour bucket; the
 * chance is NPC_COLD_CHANCE times `rateMult`, capped at 0.6. */
export function npcHasCold(
  npcId: string,
  hourBucket: number,
  rateMult = 1,
): boolean {
  const chance = Math.max(0, Math.min(0.6, NPC_COLD_CHANCE * rateMult));
  return hashString(`cold:${npcId}:${hourBucket}`) < chance;
}

/** Deterministic severity for a sick NPC in this hour bucket (rare flu, severe, or mild). */
export function npcColdSeverity(
  npcId: string,
  hourBucket: number,
): ColdSeverity {
  const r = hashString(`cold-sev:${npcId}:${hourBucket}`);
  if (r < FLU_SHARE_OF_SICK) return "flu";
  return r < FLU_SHARE_OF_SICK + SEVERE_COLD_CHANCE ? "severe" : "mild";
}

/**
 * Chance (0..1) that a sneeze from `fromPos` facing `fromYaw` (0 faces +z) infects
 * someone at `toPos`. Masks on either person block droplets. Beyond max reach
 * (shorter when covered by elbow or tissue) or outside the 70-degree forward
 * cone, chance is 0. Falls off with distance and angle; closer than 5 cm the
 * angle is ignored. `indoor` scales it (undefined: neutral).
 */
export function sneezeInfectionChance(params: {
  fromPos: Vec2;
  fromYaw: number;
  toPos: Vec2;
  targetMasked: boolean;
  sneezerMasked: boolean;
  indoor?: boolean;
  coverKind?: CoverKind;
}): number {
  const {
    fromPos,
    fromYaw,
    toPos,
    targetMasked,
    sneezerMasked,
    indoor,
    coverKind = "none",
  } = params;
  if (targetMasked || sneezerMasked) return 0;
  const dx = toPos[0] - fromPos[0];
  const dz = toPos[1] - fromPos[1];
  const dist = Math.hypot(dx, dz);
  if (!Number.isFinite(dist) || !Number.isFinite(fromYaw)) return 0;
  const maxDist = SNEEZE_MAX_DIST * coverRangeMult(coverKind);
  if (dist > maxDist) return 0;
  const envMult =
    indoor === true
      ? INDOOR_SPREAD_MULT
      : indoor === false
        ? OUTDOOR_SPREAD_MULT
        : 1;
  const leak = coverLeakChance(coverKind);
  if (dist > 0.05) {
    const angle = Math.abs(turnBetween(fromYaw, yawTowards(fromPos, toPos)));
    if (angle > SNEEZE_HALF_ANGLE) return 0;
    const distFactor = Math.max(0, 1 - dist / maxDist);
    const angleFactor = Math.max(0, 1 - angle / SNEEZE_HALF_ANGLE);
    // Slightly gentler angle falloff than linear so near-face sneezes still hit.
    return Math.min(
      1,
      SNEEZE_PEAK_CHANCE * distFactor * Math.sqrt(angleFactor) * envMult * leak,
    );
  }
  return Math.min(1, SNEEZE_PEAK_CHANCE * envMult * leak);
}

/**
 * Chance (0..1) that a cough from `fromPos` facing `fromYaw` infects someone
 * at `toPos`. Shorter base reach (COUGH_MAX_DIST) and lower chance than a
 * sneeze; cover cuts reach further; masks block it.
 */
export function coughInfectionChance(params: {
  fromPos: Vec2;
  fromYaw: number;
  toPos: Vec2;
  targetMasked: boolean;
  sneezerMasked: boolean;
  indoor?: boolean;
  coverKind?: CoverKind;
}): number {
  const base = sneezeInfectionChance(params);
  if (base <= 0) return 0;
  const dist = Math.hypot(
    params.toPos[0] - params.fromPos[0],
    params.toPos[1] - params.fromPos[1],
  );
  const maxDist = COUGH_MAX_DIST * coverRangeMult(params.coverKind ?? "none");
  if (dist > maxDist) return 0;
  return base * (COUGH_PEAK_CHANCE / SNEEZE_PEAK_CHANCE);
}

/** Lingering aerosol cloud left by an uncovered, unmasked sneeze or cough:
 * centered at `pos` (x, z), live from `createdAt` to `expiresAt` (ms), reaching
 * `radius` m with `peakChance` when fresh and at its center. */
export type GermCloud = {
  pos: Vec2;
  createdAt: number;
  expiresAt: number;
  radius: number;
  peakChance: number;
  severity: ColdSeverity;
  source: "sneeze" | "cough";
  indoor: boolean;
  fromId?: string;
  /** Floor height it hangs over; absent on old clouds, which reach every floor. */
  y?: number;
};

/** Whether a cloud hangs over the floor at height `y` (a ceiling stops it). */
export const cloudOnFloor = (cloud: GermCloud, y: number): boolean =>
  cloud.y === undefined || Math.abs(cloud.y - y) <= NPC_FLOOR_GAP;

/** Lingering aerosol cloud lifetime (ms): indoors lasts much longer. */
export const GERM_CLOUD_INDOOR_MS = 45_000;
export const GERM_CLOUD_OUTDOOR_MS = 12_000;
/** Radius (m) of the lingering cloud left by an uncovered sneeze or cough. */
export const SNEEZE_CLOUD_RADIUS = 1.6;
export const COUGH_CLOUD_RADIUS = 1.1;
/** Peak per-check infection chance when walking into a fresh germ cloud. */
export const SNEEZE_CLOUD_PEAK_CHANCE = 0.22;
export const COUGH_CLOUD_PEAK_CHANCE = 0.12;
/** Forward offset (m) where the lingering cloud hangs in front of the person. */
export const SNEEZE_CLOUD_OFFSET_M = 1.0;
export const COUGH_CLOUD_OFFSET_M = 0.7;

/**
 * Creates a lingering germ cloud for an uncovered, unmasked sneeze or cough.
 * Returns null if the person is masked or covered their mouth/nose.
 */
export function createGermCloud(params: {
  fromPos: Vec2;
  fromYaw: number;
  now: number;
  severity: ColdSeverity;
  source: "sneeze" | "cough";
  indoor: boolean;
  sneezerMasked: boolean;
  coverKind?: CoverKind;
  fromId?: string;
  fromY?: number;
}): GermCloud | null {
  const {
    fromPos,
    fromYaw,
    now,
    severity,
    source,
    indoor,
    sneezerMasked,
    coverKind = "none",
    fromId,
    fromY,
  } = params;
  if (sneezerMasked || coverKind !== "none") return null;
  if (!Number.isFinite(fromYaw) || !Number.isFinite(now)) return null;
  const offset =
    source === "sneeze" ? SNEEZE_CLOUD_OFFSET_M : COUGH_CLOUD_OFFSET_M;
  const pos: Vec2 = [
    fromPos[0] + Math.sin(fromYaw) * offset,
    fromPos[1] + Math.cos(fromYaw) * offset,
  ];
  const duration = indoor ? GERM_CLOUD_INDOOR_MS : GERM_CLOUD_OUTDOOR_MS;
  return {
    pos,
    createdAt: now,
    expiresAt: now + duration,
    radius: source === "sneeze" ? SNEEZE_CLOUD_RADIUS : COUGH_CLOUD_RADIUS,
    peakChance:
      source === "sneeze" ? SNEEZE_CLOUD_PEAK_CHANCE : COUGH_CLOUD_PEAK_CHANCE,
    severity,
    source,
    indoor,
    ...(fromId === undefined ? {} : { fromId }),
    ...(fromY === undefined ? {} : { y: fromY }),
  };
}

/**
 * Chance (0..1) of catching germs when walking through a lingering cloud.
 * Decays linearly with both cloud age and distance from center.
 */
export function germCloudChance(
  cloud: GermCloud,
  toPos: Vec2,
  now: number,
  targetMasked: boolean,
  targetId?: string,
): number {
  if (targetMasked) return 0;
  if (targetId !== undefined && cloud.fromId === targetId) return 0;
  if (now < cloud.createdAt || now >= cloud.expiresAt) return 0;
  const life = cloud.expiresAt - cloud.createdAt;
  if (life <= 0 || cloud.radius <= 0) return 0;
  const dist = Math.hypot(toPos[0] - cloud.pos[0], toPos[1] - cloud.pos[1]);
  if (!Number.isFinite(dist) || dist > cloud.radius) return 0;
  const ageFactor = Math.max(0, 1 - (now - cloud.createdAt) / life);
  const distFactor = Math.max(0, 1 - dist / cloud.radius);
  const envMult = cloud.indoor ? INDOOR_SPREAD_MULT : OUTDOOR_SPREAD_MULT;
  return Math.min(1, cloud.peakChance * ageFactor * distFactor * envMult);
}

// scratch target for catchFromClouds, so a per-frame caller allocates nothing
const cloudTarget: [number, number] = [0, 0];

/**
 * Whether a healthy NPC at (x, y, z) catches a cold from the lingering clouds:
 * one roll per cloud in reach on her floor, stopping at the first catch. A
 * masked NPC, or one walking through her own cloud, never rolls.
 */
export function catchFromClouds(
  clouds: readonly GermCloud[],
  x: number,
  y: number,
  z: number,
  now: number,
  masked: boolean,
  id: string,
  roll: () => number,
): boolean {
  if (masked) return false;
  cloudTarget[0] = x;
  cloudTarget[1] = z;
  for (const cloud of clouds) {
    if (!cloudOnFloor(cloud, y)) continue;
    const chance = germCloudChance(cloud, cloudTarget, now, false, id);
    if (chance > 0 && roll() < chance) return true;
  }
  return false;
}

/** Drops expired germ clouds (mutates nothing). */
export function pruneGermClouds(
  clouds: readonly GermCloud[],
  now: number,
): GermCloud[] {
  return clouds.filter((c) => now >= c.createdAt && now < c.expiresAt);
}

/** Current stage of the player's cold at wall-clock time `now`. */
export function coldStage(cold: ColdSave, now: number): ColdStage {
  if (
    cold.infectedAt === null ||
    cold.symptomsAt === null ||
    cold.endsAt === null
  )
    return "healthy";
  if (now >= cold.endsAt) return "healthy";
  if (now < cold.symptomsAt) return "incubating";
  return cold.severity ?? "mild";
}

/** Whether symptoms have begun (mild, severe or flu), not just incubating. */
export function isSick(cold: ColdSave, now: number): boolean {
  const stage = coldStage(cold, now);
  return stage === "mild" || stage === "severe" || stage === "flu";
}

/** Where in the symptomatic stretch: "none" when not sick. */
export type SymptomPhase = "none" | "onset" | "peak" | "tapering";

/** Gradual symptom arc: onset (first 20%), peak (middle 60%), tapering (last 20%). */
export function symptomPhase(cold: ColdSave, now: number): SymptomPhase {
  if (!isSick(cold, now) || cold.symptomsAt === null || cold.endsAt === null)
    return "none";
  const span = Math.max(1, cold.endsAt - cold.symptomsAt);
  const progress = Math.max(0, Math.min(1, (now - cold.symptomsAt) / span));
  if (progress < 0.2) return "onset";
  if (progress > 0.8) return "tapering";
  return "peak";
}

/** True while a cough drop is soothing your throat. */
export function coughSuppressed(cold: ColdSave, now: number): boolean {
  return cold.coughDropUntil !== null && cold.coughDropUntil > now;
}

/** True while a cooling fever patch is reducing fever. */
export function feverPatchActive(cold: ColdSave, now: number): boolean {
  return cold.feverPatchUntil !== null && cold.feverPatchUntil > now;
}

/**
 * Probability that an active cough drop suppresses a cough right now: 0 with no
 * drop, otherwise between 0.25 and 0.9. Higher severity and fever make coughs
 * harder to hold back.
 */
export function coughSuppressChance(cold: ColdSave, now: number): number {
  if (!coughSuppressed(cold, now)) return 0;
  const stage = coldStage(cold, now);
  const base = stage === "flu" ? 0.45 : stage === "severe" ? 0.65 : 0.85;
  const feverPenalty = feverLevel(cold, now) * 0.1;
  return Math.max(0.25, Math.min(0.9, base - feverPenalty));
}

/** Whether a cough drop blocks this specific cough roll. */
export function coughBlockedByDrop(
  cold: ColdSave,
  now: number,
  roll: number,
): boolean {
  const chance = coughSuppressChance(cold, now);
  return chance > 0 && roll < chance;
}

/** True during the short post-recovery immunity window. */
export function isImmune(cold: ColdSave, now: number): boolean {
  return cold.immuneUntil !== null && cold.immuneUntil > now;
}

/** True while cold medicine is temporarily suppressing symptoms. */
export function symptomsSuppressed(cold: ColdSave, now: number): boolean {
  return cold.suppressedUntil !== null && cold.suppressedUntil > now;
}

/** Whether she cannot get up: passed out, or resting with the flu below
 * WAKE_ENERGY. */
export function isForcedDown(cold: ColdSave, now: number): boolean {
  return (
    cold.passedOut ||
    (cold.resting &&
      coldStage(cold, now) === "flu" &&
      cold.energy < WAKE_ENERGY)
  );
}

/** Continuous fever intensity (0..1). Higher when sicker, at peak phase, and exhausted. */
export function feverLevel(cold: ColdSave, now: number): number {
  if (symptomsSuppressed(cold, now)) return 0;
  const stage = coldStage(cold, now);
  if (stage !== "mild" && stage !== "severe" && stage !== "flu") return 0;
  const base = stage === "flu" ? 0.68 : stage === "severe" ? 0.34 : 0.08;
  const fatigue = (1 - Math.max(0, Math.min(100, cold.energy)) / 100) * 0.28;
  const phase = symptomPhase(cold, now);
  const phaseMult = phase === "onset" ? 0.72 : phase === "tapering" ? 0.55 : 1;
  const patchMult = feverPatchActive(cold, now) ? 0.45 : 1;
  return Math.max(0, Math.min(1, (base + fatigue) * phaseMult * patchMult));
}

/** Approximate body temperature in degrees Fahrenheit derived from feverLevel (98.6..104.2°F). */
export function feverTempF(cold: ColdSave, now: number): number {
  return Math.round((98.6 + feverLevel(cold, now) * 5.6) * 10) / 10;
}

/** Walk-speed multiplier from cold/energy (1 when healthy and rested). */
export function coldPaceMultiplier(cold: ColdSave, now: number): number {
  const stage = coldStage(cold, now);
  let mult = 1;
  if (cold.energy < SLOW_ENERGY_FROM) {
    const t = 1 - Math.max(0, cold.energy) / SLOW_ENERGY_FROM;
    mult *= 1 - (1 - LOW_ENERGY_PACE) * t;
  }
  if (stage === "mild") mult *= 0.92;
  else if (stage === "severe") mult *= 0.8;
  else if (stage === "flu") mult *= 0.68;
  const fever = feverLevel(cold, now);
  if (fever > 0) mult *= 1 - fever * 0.14;
  return mult;
}

/** How much sooner (ms) symptoms start per repeated exposure while incubating. */
export const REPEAT_EXPOSURE_FASTER_MS = 35_000;

/**
 * Exposes the player to a sneeze of `sourceSeverity`.
 * - Masked players are protected.
 * - Healthy players catch the same severity as the sneezer.
 * - Repeated exposures while incubating/sick escalate mild -> severe and
 *   shorten incubation so symptoms hit sooner.
 */
export function exposeToCold(
  cold: ColdSave,
  now: number,
  incubationRoll = 0.5,
  sourceSeverity: ColdSeverity = "mild",
): ColdSave {
  if (cold.masked || isImmune(cold, now)) return cold;
  const stage = coldStage(cold, now);
  if (stage === "healthy") {
    const inc =
      INCUBATION_MIN_MS +
      Math.max(0, Math.min(1, incubationRoll)) *
        (INCUBATION_MAX_MS - INCUBATION_MIN_MS);
    const duration =
      sourceSeverity === "flu"
        ? FLU_MS
        : sourceSeverity === "severe"
          ? SEVERE_COLD_MS
          : MILD_COLD_MS;
    const symptomsAt = now + inc;
    return {
      ...cold,
      infectedAt: now,
      symptomsAt,
      endsAt: symptomsAt + duration,
      severity: sourceSeverity,
      exposures: 1,
      lastSneezeAt: null,
    };
  }
  const exposures = cold.exposures + 1;
  const severity: ColdSeverity =
    sourceSeverity === "flu" || cold.severity === "flu"
      ? "flu"
      : sourceSeverity === "severe" ||
          cold.severity === "severe" ||
          exposures >= 2
        ? "severe"
        : "mild";
  const symptomsAt =
    stage === "incubating" && cold.symptomsAt !== null
      ? Math.max(now + 10_000, cold.symptomsAt - REPEAT_EXPOSURE_FASTER_MS)
      : cold.symptomsAt;
  const minEnd =
    (symptomsAt ?? now) +
    (severity === "flu"
      ? FLU_MS
      : severity === "severe"
        ? SEVERE_COLD_MS
        : MILD_COLD_MS);
  const endsAt = cold.endsAt !== null ? Math.max(cold.endsAt, minEnd) : minEnd;
  return {
    ...cold,
    severity,
    exposures,
    symptomsAt,
    endsAt,
  };
}

/** Immediately starts a cold (for debug/testing). */
export function startColdNow(
  cold: ColdSave,
  now: number,
  severity: ColdSeverity = "mild",
): ColdSave {
  const duration =
    severity === "flu"
      ? FLU_MS
      : severity === "severe"
        ? SEVERE_COLD_MS
        : MILD_COLD_MS;
  return {
    ...cold,
    infectedAt: now - INCUBATION_MIN_MS,
    symptomsAt: now,
    endsAt: now + duration,
    severity,
    lastSneezeAt: null,
  };
}

/** Whether the player should sneeze right now based on severity and timing. */
export function shouldSneeze(
  cold: ColdSave,
  now: number,
  random: () => number,
): boolean {
  const stage = coldStage(cold, now);
  if (stage !== "mild" && stage !== "severe" && stage !== "flu") return false;
  if (cold.passedOut || symptomsSuppressed(cold, now)) return false;
  const base =
    stage === "flu"
      ? SNEEZE_INTERVAL_FLU_MS
      : stage === "severe"
        ? SNEEZE_INTERVAL_SEVERE_MS
        : SNEEZE_INTERVAL_MILD_MS;
  const phase = symptomPhase(cold, now);
  const fever = feverLevel(cold, now);
  const phaseScale = phase === "onset" ? 1.4 : phase === "tapering" ? 1.7 : 1;
  const scaled = (base * phaseScale) / (1 + fever * 0.45);
  const last = cold.lastSneezeAt ?? cold.symptomsAt ?? now;
  const elapsed = now - last;
  if (elapsed < scaled * 0.55) return false;
  // Smoothly climb toward guaranteed sneeze past 1.4x the scaled interval.
  if (elapsed >= scaled * 1.4) return true;
  const p = (elapsed - scaled * 0.55) / (scaled * 0.85);
  return random() < p * 0.35;
}

export function markSneezed(cold: ColdSave, now: number): ColdSave {
  const stage = coldStage(cold, now);
  return {
    ...cold,
    tissueUntil: null,
    lastSneezeAt: now,
    energy: Math.max(
      0,
      cold.energy - (stage === "flu" ? 4 : stage === "severe" ? 3 : 1),
    ),
  };
}

export type ColdEvent =
  "symptoms" | "passed-out" | "forced-rest" | "recovered" | "woke-up" | null;

/** Advances cold progression, energy, resting recovery, and hydration. */
export function stepCold(
  cold: ColdSave,
  now: number,
  dtSeconds: number,
  opts: { moving: boolean; inBed: boolean },
): { cold: ColdSave; event: ColdEvent } {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0)
    return { cold, event: null };
  const dt = Math.min(dtSeconds, 5);
  let next = cold;
  let event: ColdEvent = null;

  const prevStage = coldStage(cold, now - dt * 1000);
  let stage = coldStage(cold, now);

  // Clear expired cold metadata once resolved.
  if (cold.infectedAt !== null && stage === "healthy") {
    next = {
      ...next,
      infectedAt: null,
      symptomsAt: null,
      endsAt: null,
      severity: null,
      exposures: 0,
      diagnosed: false,
      immuneUntil: now + IMMUNITY_MS,
      lastSneezeAt: null,
    };
    event = "recovered";
  } else if (
    prevStage === "incubating" &&
    (stage === "mild" || stage === "severe" || stage === "flu")
  ) {
    event = "symptoms";
  }

  // Accelerate cold/flu recovery when resting or hydrated.
  if (
    (stage === "mild" || stage === "severe" || stage === "flu") &&
    next.endsAt !== null
  ) {
    let extraRate = 0;
    if (next.resting)
      extraRate += opts.inBed ? BED_REST_HEAL_RATE : REST_HEAL_RATE;
    if (next.hydratedUntil !== null && next.hydratedUntil > now)
      extraRate += HYDRATED_HEAL_RATE;
    if (extraRate > 0) {
      const endsAt = next.endsAt - dt * 1000 * extraRate;
      if (endsAt <= now) {
        next = {
          ...next,
          infectedAt: null,
          symptomsAt: null,
          endsAt: null,
          severity: null,
          exposures: 0,
          diagnosed: false,
          immuneUntil: now + IMMUNITY_MS,
          lastSneezeAt: null,
        };
        stage = "healthy";
        event = "recovered";
      } else {
        next = { ...next, endsAt };
      }
    }
  }

  // Energy dynamics.
  let energy = next.energy;
  if (next.resting || next.passedOut) {
    const rate = opts.inBed ? BED_REST_RECOVERY_PER_S : REST_RECOVERY_PER_S;
    energy = Math.min(100, energy + rate * dt);
  } else if (stage === "flu") {
    const hydrated = next.hydratedUntil !== null && next.hydratedUntil > now;
    const drain =
      FLU_DRAIN_PER_S *
      (opts.moving ? MOVING_DRAIN_MULT : 1) *
      (hydrated ? HYDRATED_DRAIN_MULT : 1);
    energy = Math.max(0, energy - drain * dt);
  } else if (stage === "severe") {
    const hydrated = next.hydratedUntil !== null && next.hydratedUntil > now;
    const drain =
      SEVERE_DRAIN_PER_S *
      (opts.moving ? MOVING_DRAIN_MULT : 1) *
      (hydrated ? HYDRATED_DRAIN_MULT : 1);
    energy = Math.max(0, energy - drain * dt);
  } else if (stage === "mild") {
    const hydrated = next.hydratedUntil !== null && next.hydratedUntil > now;
    const drain =
      MILD_DRAIN_PER_S *
      (opts.moving ? MOVING_DRAIN_MULT : 1) *
      (hydrated ? HYDRATED_DRAIN_MULT : 1);
    energy = Math.max(0, energy - drain * dt);
  } else {
    energy = Math.min(100, energy + HEALTHY_RECOVERY_PER_S * dt);
  }

  let { resting, passedOut } = next;
  // Only the flu can make you pass out at 0 energy; colds leave you exhausted.
  if (!passedOut && stage === "flu" && energy <= 0) {
    passedOut = true;
    resting = true;
    event = "passed-out";
  } else if (passedOut && energy >= WAKE_ENERGY) {
    passedOut = false;
    resting = false;
    event = "woke-up";
  }

  if (
    energy !== next.energy ||
    resting !== next.resting ||
    passedOut !== next.passedOut
  ) {
    next = { ...next, energy, resting, passedOut };
  }

  return { cold: next, event };
}

/** Takes cold medicine (costs coins): eases flu->severe and severe->mild,
 * shortens the cold, boosts energy and suppresses symptoms for a while. Null
 * when not sick, on cooldown or too poor. */
export function takeMedicine(
  cold: ColdSave,
  now: number,
  coins: number,
): { cold: ColdSave; coins: number } | null {
  if (!isSick(cold, now)) return null;
  if (
    cold.lastMedicineAt !== null &&
    now - cold.lastMedicineAt < MEDICINE_COOLDOWN_MS
  )
    return null;
  const left = spend(coins, MEDICINE_COST);
  if (left === null) return null;
  const endsAt =
    cold.endsAt !== null
      ? Math.max(now + 15_000, cold.endsAt - MEDICINE_REDUCTION_MS)
      : null;
  return {
    coins: left,
    cold: {
      ...cold,
      severity:
        cold.severity === "flu"
          ? "severe"
          : cold.severity === "severe"
            ? "mild"
            : cold.severity,
      endsAt,
      energy: Math.min(100, cold.energy + MEDICINE_ENERGY_BOOST),
      lastMedicineAt: now,
      suppressedUntil: now + MEDICINE_SUPPRESS_MS,
      passedOut: false,
    },
  };
}

/** Drinking water/tea/drinks helps hydration, boosts energy, and speeds healing slightly. */
export function drinkForCold(cold: ColdSave, now: number): ColdSave {
  // Water only speeds healing and boosts energy once per hydration window.
  if (cold.hydratedUntil !== null && cold.hydratedUntil > now) return cold;
  const hydratedUntil = now + WATER_HYDRATE_MS;
  const endsAt =
    isSick(cold, now) && cold.endsAt !== null
      ? Math.max(now + 5_000, cold.endsAt - WATER_REDUCTION_MS)
      : cold.endsAt;
  return {
    ...cold,
    hydratedUntil,
    endsAt,
    energy: Math.min(100, cold.energy + WATER_ENERGY_BOOST),
  };
}

/** Tissue purchase: coins per pack, items per pack and the pocket limit. */
export const TISSUE_COST = 2;
export const TISSUE_PACK = 5;
export const TISSUE_MAX = 10;
/** How long a tissue in hand stays ready for a sneeze (ms). */
export const TISSUE_READY_MS = 60_000;
/** Share of sick NPCs who sneeze into a tissue or elbow (nothing spreads). */
export const NPC_COVER_CHANCE = 0.25;

/** True while a tissue is in hand, so the next sneeze is covered. */
export function tissueReady(cold: ColdSave, now: number): boolean {
  return cold.tissueUntil !== null && cold.tissueUntil > now;
}

/** Whether a sick NPC covers this sneeze (tissue or elbow), given a 0..1 roll. */
export function npcCoversSneeze(roll: number): boolean {
  return roll < NPC_COVER_CHANCE;
}

/** Takes a tissue out and holds it ready; also wipes the nose. Null with none left. */
export function grabTissue(cold: ColdSave, now: number): ColdSave | null {
  if (cold.tissues < 1 || tissueReady(cold, now)) return null;
  return {
    ...cold,
    tissues: cold.tissues - 1,
    tissueUntil: now + TISSUE_READY_MS,
  };
}

/** Buys a pack of tissues (capped); null when broke or already full. */
export function buyTissues(
  cold: ColdSave,
  coins: number,
): { cold: ColdSave; coins: number } | null {
  if (cold.tissues >= TISSUE_MAX) return null;
  const left = spend(coins, TISSUE_COST);
  if (left === null) return null;
  return {
    cold: {
      ...cold,
      tissues: Math.min(TISSUE_MAX, cold.tissues + TISSUE_PACK),
    },
    coins: left,
  };
}

/** Takes a cough drop: soothes throat, suppresses coughing, slight energy boost. */
export function takeCoughDrop(cold: ColdSave, now: number): ColdSave | null {
  if (cold.coughDrops < 1 || coughSuppressed(cold, now)) return null;
  return {
    ...cold,
    coughDrops: cold.coughDrops - 1,
    coughDropUntil: now + COUGH_DROP_MS,
    energy: Math.min(100, cold.energy + 5),
  };
}

/** Buys a pack of cough drops (capped); null when broke or full. */
export function buyCoughDrops(
  cold: ColdSave,
  coins: number,
): { cold: ColdSave; coins: number } | null {
  if (cold.coughDrops >= COUGH_DROP_MAX) return null;
  const left = spend(coins, COUGH_DROP_COST);
  if (left === null) return null;
  return {
    cold: {
      ...cold,
      coughDrops: Math.min(COUGH_DROP_MAX, cold.coughDrops + COUGH_DROP_PACK),
    },
    coins: left,
  };
}

/** Applies a cooling fever patch to bring down fever for a few minutes. */
export function applyFeverPatch(cold: ColdSave, now: number): ColdSave | null {
  if (cold.feverPatches < 1 || feverPatchActive(cold, now)) return null;
  return {
    ...cold,
    feverPatches: cold.feverPatches - 1,
    feverPatchUntil: now + FEVER_PATCH_MS,
  };
}

/** Buys a pack of fever patches (capped); null when broke or full. */
export function buyFeverPatches(
  cold: ColdSave,
  coins: number,
): { cold: ColdSave; coins: number } | null {
  if (cold.feverPatches >= FEVER_PATCH_MAX) return null;
  const left = spend(coins, FEVER_PATCH_COST);
  if (left === null) return null;
  return {
    cold: {
      ...cold,
      feverPatches: Math.min(
        FEVER_PATCH_MAX,
        cold.feverPatches + FEVER_PATCH_PACK,
      ),
    },
    coins: left,
  };
}

/** Hospital check-up / flu test: reveals exact severity (cold vs. flu). */
export function runFluTest(
  cold: ColdSave,
  now: number,
  coins: number,
): { cold: ColdSave; coins: number; result: ColdStage } | null {
  const left = spend(coins, FLU_TEST_COST);
  if (left === null) return null;
  const result = coldStage(cold, now);
  return {
    cold: { ...cold, diagnosed: true },
    coins: left,
    result,
  };
}

/** How strongly healthy NPCs avoid you and hurry/run away based on visible sickness. */
export function sickAvoidance(
  cold: ColdSave,
  now: number,
): { radius: number; speedMult: number; run: boolean } {
  if (cold.masked || symptomsSuppressed(cold, now)) {
    return { radius: 0, speedMult: 1, run: false };
  }
  const stage = coldStage(cold, now);
  if (stage === "flu") return { radius: 5.5, speedMult: 2.6, run: true };
  if (stage === "severe") return { radius: 3.0, speedMult: 1.55, run: false };
  if (stage === "mild") return { radius: 1.8, speedMult: 1.25, run: false };
  return { radius: 0, speedMult: 1, run: false };
}

/** Handwritten NPC reactions when they notice you looking visibly sick. */
export const NPC_VISIBLE_SICK_LINES: readonly string[] = [
  "Whoa, you don't look so good—are you okay?",
  "Yikes, maybe go lie down and drink some water.",
  "You look rough! Don't get too close, please.",
  "Hey, grab a tissue or a mask, okay?",
  "Ooh, hope that's not the flu...",
  "Step back a bit, I can't afford to get sick.",
  "You look feverish! Hospital's right over there.",
  "Rough day? Get some rest before you drop.",
  "Bless you—seriously, take care of yourself.",
  "Maybe stay home if you're feeling like that!",
];

/** Puts the face mask on or takes it off. */
export function toggleMask(cold: ColdSave): ColdSave {
  return { ...cold, masked: !cold.masked };
}

/** Starts or stops resting; she cannot stop while forced down. */
export function setResting(
  cold: ColdSave,
  resting: boolean,
  now: number,
): ColdSave {
  if (!resting && isForcedDown(cold, now)) return cold;
  return { ...cold, resting };
}

/** The short status label for the HUD. */
export function coldLabel(cold: ColdSave, now: number): string {
  const stage = coldStage(cold, now);
  if (cold.passedOut) return "Passed out";
  if (stage === "flu") return cold.resting ? "Resting (flu)" : "Flu";
  if (stage === "severe")
    return cold.resting ? "Resting (bad cold)" : "Bad cold";
  if (stage === "mild")
    return cold.resting ? "Resting (mild cold)" : "Mild cold";
  return "Feeling well";
}

/** How an NPC reacts to being sneezed on. */
export type NpcAnger = "none" | "annoyed" | "hit";

/**
 * Realistic chance an NPC gets annoyed or hits you after being sneezed on,
 * rising sharply when point-blank or repeated.
 */
export function npcAngerReaction(
  distance: number,
  timesSneezedOn: number,
  roll: number,
): NpcAnger {
  const close = distance <= 1.1;
  const hitChance =
    timesSneezedOn >= 3
      ? 0.75
      : timesSneezedOn === 2
        ? close
          ? 0.55
          : 0.3
        : close
          ? 0.28
          : 0.06;
  const annoyChance = Math.min(1, hitChance + (close ? 0.5 : 0.35));
  if (roll < hitChance) return "hit";
  if (roll < annoyChance) return "annoyed";
  return "none";
}

/** Handwritten NPC lines for being sneezed on. */
export const SNEEZE_ANNOYED_LINES: readonly string[] = [
  "Whoa! Cover your mouth!",
  "Seriously? Right at me?",
  "Hey, watch where you sneeze!",
  "Ew, turn away next time!",
  "Do you mind? Use your elbow!",
  "Bless you, I guess... gross.",
  "Not cool, step back!",
  "Come on, man, mask up!",
  "Did you just sneeze near my face?",
  "Keep your germs to yourself!",
  "Yuck, grab a tissue!",
  "Thanks, now I'm definitely washing my face.",
];

export const SNEEZE_HIT_LINES: readonly string[] = [
  "Are you kidding me?! Get out of my face!",
  "That's it—back off!",
  "Sneeze on me again, see what happens!",
  "Disgusting! Move!",
  "You really just did that?!",
  "Don't ever sneeze on me again!",
  "Oh, no you didn't!",
  "Get away from me right now!",
  "I told you to back up!",
  "Learn some manners!",
];

/** The line a 0..1 roll picks for an annoyed or hit reaction. */
export function pickSneezeLine(kind: "annoyed" | "hit", roll: number): string {
  const list = kind === "hit" ? SNEEZE_HIT_LINES : SNEEZE_ANNOYED_LINES;
  const idx = Math.min(
    list.length - 1,
    Math.max(0, Math.floor(roll * list.length)),
  );
  return list[idx] ?? list[0];
}

/** Chance a cough escalates into a brief double-cough fit (higher with severe/flu/fever). */
export function shouldDoubleCough(
  cold: ColdSave,
  now: number,
  roll: number,
): boolean {
  const stage = coldStage(cold, now);
  if (stage !== "mild" && stage !== "severe" && stage !== "flu") return false;
  const base = stage === "flu" ? 0.55 : stage === "severe" ? 0.35 : 0.12;
  return roll < Math.min(0.85, base + feverLevel(cold, now) * 0.25);
}

/**
 * Small chance symptoms rebound briefly when medicine wears off if the player
 * kept moving instead of resting.
 */
export function shouldReboundAfterMedicine(
  cold: ColdSave,
  prevNow: number,
  now: number,
  roll: number,
): boolean {
  if (cold.suppressedUntil === null) return false;
  const justExpired =
    cold.suppressedUntil > prevNow && cold.suppressedUntil <= now;
  if (!justExpired || cold.resting || !isSick(cold, now)) return false;
  const stage = coldStage(cold, now);
  const chance = stage === "flu" ? 0.45 : stage === "severe" ? 0.3 : 0.15;
  return roll < chance;
}

/** Probability of a brief shiver/chill tick when running a noticeable fever. */
export function shouldShiver(
  cold: ColdSave,
  now: number,
  roll: number,
): boolean {
  const temp = feverTempF(cold, now);
  if (temp < 100.8) return false;
  const chance = Math.min(0.5, ((temp - 100.8) / 3.4) * 0.45 + 0.08);
  return roll < chance;
}

/** Chance (~18%) that an NPC already wears a mask, for npcWearsMask. */
export const NPC_SELF_MASK_CHANCE = 0.18;

/** Deterministic: whether this NPC wears a mask in this hour bucket. */
export function npcWearsMask(npcId: string, hourBucket: number): boolean {
  return hashString(`mask:${npcId}:${hourBucket}`) < NPC_SELF_MASK_CHANCE;
}

/** Chance of picking up germs from touching a recently contaminated shared
 * surface; falls linearly to 0 at 180 s, and is 0 for a bad time. */
export function surfaceExposureChance(
  secondsSinceContamination: number,
  sourceSeverity: ColdSeverity,
): number {
  if (
    !Number.isFinite(secondsSinceContamination) ||
    secondsSinceContamination < 0 ||
    secondsSinceContamination > 180
  )
    return 0;
  const decay = Math.max(0, 1 - secondsSinceContamination / 180);
  const peak =
    sourceSeverity === "flu" ? 0.28 : sourceSeverity === "severe" ? 0.2 : 0.1;
  return peak * decay;
}

/** Occasional stumble while walking around with a bad cold or the flu. */
export function shouldStumble(
  cold: ColdSave,
  now: number,
  moving: boolean,
  roll: number,
): boolean {
  if (!moving || cold.resting || cold.passedOut) return false;
  const stage = coldStage(cold, now);
  if (stage === "flu") return roll < 0.18;
  if (stage === "severe") return roll < 0.08;
  return false;
}

/** Dizzy body sway angle (radians): drunk-like wobble, stronger with higher
 * fever, for the flu (and a bad cold while moving). */
export function coldSway(
  cold: ColdSave,
  now: number,
  moving: boolean,
  seconds: number,
): number {
  const stage = coldStage(cold, now);
  const fever = feverLevel(cold, now);
  if (stage === "flu") {
    const amp = (moving ? 0.1 : 0.045) + fever * (moving ? 0.09 : 0.055);
    return amp * Math.sin(seconds * (2.6 + fever * 1.1));
  }
  if (stage === "severe" && moving) {
    return (0.03 + fever * 0.045) * Math.sin(seconds * (2.2 + fever * 0.6));
  }
  return 0;
}

/** Droopy/tired eyelids from being sick, fever, or low energy (0..0.78). */
export function coldHeavyLid(cold: ColdSave, now: number): number {
  const stage = symptomsSuppressed(cold, now)
    ? "healthy"
    : coldStage(cold, now);
  const fever = feverLevel(cold, now);
  let lid =
    stage === "flu"
      ? 0.46 + fever * 0.2
      : stage === "severe"
        ? 0.34 + fever * 0.14
        : stage === "mild"
          ? 0.2 + fever * 0.1
          : 0;
  if (cold.energy < 40) lid += ((40 - Math.max(0, cold.energy)) / 40) * 0.14;
  return Math.min(0.78, lid);
}

/** Red/watery eye intensity from a cold, flu, or fever (0..1). Works for all ages. */
export function coldRedEyes(cold: ColdSave, now: number): number {
  if (symptomsSuppressed(cold, now)) return 0;
  const stage = coldStage(cold, now);
  const fever = feverLevel(cold, now);
  const base =
    stage === "flu"
      ? 0.78
      : stage === "severe"
        ? 0.58
        : stage === "mild"
          ? 0.32
          : 0;
  return Math.min(1, base + fever * 0.22);
}

// A finite number, else null (for saved timestamps).
function finiteOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** A cold read from storage: bad fields reset to the defaults, counts and
 * energy clamped to their limits. */
export function validateCold(value: unknown): ColdSave {
  if (!isRecord(value)) return DEFAULT_COLD;
  const severity =
    value.severity === "mild" ||
    value.severity === "severe" ||
    value.severity === "flu"
      ? value.severity
      : null;
  const energy =
    typeof value.energy === "number" && Number.isFinite(value.energy)
      ? Math.max(0, Math.min(100, value.energy))
      : DEFAULT_COLD.energy;
  const exposures =
    typeof value.exposures === "number" &&
    Number.isFinite(value.exposures) &&
    value.exposures >= 0
      ? Math.floor(value.exposures)
      : 0;
  return {
    infectedAt: finiteOrNull(value.infectedAt),
    symptomsAt: finiteOrNull(value.symptomsAt),
    endsAt: finiteOrNull(value.endsAt),
    severity,
    exposures,
    energy,
    resting: value.resting === true,
    passedOut: value.passedOut === true,
    masked: value.masked === true,
    lastMedicineAt: finiteOrNull(value.lastMedicineAt),
    suppressedUntil: finiteOrNull(value.suppressedUntil),
    coughDrops:
      typeof value.coughDrops === "number" &&
      Number.isFinite(value.coughDrops) &&
      value.coughDrops >= 0
        ? Math.min(COUGH_DROP_MAX, Math.floor(value.coughDrops))
        : DEFAULT_COLD.coughDrops,
    coughDropUntil: finiteOrNull(value.coughDropUntil),
    feverPatches:
      typeof value.feverPatches === "number" &&
      Number.isFinite(value.feverPatches) &&
      value.feverPatches >= 0
        ? Math.min(FEVER_PATCH_MAX, Math.floor(value.feverPatches))
        : DEFAULT_COLD.feverPatches,
    feverPatchUntil: finiteOrNull(value.feverPatchUntil),
    immuneUntil: finiteOrNull(value.immuneUntil),
    diagnosed: value.diagnosed === true,
    tissues:
      typeof value.tissues === "number" &&
      Number.isFinite(value.tissues) &&
      value.tissues >= 0
        ? Math.min(TISSUE_MAX, Math.floor(value.tissues))
        : DEFAULT_COLD.tissues,
    tissueUntil: finiteOrNull(value.tissueUntil),
    hydratedUntil: finiteOrNull(value.hydratedUntil),
    lastSneezeAt: finiteOrNull(value.lastSneezeAt),
  };
}

/** Drops only the post-recovery immunity window; symptoms and supplies stay untouched. */
export function clearImmunity(cold: ColdSave): ColdSave {
  return { ...cold, immuneUntil: null };
}
