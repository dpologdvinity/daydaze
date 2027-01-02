// Metal detecting and buried city treasures: a free obtainable detector tool,
// deterministic daily rotation of reachable beach and park dig sites, non-audio
// proximity bands and compass bearings, a short 3-probe skill-based dig, per-site
// cooldowns, and profile-safe journal merging. Pure; no React or three.js.
import type { Vec2 } from "../core/walk.ts";
import { isRecord } from "../core/typed.ts";

/** Four treasure categories kept in the player's detecting journal. */
export type TreasureCategory = "coin" | "trinket" | "jewelry" | "artifact";
/** Outdoor terrain type for dig sites and treasure affinity. */
export type DigTerrain = "beach" | "park";
/** Environmental condition modifier for daily treasure selection. */
export type DigCondition = "any" | "clear" | "rain" | "night";
/** Non-audio accessible proximity signal strength band. */
export type SignalBand = "none" | "faint" | "warm" | "strong" | "target";
/** Compass bearing from the player to the nearest active buried site. */
export type SignalBearing =
  "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW" | "HERE" | null;

/** One buried treasure in the fixed catalog. Saved IDs must never change. */
export type Treasure = {
  readonly id: TreasureId;
  readonly title: string;
  readonly category: TreasureCategory;
  readonly terrain: DigTerrain;
  readonly condition: DigCondition;
};

/** Fixed catalog of 16 distinct buried treasures (4 per category). */
export const TREASURES = [
  {
    id: "brass-trolley-token",
    title: "Brass trolley token",
    category: "coin",
    terrain: "park",
    condition: "any",
  },
  {
    id: "harbor-half-dollar",
    title: "Harbor half-dollar",
    category: "coin",
    terrain: "beach",
    condition: "any",
  },
  {
    id: "silver-sun-coin",
    title: "Silver sun coin",
    category: "coin",
    terrain: "beach",
    condition: "clear",
  },
  {
    id: "ancient-trade-coin",
    title: "Ancient trade coin",
    category: "coin",
    terrain: "park",
    condition: "rain",
  },
  {
    id: "sea-glass-locket",
    title: "Sea-glass locket charm",
    category: "trinket",
    terrain: "beach",
    condition: "any",
  },
  {
    id: "carved-brass-compass",
    title: "Carved brass compass",
    category: "trinket",
    terrain: "beach",
    condition: "rain",
  },
  {
    id: "vintage-fountain-nib",
    title: "Vintage fountain nib",
    category: "trinket",
    terrain: "park",
    condition: "any",
  },
  {
    id: "garden-crest-badge",
    title: "Garden crest badge",
    category: "trinket",
    terrain: "park",
    condition: "clear",
  },
  {
    id: "coral-signet-ring",
    title: "Coral signet ring",
    category: "jewelry",
    terrain: "beach",
    condition: "clear",
  },
  {
    id: "pearl-cufflink",
    title: "Pearl cufflink",
    category: "jewelry",
    terrain: "beach",
    condition: "night",
  },
  {
    id: "starlight-pendant",
    title: "Starlight pendant",
    category: "jewelry",
    terrain: "park",
    condition: "night",
  },
  {
    id: "filigree-brooch",
    title: "Filigree brooch",
    category: "jewelry",
    terrain: "park",
    condition: "any",
  },
  {
    id: "harbor-astrolabe-plate",
    title: "Harbor astrolabe plate",
    category: "artifact",
    terrain: "beach",
    condition: "rain",
  },
  {
    id: "park-sundial-dial",
    title: "Park sundial dial",
    category: "artifact",
    terrain: "park",
    condition: "clear",
  },
  {
    id: "sunken-lantern-finial",
    title: "Sunken lantern finial",
    category: "artifact",
    terrain: "beach",
    condition: "night",
  },
  {
    id: "old-city-seal",
    title: "Old city seal",
    category: "artifact",
    terrain: "park",
    condition: "rain",
  },
] as const satisfies readonly {
  id: string;
  title: string;
  category: TreasureCategory;
  terrain: DigTerrain;
  condition: DigCondition;
}[];

/** Union of all valid saved treasure IDs. */
export type TreasureId = (typeof TREASURES)[number]["id"];

/** Lookup map for constant-time catalog validation. */
const treasureMap = new Map<string, Treasure>(
  TREASURES.map((item) => [item.id, item]),
);

