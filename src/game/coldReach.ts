// Pure helper for measuring cold/flu infection distance and directional
// sneeze/cough chances between the player and nearby characters (dev panel).

import {
  COUGH_MAX_DIST,
  SNEEZE_MAX_DIST,
  coughInfectionChance,
  sneezeInfectionChance,
} from "./cold.ts";

export type ReachCharacter = {
  id: string;
  x: number;
  z: number;
  yaw?: number;
  sick?: boolean;
};

export type ReachPlayer = {
  x: number;
  z: number;
  yaw: number;
  masked: boolean;
};

export type ReachEntry = {
  id: string;
  x: number;
  z: number;
  yaw?: number;
  sick: boolean;
  dist: number;
  outSneeze: number;
  outCough: number;
  inSneeze: number | null;
  inCough: number | null;
  inSneezeRange: boolean;
  inCoughRange: boolean;
  inAvoidRadius: boolean;
};

export const REACH_DEFAULT_MAX_DIST = 12;
export const REACH_DEFAULT_LIMIT = 8;

/**
 * Measures distance and sneeze/cough infection chances from the player to each
 * nearby character and back. Characters without `yaw` keep `inSneeze`/`inCough`
 * as `null` while still reporting range flags and distance.
 */
export function measureColdReach(
  player: ReachPlayer,
  chars: readonly ReachCharacter[],
  opts?: {
    maxDist?: number;
    limit?: number;
    avoidRadius?: number;
    indoor?: boolean;
  },
): ReachEntry[] {
  const maxDist = opts?.maxDist ?? REACH_DEFAULT_MAX_DIST;
  const limit = opts?.limit ?? REACH_DEFAULT_LIMIT;
  const avoidRadius = opts?.avoidRadius ?? 0;
  const indoor = opts?.indoor ?? false;
  const entries: ReachEntry[] = [];

  for (const c of chars) {
    const dist = Math.hypot(c.x - player.x, c.z - player.z);
    if (!Number.isFinite(dist) || dist > maxDist) continue;
    const outSneeze = sneezeInfectionChance({
      fromPos: [player.x, player.z],
      fromYaw: player.yaw,
      toPos: [c.x, c.z],
      targetMasked: false,
      sneezerMasked: player.masked,
      indoor,
    });
    const outCough = coughInfectionChance({
      fromPos: [player.x, player.z],
      fromYaw: player.yaw,
      toPos: [c.x, c.z],
      targetMasked: false,
      sneezerMasked: player.masked,
      indoor,
    });
    const yaw = c.yaw;
    const hasYaw = yaw !== undefined && Number.isFinite(yaw);
    const inSneeze = hasYaw
      ? sneezeInfectionChance({
          fromPos: [c.x, c.z],
          fromYaw: yaw,
          toPos: [player.x, player.z],
          targetMasked: player.masked,
          sneezerMasked: false,
          indoor,
        })
      : null;
    const inCough = hasYaw
      ? coughInfectionChance({
          fromPos: [c.x, c.z],
          fromYaw: yaw,
          toPos: [player.x, player.z],
          targetMasked: player.masked,
          sneezerMasked: false,
          indoor,
        })
      : null;
    entries.push({
      id: c.id,
      x: c.x,
      z: c.z,
      yaw: hasYaw ? yaw : undefined,
      sick: c.sick === true,
      dist,
      outSneeze,
      outCough,
      inSneeze,
      inCough,
      inSneezeRange: dist <= SNEEZE_MAX_DIST,
      inCoughRange: dist <= COUGH_MAX_DIST,
      inAvoidRadius: avoidRadius > 0 && dist <= avoidRadius,
    });
  }

  entries.sort((a, b) => a.dist - b.dist || a.id.localeCompare(b.id));
  return entries.slice(0, Math.max(0, limit));
}

/** Formats an infection chance (0..1 or null) as a compact percentage label. */
export function formatReachPct(chance: number | null): string {
  if (chance === null) return "?";
  if (chance <= 0) return "0%";
  return `${Math.round(chance * 100)}%`;
}
