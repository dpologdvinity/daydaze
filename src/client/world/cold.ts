// Bridge cold progression, sneezing, mask protection, and the saved cold
// state owned by App. Mirrors world/injury.ts.

import {
  DEFAULT_COLD,
  MILD_COLD_MS,
  createGermCloud,
  npcHasCold,
  pruneGermClouds,
  type ColdSave,
  type ColdSeverity,
  type CoverKind,
  type GermCloud,
} from "../../game/health/cold.ts";
import type { ReachCharacter } from "../../game/health/coldReach.ts";
import type { ArgSide } from "../../game/health/coldArgs.ts";
import type { Vec2 } from "../../game/core/walk.ts";
import { playerSpot } from "./playerSpot.ts";

/** A sneeze or cough aimed at the player, reported to App (coldDesk.onExpose). */
export type ColdSneezeEvent = {
  /** Where it came from: world x, z. */
  fromPos: Vec2;
  /** Which way the sneezer faces, radians. */
  fromYaw: number;
  sneezerMasked: boolean;
  /** Defaults to "mild" in App. */
  severity?: ColdSeverity;
  /** Defaults to "sneeze". */
  kind?: "sneeze" | "cough";
  /** What the sneezer covered with; defaults to "none". */
  coverKind?: CoverKind;
  indoor?: boolean;
  /** The sneezer's floor height, so her cloud stays on her floor. */
  fromY?: number;
};

/**
 * The cold sim's shared desk (like world/injury.ts): the 3D scene and App meet
 * here. Plain mutable fields, so frame loops read them without allocating.
 * `cold` mirrors App's saved cold, and the `on*` fields are handlers App
 * installs (null until then) that change the save; scene code and the dev
 * panel call them. Times are ms epoch unless noted.
 */
export const coldDesk: {
  /** Mirrors the saved cold (App writes it). */
  cold: ColdSave;
  /** The player is walking or running (resting drains less when still). */
  moving: boolean;
  /** The player's facing, radians (PlayerController writes it). */
  yaw: number;
  /** Whether the local player uses the feminine voice bank for cold SFX. */
  isFemale: boolean;
  /** When the player last sneezed. */
  lastPlayerSneezeAt: number;
  /** Bumped by "infect nearest" so each NPC timer notices a new dev force. */
  forceNearestNpcSickAt: number;
  /** ID of the NPC explicitly infected by the dev button (guaranteed sneeze). */
  forcedSickNpcId: string | null;
  /** True while the player is sitting/lying on a bed or couch (required to rest). */
  onBedOrCouch: boolean;
  /** Dev-only toggle: shows a floating label above sick NPCs. */
  showColdLabels: boolean;
  /** Dev-only toggle: shows infection cones, range rings, and distances. */
  showInfectionRange: boolean;
  /** The player's last sneeze went into a tissue or elbow: it spreads nothing. */
  lastSneezeCovered: boolean;
  /** End time (ms) of the current sneeze build-up window, or 0. */
  sneezeBuildUpUntil: number;
  /** Whether the player covered the pending build-up sneeze. */
  pendingSneezeCovered: boolean;
  /** Expiry (ms) if a sick NPC recently sneezed near/on your food. */
  contaminatedFoodUntil: number;
  /** How bad the cold that contaminated the food is. */
  contaminatedSeverity: ColdSeverity;
  /** Active lingering aerosol clouds left by uncovered sneezes and coughs. */
  germClouds: GermCloud[];
  onExpose: ((event: ColdSneezeEvent) => void) | null;
  onFoodExposed: ((severity: ColdSeverity) => void) | null;
  onHitByNpc:
    ((fromPos: Vec2, hasCold: boolean, severity: ColdSeverity) => void) | null;
  onNotice: ((msg: string) => void) | null;
  onStartArg:
    | ((
        side: ArgSide,
        fromPos: Vec2,
        npcHasCold: boolean,
        npcSeverity: ColdSeverity,
      ) => void)
    | null;
  onDrink: (() => void) | null;
  onSneeze: (() => void) | null;
  onDebugStart: ((severity: ColdSeverity) => void) | null;
  onDebugClear: (() => void) | null;
  onDebugClearImmunity: (() => void) | null;
  onDebugSetEnergy: ((energy: number) => void) | null;
  onDebugToggleMask: (() => void) | null;
  onDebugToggleRest: (() => void) | null;
  onDebugMedicine: (() => void) | null;
  onTissue: (() => void) | null;
  onBuyTissues: (() => void) | null;
  onCoughDrop: (() => void) | null;
  onBuyCoughDrops: (() => void) | null;
  onFeverPatch: (() => void) | null;
  onBuyFeverPatches: (() => void) | null;
  onFluTest: (() => void) | null;
} = {
  cold: DEFAULT_COLD,
  moving: false,
  yaw: 0,
  isFemale: true,
  lastPlayerSneezeAt: 0,
  forceNearestNpcSickAt: 0,
  forcedSickNpcId: null,
  onBedOrCouch: false,
  showColdLabels: false,
  showInfectionRange: false,
  lastSneezeCovered: false,
  sneezeBuildUpUntil: 0,
  pendingSneezeCovered: false,
  contaminatedFoodUntil: 0,
  contaminatedSeverity: "mild",
  germClouds: [],
  onExpose: null,
  onFoodExposed: null,
  onHitByNpc: null,
  onNotice: null,
  onStartArg: null,
  onDrink: null,
  onSneeze: null,
  onDebugStart: null,
  onDebugClear: null,
  onDebugClearImmunity: null,
  onDebugSetEnergy: null,
  onDebugToggleMask: null,
  onDebugToggleRest: null,
  onDebugMedicine: null,
  onTissue: null,
  onBuyTissues: null,
  onCoughDrop: null,
  onBuyCoughDrops: null,
  onFeverPatch: null,
  onBuyFeverPatches: null,
  onFluTest: null,
};

