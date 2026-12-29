// Compact solid triggers for interactive seats, kept separate from seats.ts so
// the initial bundle does not carry physics solid builders.
import { BLANKET_SEATS } from "./city/street/blankets.ts";
import type { Seat } from "./seats.ts";
import type { SolidVolume } from "./core/solids.ts";

/** Picnic blankets are seats too, but must stay flat and walkable. */
const BLANKET_SEAT_IDS = new Set(BLANKET_SEATS.map((b) => b.id));
/** Half the footprint side (m) of a seat's solid trigger. */
const SEAT_SOLID_HALF = 0.3;

/**
 * Builds compact `role: "seat"` solid volumes for interactive seats.
 * Skips `BLANKET_SEATS` so picnic blankets stay flat and walkable.
 */
export function seatSolidsOf(
  seats: readonly Seat[],
  baseYAt?: (x: number, z: number) => number,
): SolidVolume[] {
  const out: SolidVolume[] = [];
  for (const s of seats) {
    if (BLANKET_SEAT_IDS.has(s.id)) continue;
    const baseY = baseYAt ? baseYAt(s.at[0], s.at[1]) : 0;
    const dx = s.approach[0] - s.at[0];
    const dz = s.approach[1] - s.at[1];
    const approachLen = Math.hypot(dx, dz);
    // Facing runs from the seat toward where she stands to sit; a degenerate
    // approach (same point as the seat) falls back to the seat's own yaw.
    const seatFacing: readonly [number, number] =
      approachLen >= 1e-6
        ? [dx / approachLen, dz / approachLen]
        : [Math.sin(s.yaw), Math.cos(s.yaw)];
    out.push({
      id: `seat-${s.id}`,
      shape: {
        kind: "obb",
        cx: s.at[0],
        cz: s.at[1],
        hx: SEAT_SOLID_HALF,
        hz: SEAT_SOLID_HALF,
        yaw: s.yaw,
      },
      baseY,
      topY: baseY + s.height,
      role: "seat",
      climbable: true,
      seatId: s.id,
      seatFacing,
    });
  }
  return out;
}
