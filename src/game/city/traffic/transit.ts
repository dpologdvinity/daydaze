// Line 1: a deterministic street loop. Timetable and poses share the same
// arc-length path, so signs stay exact even after a tab sleeps or frames drop.
// The bus circles the central blocks counterclockwise on a north-up map (east
// along the avenue, north up the east street, west along the gallery street,
// south down the west street); this file also places the stop machines, the
// boarding riders and the boarding rules. Bus yaw uses the traffic convention
// (0 faces +x, PI/2 faces north); rider yaw uses the walker convention (0
// faces +z, south). Coordinates are meters, x east and z south.
import { hash2 } from "../hash.ts";
import { streetLoop, type StreetPose } from "./streetLoop.ts";
import type { Vec2 } from "../../core/walk.ts";

/** Seconds the bus waits with doors open at each stop. */
export const BUS_DWELL = 10;
/** Cruise speed in meters per second. */
const SPEED = 9;
/** Line 1's stops in order; `at` is the sidewalk spot, `road` where the bus halts. */
export const BUS_STOPS: readonly {
  name: string;
  at: Vec2;
  road: Vec2;
  yaw: number;
}[] = [
  { name: "Downtown Square", at: [-24, 9], road: [-24, 4.7], yaw: 0 },
  {
    name: "Nightlife Row",
    at: [71, -100],
    road: [67.7, -100],
    yaw: Math.PI / 2,
  },
  { name: "Gallery Row", at: [15, -264], road: [15, -260.5], yaw: Math.PI },
  {
    name: "Downtown West",
    at: [-71, -100],
    road: [-67.7, -100],
    yaw: -Math.PI / 2,
  },
];

/** Fare fixtures stand behind the walking lane at each stop, `at` in [x, z]
 * meters, `yaw` in the traffic convention (0 faces +x). The ticket terminals
 * face along the sidewalk toward passengers. */
export const TRANSIT_MACHINES: readonly {
  kind: "fare-kiosk" | "ticket-terminal";
  at: Vec2;
  yaw: number;
}[] = [
  { kind: "fare-kiosk", at: [-27.5, 10.5], yaw: Math.PI },
  { kind: "ticket-terminal", at: [72.5, -103.5], yaw: -Math.PI / 2 },
  { kind: "fare-kiosk", at: [18.5, -265.5], yaw: 0 },
  { kind: "ticket-terminal", at: [-72.5, -96.5], yaw: Math.PI / 2 },
];
/** Rotated footprint (4 corners) of each machine, for walking collision. */
export const TRANSIT_MACHINE_BLOCKERS: readonly (readonly Vec2[])[] =
  TRANSIT_MACHINES.map(({ kind, at, yaw }) => {
    // Bounds match the normalized full-size models, rotated about their
    // bases; `width` and `depth` are half-extents (m) along the model's local
    // x (its heading) and z, so the footprint is 2*width by 2*depth.
    const width = kind === "fare-kiosk" ? 0.47 : 0.62;
    const depth = kind === "fare-kiosk" ? 0.28 : 0.43;
    const corners: readonly Vec2[] = [
      [-width, -depth],
      [width, -depth],
      [width, depth],
      [-width, depth],
    ];
    return corners.map(([x, z]): Vec2 => [
      at[0] + x * Math.cos(yaw) + z * Math.sin(yaw),
      at[1] - x * Math.sin(yaw) + z * Math.cos(yaw),
    ]);
  });

// The street corners between each pair of stops (leg i runs from stop i to
// stop i + 1): rounded junctions stay on the streets; all allocation happens
// at module load.
const corners: readonly Vec2[][] = [
  [[67.7, 4.7]],
  [[67.7, -260.5]],
  [[-67.7, -260.5]],
  [[-67.7, 4.7]],
];
const route = streetLoop(BUS_STOPS, corners, BUS_DWELL, SPEED);
/** Seconds for one full loop, dwells included. */
export const BUS_CYCLE = route.cycle;
/** The bus pose type: x, z, yaw, current stop (-1 while moving) and next. */
export type BusPose = StreetPose;
/** Samples the bus pose at `seconds` into a pooled out object. */
export const busAt = route.at;
/** Wraps clock seconds into 0..BUS_CYCLE. */
const phase = route.phase;
/** The cycle second the bus reaches each stop. */
const ARRIVALS = route.arrivals;