/** NPCs the player has sneezed on this session (npcId -> infected timestamp). */
export const infectedNpcs = new Map<string, number>();

/** NPCs explicitly healed this session (overrides natural hourly colds). */
export const healedNpcs = new Set<string>();

/** True while an NPC's recorded infection has not yet expired. */
export function isNpcInfected(npcId: string, now = Date.now()): boolean {
  if (healedNpcs.has(npcId)) return false;
  const at = infectedNpcs.get(npcId);
  if (at === undefined) return false;
  if (now - at >= MILD_COLD_MS) {
    infectedNpcs.delete(npcId);
    return false;
  }
  return true;
}

/** How many times the player has sneezed on each NPC this session. */
export const npcSneezeCounts = new Map<string, number>();

/** A mounted NPC's live ground position (world x, z) and facing (radians). */
export type NpcSpot = { x: number; z: number; yaw?: number | undefined };

/** Live positions of mounted street walkers (walker index -> position), for the cold sim and dev helpers. */
export const mountedWalkers = new Map<number, NpcSpot>();

/** Walker ids ("ped-<index>"), built once per index so the dev overlay's per-frame query makes no strings. */
const pedIds = new Map<number, string>();

/** Writes one character into `out[n]`, reusing the record already there. */
function fillReach(
  out: ReachCharacter[],
  n: number,
  id: string,
  pos: NpcSpot,
  now: number,
  hourBucket: number,
): void {
  const c = out[n] ?? (out[n] = { id, x: 0, z: 0 });
  c.id = id;
  c.x = pos.x;
  c.z = pos.z;
  c.yaw = pos.yaw;
  c.sick =
    !healedNpcs.has(id) &&
    (isNpcInfected(id, now) || npcHasCold(id, hourBucket));
}

/**
 * Collects mounted NPCs with live positions, yaw, and sick status. Fills `out`
 * in place, reusing its records, so a caller that passes the same buffer every
 * frame allocates nothing once the buffer has grown to the crowd size.
 */
export function collectReachCharacters(
  now = Date.now(),
  out: ReachCharacter[] = [],
): ReachCharacter[] {
  const hourBucket = Math.floor(now / 3_600_000);
  let n = 0;
  for (const [idx, pos] of mountedWalkers) {
    let id = pedIds.get(idx);
    if (id === undefined) pedIds.set(idx, (id = `ped-${idx}`));
    fillReach(out, n++, id, pos, now, hourBucket);
  }
  for (const [id, pos] of mountedBystanders) {
    fillReach(out, n++, id, pos, now, hourBucket);
  }
  out.length = n;
  return out;
}

