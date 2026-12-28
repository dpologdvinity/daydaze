// Line 1: a deterministic street loop. Timetable and poses share the same
// arc-length path, so signs stay exact even after a tab sleeps or frames drop.
import { hash2 } from "../hash.ts";
import { streetLoop, type StreetPose } from "./streetLoop.ts";
import type { Vec2 } from "../../core/walk.ts";

export const BUS_DWELL = 10;
const SPEED = 9;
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

/** Fare information fixtures stand behind the walking lane at each stop. The ticket terminals face along the sidewalk toward passengers. */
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
export const TRANSIT_MACHINE_BLOCKERS: readonly (readonly Vec2[])[] =
  TRANSIT_MACHINES.map(({ kind, at, yaw }) => {
    // Bounds match the normalized full-size models, rotated about their bases.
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

// Rounded junctions stay on the streets; all allocation happens at module load.
const corners: readonly Vec2[][] = [
  [[67.7, 4.7]],
  [[67.7, -260.5]],
  [[-67.7, -260.5]],
  [[-67.7, 4.7]],
];
const route = streetLoop(BUS_STOPS, corners, BUS_DWELL, SPEED);
export const BUS_CYCLE = route.cycle;
export type BusPose = StreetPose;
export const busAt = route.at;
const phase = route.phase;
const ARRIVALS = route.arrivals;

/** A stop's position in the repeating timetable, including its dwell. */
export function busStopPhase(seconds: number, stop: number): number {
  const elapsed = phase(seconds) - ARRIVALS[stop];
  return elapsed > -1e-9 ? Math.max(0, elapsed) : elapsed + BUS_CYCLE;
}

/** Two visible riders per stop: one boards, one leaves at each arrival. */
export function busRiderAt(
  seconds: number,
  stop: number,
  leaving: boolean,
  out: BusPose,
): boolean {
  const t = busStopPhase(seconds, stop);
  const s = BUS_STOPS[stop];
  const walk = 4;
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

/** Zero while doors are open; otherwise seconds until this stop's next arrival. */
export function nextBusIn(seconds: number, stop: number): number {
  const t = phase(seconds),
    arrival = ARRIVALS[stop];
  if (t >= arrival && t < arrival + BUS_DWELL) return 0;
  return (arrival - t + BUS_CYCLE) % BUS_CYCLE;
}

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
export function canGetOff(bus: BusPose): boolean {
  return bus.stop >= 0;
}

/** Whether a rider appears on a particular bus arrival, keeping two slots per stop. */
export function busRiderScheduled(
  cycle: number,
  stop: number,
  leaving: boolean,
  hour: number,
): boolean {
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