/** Seconds since the bus last arrived at `stop` (0 at arrival, counting
 * through the dwell and the rest of the loop, up to BUS_CYCLE). */
export function busStopPhase(seconds: number, stop: number): number {
  const elapsed = phase(seconds) - ARRIVALS[stop];
  return elapsed > -1e-9 ? Math.max(0, elapsed) : elapsed + BUS_CYCLE;
}

/**
 * Two visible riders per stop: one boards, one leaves at each arrival. A
 * leaving rider steps out at the door as the bus arrives and walks to the
 * sidewalk spot over 4 s; a boarding rider waits at the spot for the last 4 s
 * before an arrival, then walks to the door over the first 4 s after it. The
 * door is 20% of the way from the halt point to the sidewalk spot. Writes x,
 * z and a walker yaw into `out` and returns whether this rider is visible now.
 */
export function busRiderAt(
  seconds: number,
  stop: number,
  leaving: boolean,
  out: BusPose,
): boolean {
  const t = busStopPhase(seconds, stop);
  const s = BUS_STOPS[stop];
  const walk = 4; // seconds a rider spends walking to or from the door
  let progress: number;
  if (leaving) {
    if (t >= walk) return false;
    progress = 1 - t / walk;
  } else {
    if (t < BUS_CYCLE - walk && t >= walk) return false;
    progress = t >= BUS_CYCLE - walk ? 0 : t / walk;
  }
  const doorX = s.road[0] + (s.at[0] - s.road[0]) * 0.2;
  const doorZ = s.road[1] + (s.at[1] - s.road[1]) * 0.2;
  out.x = s.at[0] + (doorX - s.at[0]) * progress;
  out.z = s.at[1] + (doorZ - s.at[1]) * progress;
  out.yaw =
    Math.atan2(doorX - s.at[0], doorZ - s.at[1]) + (leaving ? Math.PI : 0);
  return true;
}

/** Zero while doors are open (the dwell after an arrival); otherwise seconds
 * until this stop's next arrival. */
export function nextBusIn(seconds: number, stop: number): number {
  const t = phase(seconds),
    arrival = ARRIVALS[stop];
  if (t >= arrival && t < arrival + BUS_DWELL) return 0;
  return (arrival - t + BUS_CYCLE) % BUS_CYCLE;
}

/** True when the bus is dwelling at `stop`, the seat is free and the player is within 4 m. */
export function canBoard(
  bus: BusPose,
  stop: number,
  at: Vec2,
  occupied: boolean,
): boolean {
  const s = BUS_STOPS[stop];
  return (
    !occupied &&
    !!s &&
    bus.stop === stop &&
    Math.hypot(at[0] - s.at[0], at[1] - s.at[1]) <= 4
  );
}
/** The player may step off only while the bus is stopped at a stop. */
export function canGetOff(bus: BusPose): boolean {
  return bus.stop >= 0;
}

/** Whether a rider appears on a particular bus arrival, keeping two slots per
 * stop. `cycle` is the loop number (it seeds the dice), `hour` the city hour
 * (0..24). Deterministic, so everyone sees the same riders. */
export function busRiderScheduled(
  cycle: number,
  stop: number,
  leaving: boolean,
  hour: number,
): boolean {
  // Commuter peaks (7-10 and 16-19) fill the work stops (0, 2): in the morning
  // people get off there and board elsewhere, in the evening the reverse. A
  // favored rider always appears, the other 65% of the time; 2:00-6:00 is
  // 12% and any other hour 45%.
  const morning = hour >= 7 && hour < 10;
  const evening = hour >= 16 && hour < 19;
  const workStop = stop === 0 || stop === 2;
  const favored = leaving === (morning ? workStop : !workStop);
  const probability =
    morning || evening
      ? favored
        ? 1
        : 0.65
      : hour >= 2 && hour < 6
        ? 0.12
        : 0.45;
  return hash2(cycle, 224 + stop * 2 + Number(leaving)) < probability;
}