/** Returns the catalog treasure for `id`, or undefined. */
export function treasureById(id: string): Treasure | undefined {
  return treasureMap.get(id);
}

/** One reachable outdoor dig site. Coordinates are verified in tests against CITY_AREA. */
export type DigSite = {
  readonly id: string;
  readonly label: string;
  readonly terrain: DigTerrain;
  readonly position: Vec2;
};

/** 12 verified reachable sites: 6 in Beachside and 6 on Uptown Park open lawns. */
export const DIG_SITES: readonly DigSite[] = [
  {
    id: "beach-1",
    label: "West boardwalk sand",
    terrain: "beach",
    position: [-180, 198],
  },
  {
    id: "beach-2",
    label: "Driftwood shoreline",
    terrain: "beach",
    position: [-120, 198],
  },
  {
    id: "beach-3",
    label: "Central tide walk",
    terrain: "beach",
    position: [-10, 198],
  },
  {
    id: "beach-4",
    label: "East pier apron",
    terrain: "beach",
    position: [120, 198],
  },
  {
    id: "beach-5",
    label: "South dune strip",
    terrain: "beach",
    position: [-180, 247],
  },
  {
    id: "beach-6",
    label: "Far breakwater sand",
    terrain: "beach",
    position: [150, 265],
  },
  {
    id: "park-1",
    label: "West meadow edge",
    terrain: "park",
    position: [212, -280],
  },
  {
    id: "park-2",
    label: "Band shell lawn",
    terrain: "park",
    position: [238, -280],
  },
  {
    id: "park-3",
    label: "Fountain east grass",
    terrain: "park",
    position: [262, -282],
  },
  {
    id: "park-4",
    label: "Lodge south clearing",
    terrain: "park",
    position: [286, -276],
  },
  {
    id: "park-5",
    label: "Pond south bank",
    terrain: "park",
    position: [215, -296],
  },
  {
    id: "park-6",
    label: "Market green corner",
    terrain: "park",
    position: [244, -304],
  },
];

const siteMap = new Map<string, DigSite>(
  DIG_SITES.map((site) => [site.id, site]),
);

/** Meters at which the metal detector picks up a buried site. */
export const DETECTOR_RANGE = 24;
/** Meters within which the player may begin digging at an active site. */
export const DIG_REACH = 2.4;
/** Per-site cooldown after a completed dig (6 hours). */
export const SITE_COOLDOWN_MS = 6 * 60 * 60 * 1000;
/** Hustle XP awarded once per newly discovered treasure in the journal. */
export const TREASURE_XP = 15;
/** Number of probe attempts in one short skill-based dig. */
export const DIG_STEPS = 3;
/** Hits needed out of `DIG_STEPS` to recover a treasure. */
export const DIG_HITS_REQUIRED = 2;

/** An active site for a given day paired with the treasure buried beneath it. */
export type ActiveDigSite = {
  readonly site: DigSite;
  readonly treasure: Treasure;
};

/** Saved state for metal detecting. Absent on legacy saves until first claimed. */
export type MetalDetectingSave = {
  detectorOwned: boolean;
  /** Unique treasure IDs recovered (permanent journal). */
  journal: readonly TreasureId[];
  /** Epoch ms of the most recent completed dig per site ID. */
  siteCooldowns: Record<string, number>;
  /** Total completed digs across all days. */
  totalDigs: number;
};

/** Fresh empty state before the player claims the free starter detector. */
export function emptyMetalDetecting(): MetalDetectingSave {
  return {
    detectorOwned: false,
    journal: [],
    siteCooldowns: {},
    totalDigs: 0,
  };
}

/** Claims the free starter detector tool. Returns `state` unchanged if already owned. */
export function claimDetector(state: MetalDetectingSave): MetalDetectingSave {
  return state.detectorOwned ? state : { ...state, detectorOwned: true };
}

/** Deterministic FNV-1a 32-bit hash for reproducible daily site/loot rotation. */
function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Normalizes a UTC day index to a safe non-negative integer. */
function normalizeDay(day: number): number {
  return Number.isFinite(day) && day >= 0 ? Math.floor(day) : 0;
}

/**
 * Selects today's active dig sites (3 beach + 3 park) and assigns each a
 * deterministic buried treasure matching its terrain and current condition.
 */