/**
 * Live world positions of every other mounted NPC that joins the cold sim:
 * club-queue bystanders, venue staff and room crowds (id -> position). Ids are
 * the same ids used by `infectedNpcs` and `npcHasCold`.
 */
export const mountedBystanders = new Map<string, NpcSpot>();

/** The mounted NPC nearest the player: its cold id and its walker index or id. */
function nearestNpc(): { id: string; key: number | string } | null {
  let best: { id: string; key: number | string } | null = null;
  let bestDist = Infinity;
  for (const [idx, pos] of mountedWalkers) {
    const d = Math.hypot(pos.x - playerSpot.x, pos.z - playerSpot.z);
    if (d < bestDist) {
      bestDist = d;
      best = { id: `ped-${idx}`, key: idx };
    }
  }
  for (const [id, pos] of mountedBystanders) {
    const d = Math.hypot(pos.x - playerSpot.x, pos.z - playerSpot.z);
    if (d < bestDist) {
      bestDist = d;
      best = { id, key: id };
    }
  }
  return best;
}

/**
 * Infects the nearest mounted NPC (street walker, bystander, staff or crowd) so they
 * sneeze shortly. Returns the walker index, bystander id, or null if none.
 */
export function infectNearestNpc(): number | string | null {
  const best = nearestNpc();
  if (best === null) return null;
  const bestId = best.id;
  const now = Date.now();
  healedNpcs.delete(bestId);
  infectedNpcs.set(bestId, now);
  coldDesk.forcedSickNpcId = bestId;
  coldDesk.forceNearestNpcSickAt = Math.max(
    coldDesk.forceNearestNpcSickAt + 1,
    now,
  );
  return best.key;
}

/**
 * Heals the nearest mounted NPC, walker or not (clearing both caught and
 * natural colds). Returns the walker index, the NPC id, or null if none.
 */
export function healNearestNpc(): number | string | null {
  const best = nearestNpc();
  if (best === null) return null;
  infectedNpcs.delete(best.id);
  healedNpcs.add(best.id);
  return best.key;
}

/** Most clouds kept at once; the oldest are dropped first. */
const MAX_GERM_CLOUDS = 24;

/** Adds a lingering aerosol cloud when createGermCloud makes one for these params (an uncovered, unmasked sneeze or cough), after pruning expired ones. */
export function spawnGermCloud(
  params: Parameters<typeof createGermCloud>[0],
): void {
  const cloud = createGermCloud(params);
  const pruned = pruneGermClouds(coldDesk.germClouds, params.now);
  if (cloud) {
    pruned.push(cloud);
    if (pruned.length > MAX_GERM_CLOUDS) {
      pruned.splice(0, pruned.length - MAX_GERM_CLOUDS);
    }
  }
  coldDesk.germClouds = pruned;
}

/** Simulates an unmasked sneeze 0.8 m directly in front of the player. */
export function simulateSneezeOnPlayer(
  sneezerMasked = false,
  severity: ColdSeverity = "mild",
): void {
  const sin = Math.sin(coldDesk.yaw);
  const cos = Math.cos(coldDesk.yaw);
  coldDesk.onExpose?.({
    fromPos: [playerSpot.x + sin * 0.8, playerSpot.z + cos * 0.8],
    fromYaw: coldDesk.yaw + Math.PI,
    sneezerMasked,
    severity,
  });
}

// ?debug=1 exposes helpers for testing and screenshots (dev builds only).
if (
  typeof window !== "undefined" &&
  import.meta.env.DEV &&
  new URLSearchParams(location.search).get("debug") === "1"
) {
  Object.assign(window, {
    daydazeCold: {
      start: (severity: ColdSeverity = "mild") =>
        coldDesk.onDebugStart?.(severity),
      clear: () => coldDesk.onDebugClear?.(),
      sneeze: () => coldDesk.onSneeze?.(),
      setEnergy: (energy: number) => coldDesk.onDebugSetEnergy?.(energy),
      toggleMask: () => coldDesk.onDebugToggleMask?.(),
      toggleRest: () => coldDesk.onDebugToggleRest?.(),
      medicine: () => coldDesk.onDebugMedicine?.(),
      expose: (fromPos: Vec2, fromYaw: number, sneezerMasked = false) =>
        coldDesk.onExpose?.({ fromPos, fromYaw, sneezerMasked }),
    },
  });
}
