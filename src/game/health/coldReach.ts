// Pure helper for measuring cold/flu infection distance and directional
// sneeze/cough chances between the player and nearby characters (dev panel).

import {
  COUGH_MAX_DIST,
  SNEEZE_MAX_DIST,
  coughInfectionChance,
  sneezeInfectionChance,
} from "./cold.ts";
import type { Vec2 } from "../core/walk.ts";

/** A nearby character to measure: position (x, z, meters), optional facing
 * (yaw, 0 faces +z) and whether they are sick. */
export type ReachCharacter = {
  id: string;
  x: number;
  z: number;
  yaw?: number | undefined;
  sick?: boolean;
};

/** The player: position, facing and whether she wears a mask. */
export type ReachPlayer = {
  x: number;
  z: number;
  yaw: number;
  masked: boolean;
};

/** One measured character: `dist` in meters; `out*` is the chance (0..1) that
 * the player infects them with a sneeze or cough, `in*` the chance they infect
 * the player (null without a yaw); the range flags say whether `dist` is
 * within the sneeze or cough reach and the avoid radius. */
export type ReachEntry = {
  id: string;
  x: number;
  z: number;
  yaw?: number | undefined;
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

/** Defaults: ignore characters beyond 12 m, and report at most 8. */
export const REACH_DEFAULT_MAX_DIST = 12;
export const REACH_DEFAULT_LIMIT = 8;

// The sneeze and cough chances (0..1) from one character at `fromPos` facing
// `fromYaw` to another at `toPos`.
function pairChances(
  fromPos: Vec2,
  fromYaw: number,
  toPos: Vec2,
  sneezerMasked: boolean,
  targetMasked: boolean,
  indoor: boolean,
): { sneeze: number; cough: number } {
  const params = {
    fromPos,
    fromYaw,
    toPos,
    sneezerMasked,
    targetMasked,
    indoor,
  };
  return {
    sneeze: sneezeInfectionChance(params),
    cough: coughInfectionChance(params),
  };
}

/**
 * Measures distance and conditional sneeze/cough infection chances from the
 * player to each nearby character and back. Characters without `yaw` keep
 * `inSneeze`/`inCough` as `null` while still reporting range flags and distance.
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
  const out: ReachEntry[] = [];
  measureColdReachInto(player, chars, out, opts);
  return out;
}

/**
 * Zero-allocation variant of `measureColdReach` for render loops: writes up to
 * `limit` nearest entries sorted by distance (tie-break by id) into `out`,
 * reusing existing slot objects when present.
 */
export function measureColdReachInto(
  player: ReachPlayer,
  chars: readonly ReachCharacter[],
  out: ReachEntry[],
  opts?: {
    maxDist?: number;
    limit?: number;
    avoidRadius?: number;
    indoor?: boolean;
  },
): number {
  const maxDist = opts?.maxDist ?? REACH_DEFAULT_MAX_DIST;
  const limit = Math.max(0, opts?.limit ?? REACH_DEFAULT_LIMIT);
  const avoidRadius = opts?.avoidRadius ?? 0;
  const indoor = opts?.indoor ?? false;
  const playerPos: Vec2 = [player.x, player.z];
  let count = 0;

  for (let ci = 0; ci < chars.length; ci++) {
    const c = chars[ci];
    const dist = Math.hypot(c.x - player.x, c.z - player.z);
    if (!Number.isFinite(dist) || dist > maxDist) continue;
    if (limit === 0) break;

    // Find sorted insertion index within top `limit`.
    let insertAt = count;
    while (insertAt > 0) {
      const prev = out[insertAt - 1];
      if (
        dist < prev.dist ||
        (dist === prev.dist && c.id.localeCompare(prev.id) < 0)
      ) {
        insertAt--;
      } else {
        break;
      }
    }
    if (insertAt >= limit) continue;

    const charPos: Vec2 = [c.x, c.z];
    const outgoing = pairChances(
      playerPos,
      player.yaw,
      charPos,
      player.masked,
      false,
      indoor,
    );
    const yaw = c.yaw;
    const hasYaw = yaw !== undefined && Number.isFinite(yaw);
    const incoming = hasYaw
      ? pairChances(charPos, yaw, playerPos, false, player.masked, indoor)
      : null;

    const nextCount = Math.min(limit, count + 1);
    let slot: ReachEntry;
    if (nextCount > count) {
      slot = out[count] ?? {
        id: "",
        x: 0,
        z: 0,
        yaw: undefined,
        sick: false,
        dist: 0,
        outSneeze: 0,
        outCough: 0,
        inSneeze: null,
        inCough: null,
        inSneezeRange: false,
        inCoughRange: false,
        inAvoidRadius: false,
      };
      out[count] = slot;
    } else {
      slot = out[limit - 1];
    }
    for (let j = nextCount - 1; j > insertAt; j--) {
      out[j] = out[j - 1];
    }
    slot.id = c.id;
    slot.x = c.x;
    slot.z = c.z;
    slot.yaw = hasYaw ? yaw : undefined;
    slot.sick = c.sick === true;
    slot.dist = dist;
    slot.outSneeze = outgoing.sneeze;
    slot.outCough = outgoing.cough;
    slot.inSneeze = incoming ? incoming.sneeze : null;
    slot.inCough = incoming ? incoming.cough : null;
    slot.inSneezeRange = dist <= SNEEZE_MAX_DIST;
    slot.inCoughRange = dist <= COUGH_MAX_DIST;
    slot.inAvoidRadius = avoidRadius > 0 && dist <= avoidRadius;
    out[insertAt] = slot;
    count = nextCount;
  }

  out.length = count;
  return count;
}

/** Formats an infection chance (0..1 or null) as a compact percentage label. */
export function formatReachPct(chance: number | null): string {
  if (chance === null) return "?";
  if (chance <= 0) return "0%";
  return `${Math.round(chance * 100)}%`;
}