export function activeSitesForDay(
  day: number,
  condition: DigCondition,
): ActiveDigSite[] {
  const safeDay = normalizeDay(day);
  const pickTerrain = (terrain: DigTerrain): ActiveDigSite[] => {
    const sites = DIG_SITES.filter((site) => site.terrain === terrain)
      .slice()
      .sort(
        (a, b) =>
          hashSeed(`${safeDay}:${a.id}`) - hashSeed(`${safeDay}:${b.id}`),
      )
      .slice(0, 3);
    const pool = TREASURES.filter(
      (item) =>
        item.terrain === terrain &&
        (item.condition === "any" ||
          condition === "any" ||
          item.condition === condition),
    );
    // Every terrain has unconditional entries, so the conditioned pool is never empty.
    return sites.map((site) => ({
      site,
      treasure: pool[hashSeed(`${safeDay}:loot:${site.id}`) % pool.length],
    }));
  };
  return [...pickTerrain("beach"), ...pickTerrain("park")];
}

/** Remaining cooldown ms for `siteId`, or 0 if diggable or timestamp is invalid. */
export function siteCooldownRemainingMs(
  state: MetalDetectingSave,
  siteId: string,
  nowMs: number,
): number {
  if (!siteMap.has(siteId) || !Number.isFinite(nowMs) || nowMs < 0) return 0;
  const last = state.siteCooldowns[siteId];
  if (typeof last !== "number" || !Number.isFinite(last)) return 0;
  return Math.max(0, last + SITE_COOLDOWN_MS - nowMs);
}

/** Accessible signal snapshot driving both visual meters and optional audio pings. */
export type DetectorSignal = {
  readonly siteId: string | null;
  readonly terrain: DigTerrain | null;
  readonly distance: number | null;
  readonly strength: number;
  readonly band: SignalBand;
  readonly bearing: SignalBearing;
  readonly inReach: boolean;
  readonly beepIntervalMs: number | null;
};

const SILENT_SIGNAL: DetectorSignal = {
  siteId: null,
  terrain: null,
  distance: null,
  strength: 0,
  band: "none",
  bearing: null,
  inReach: false,
  beepIntervalMs: null,
};

/** Converts delta (dx, dz) in north-up world space (-z north) to an 8-point bearing. */
function compassBearing(
  dx: number,
  dz: number,
  distance: number,
): SignalBearing {
  if (distance <= DIG_REACH) return "HERE";
  // Angle in degrees where 0 = East, 90 = South (+z), -90 = North (-z).
  const deg = (Math.atan2(dz, dx) * 180) / Math.PI;
  if (deg >= -22.5 && deg < 22.5) return "E";
  if (deg >= 22.5 && deg < 67.5) return "SE";
  if (deg >= 67.5 && deg < 112.5) return "S";
  if (deg >= 112.5 && deg < 157.5) return "SW";
  if (deg >= 157.5 || deg < -157.5) return "W";
  if (deg >= -157.5 && deg < -112.5) return "NW";
  if (deg >= -112.5 && deg < -67.5) return "N";
  return "NE";
}

/**
 * Evaluates the detector signal at `position` against today's active sites.
 * Returns `SILENT_SIGNAL` when the detector is unowned or no non-cooldown site
 * lies within `DETECTOR_RANGE`.
 */
export function signalFor(
  position: Vec2,
  active: readonly ActiveDigSite[],
  state: MetalDetectingSave,
  nowMs: number,
): DetectorSignal {
  if (!state.detectorOwned) return SILENT_SIGNAL;
  let nearest: ActiveDigSite | null = null;
  let bestDist = DETECTOR_RANGE;
  for (const entry of active) {
    if (siteCooldownRemainingMs(state, entry.site.id, nowMs) > 0) continue;
    const dist = Math.hypot(
      entry.site.position[0] - position[0],
      entry.site.position[1] - position[1],
    );
    if (dist <= bestDist) {
      bestDist = dist;
      nearest = entry;
    }
  }
  if (!nearest) return SILENT_SIGNAL;
  const linear = Math.max(0, Math.min(1, 1 - bestDist / DETECTOR_RANGE));
  const strength =
    Math.round((bestDist <= DIG_REACH ? 1 : linear ** 1.4) * 100) / 100;
  const inReach = bestDist <= DIG_REACH;
  const band: SignalBand = inReach
    ? "target"
    : strength >= 0.65
      ? "strong"
      : strength >= 0.35
        ? "warm"
        : "faint";
  const beepIntervalMs =
    band === "target"
      ? 120
      : band === "strong"
        ? 260
        : band === "warm"
          ? 560
          : 1050;
  return {
    siteId: nearest.site.id,
    terrain: nearest.site.terrain,
    distance: Math.round(bestDist * 10) / 10,
    strength,
    band,
    bearing: compassBearing(
      nearest.site.position[0] - position[0],
      nearest.site.position[1] - position[1],
      bestDist,
    ),
    inReach,
    beepIntervalMs,
  };
}

/** One active 3-probe skill-based dig session. */
export type DigSession = {
  readonly siteId: string;
  readonly seed: number;
  readonly step: number;
  readonly hits: number;
  readonly misses: number;
  readonly status: "active" | "succeeded" | "failed";
};

/** Inclusive sweet-spot window in [0, 1] for a probe step. */
export type DigSweetSpot = { readonly min: number; readonly max: number };

/** Starts a deterministic 3-probe dig session at `siteId`. */
export function createDigSession(siteId: string, seed: number): DigSession {
  return {
    siteId,
    seed: Number.isFinite(seed) ? Math.floor(seed) : 0,
    step: 0,
    hits: 0,
    misses: 0,
    status: "active",
  };
}

/** Deterministic sweet-spot range for `step` (width 0.24, centered inside [0.15, 0.85]). */
export function digSweetSpot(session: DigSession, step: number): DigSweetSpot {
  const h = hashSeed(`${session.siteId}:${session.seed}:${step}`);
  const center = 0.2 + (h % 600) / 1000;
  const half = 0.12;
  return {
    min: Math.round((center - half) * 1000) / 1000,
    max: Math.round((center + half) * 1000) / 1000,
  };
}

/** Grades one probe cursor in [0, 1] against a sweet-spot window. */
export function evaluateDigProbe(
  cursor: number,
  spot: DigSweetSpot,
): "hit" | "miss" {
  if (!Number.isFinite(cursor)) return "miss";
  return cursor >= spot.min && cursor <= spot.max ? "hit" : "miss";
}

/** Advances an active dig session by one probe attempt. Finished sessions are unchanged. */
export function probeDig(session: DigSession, cursor: number): DigSession {
  if (session.status !== "active") return session;
  const result = evaluateDigProbe(cursor, digSweetSpot(session, session.step));
  const hits = session.hits + (result === "hit" ? 1 : 0);
  const misses = session.misses + (result === "miss" ? 1 : 0);
  const step = session.step + 1;
  const status: DigSession["status"] =
    hits >= DIG_HITS_REQUIRED
      ? "succeeded"
      : misses > DIG_STEPS - DIG_HITS_REQUIRED
        ? "failed"
        : "active";
  return { ...session, step, hits, misses, status };
}

/** Result of attempting to recover the buried treasure at a site. */
export type RecoveryResult = {
  readonly state: MetalDetectingSave;
  readonly treasure: Treasure | null;
  readonly isNew: boolean;
};

/**
 * Completes a dig at `siteId`, checking ownership, active daily schedule,
 * physical reach, valid timestamp and cooldown. Rejections return `state`
 * unchanged with `treasure: null`.
 */
export function recoverTreasure(
  state: MetalDetectingSave,
  siteId: string,
  position: Vec2,
  active: readonly ActiveDigSite[],
  nowMs: number,
): RecoveryResult {
  if (!state.detectorOwned || !Number.isFinite(nowMs) || nowMs < 0) {
    return { state, treasure: null, isNew: false };
  }
  const entry = active.find((item) => item.site.id === siteId);
  if (!entry) return { state, treasure: null, isNew: false };
  const dist = Math.hypot(
    entry.site.position[0] - position[0],
    entry.site.position[1] - position[1],
  );
  if (!(dist <= DIG_REACH)) return { state, treasure: null, isNew: false };
  if (siteCooldownRemainingMs(state, siteId, nowMs) > 0) {
    return { state, treasure: null, isNew: false };
  }
  const isNew = !state.journal.includes(entry.treasure.id);
  const journal = isNew
    ? [...state.journal, entry.treasure.id].sort()
    : state.journal;
  const next: MetalDetectingSave = {
    detectorOwned: true,
    journal,
    siteCooldowns: { ...state.siteCooldowns, [siteId]: Math.floor(nowMs) },
    totalDigs: state.totalDigs + 1,
  };
  return { state: next, treasure: entry.treasure, isNew };
}

/** Validates untrusted save data. Returns undefined when absent or not an object. */
export function cleanMetalDetecting(
  raw: unknown,
): MetalDetectingSave | undefined {
  if (!isRecord(raw) || Array.isArray(raw)) return undefined;
  const detectorOwned = raw.detectorOwned === true;
  const journal = Array.isArray(raw.journal)
    ? [
        ...new Set(
          raw.journal.filter(
            (id): id is TreasureId =>
              typeof id === "string" && treasureMap.has(id),
          ),
        ),
      ].sort()
    : [];
  const siteCooldowns: Record<string, number> = {};
  if (isRecord(raw.siteCooldowns) && !Array.isArray(raw.siteCooldowns)) {
    for (const [siteId, ts] of Object.entries(raw.siteCooldowns)) {
      if (
        siteMap.has(siteId) &&
        typeof ts === "number" &&
        Number.isSafeInteger(ts) &&
        ts >= 0
      ) {
        siteCooldowns[siteId] = ts;
      }
    }
  }
  const rawTotal =
    typeof raw.totalDigs === "number" &&
    Number.isSafeInteger(raw.totalDigs) &&
    raw.totalDigs >= 0
      ? raw.totalDigs
      : 0;
  return {
    detectorOwned,
    journal,
    siteCooldowns,
    totalDigs: Math.max(rawTotal, journal.length),
  };
}

/**
 * Profile-safe merge across tabs/devices: detector ownership ORs, journals
 * union, per-site cooldowns keep the latest timestamp (preventing cooldown
 * resets from stale snapshots), and totalDigs keeps the max. Returns `base`
 * itself when nothing changes.
 */
export function mergeMetalDetecting(
  base?: MetalDetectingSave,
  incoming?: MetalDetectingSave,
): MetalDetectingSave | undefined {
  if (!base) return incoming;
  if (!incoming) return base;
  const detectorOwned = base.detectorOwned || incoming.detectorOwned;
  const journalSet = new Set<TreasureId>([
    ...base.journal,
    ...incoming.journal,
  ]);
  const journal = [...journalSet].sort();
  const journalChanged =
    journal.length !== base.journal.length ||
    journal.some((id, index) => id !== base.journal[index]);
  const siteCooldowns: Record<string, number> = { ...base.siteCooldowns };
  let cooldownsChanged = false;
  for (const [siteId, ts] of Object.entries(incoming.siteCooldowns)) {
    if (!siteMap.has(siteId)) continue;
    const prev = siteCooldowns[siteId] ?? -1;
    if (ts > prev) {
      siteCooldowns[siteId] = ts;
      cooldownsChanged = true;
    }
  }
  const totalDigs = Math.max(
    base.totalDigs,
    incoming.totalDigs,
    journal.length,
  );
  if (
    detectorOwned === base.detectorOwned &&
    !journalChanged &&
    !cooldownsChanged &&
    totalDigs === base.totalDigs
  ) {
    return base;
  }
  return { detectorOwned, journal, siteCooldowns, totalDigs };
}

/** Rain takes precedence on wet nights; snow is not a rain-triggered condition. */
export function detectorCondition(
  hour: number,
  rain: number,
  snow: boolean,
): DigCondition {
  if (!snow && rain >= 0.2) return "rain";
  return hour < 6 || hour >= 20 ? "night" : "clear";
}

/** An interrupted probe loses its claim on the site immediately. */
export function canContinueDig(
  dig: DigSession,
  position: Vec2 | null,
  active: readonly ActiveDigSite[],
  state: MetalDetectingSave,
  now: number,
): boolean {
  if (!position) return false;
  const signal = signalFor(position, active, state, now);
  return signal.inReach && signal.siteId === dig.siteId;
}

/** A recovery must come from a completed probe session at the live position. */
export function recoverCompletedDig(
  state: MetalDetectingSave,
  dig: DigSession,
  position: Vec2 | null,
  active: readonly ActiveDigSite[],
  now: number,
): RecoveryResult {
  if (
    !position ||
    dig.status !== "succeeded" ||
    dig.hits !== DIG_HITS_REQUIRED ||
    dig.step !== dig.hits + dig.misses ||
    dig.step > DIG_STEPS ||
    dig.misses < 0
  ) {
    return { state, treasure: null, isNew: false };
  }
  return recoverTreasure(state, dig.siteId, position, active, now);
}
