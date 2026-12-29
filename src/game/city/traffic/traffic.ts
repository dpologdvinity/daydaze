// City traffic: cars follow lanes, keep right, brake for the car ahead and for
// red lights, brake for a person in the road after a driver's reaction time
// (and hit her when she steps out too close), and turn at junctions. Pure
// and allocation-free (but for the rare hit), so the scene can step it every
// frame. Coordinates are world meters (x east, z south); a car's yaw uses the
// traffic convention: 0 faces +x and the heading is (cos yaw, -sin yaw), so
// PI/2 faces north. Cars drive on the right-hand side of each lane pair.
import type { Vec2 } from "../../core/walk.ts";
import { neighborhoodAt } from "../cells.ts";
import { hash } from "../hash.ts";
import { ROAD_EDGES, ROAD_NODES, type RoadEdge } from "../layout.ts";
import { shortest, snapToRoad } from "./taxi.ts";
import {
  DRIVER_REACTION,
  HARD_BRAKE,
  MIN_HIT_SPEED,
  carSpeedAfterHit,
} from "./carHits.ts";
import {
  BODY_LENGTH,
  BODY_MASS,
  CAR_COLORS,
  HEAVY_MIX,
  TRAFFIC_MIX,
  pickBody,
  type BodyKey,
} from "../../driving/bodies.ts";

import { cargoDamage } from "../events/courier.ts";
import { BODY_WHEELS } from "../../driving/wheels.ts";
import {
  impactDamage,
  resolveCrash,
  type CrashBody,
} from "../../driving/crash.ts";

/**
 * City traffic: cars drive one lane each way on every road edge, keep right,
 * follow the car ahead, stop at red lights, brake for the player on foot
 * once their driver has reacted (or yield to her car), and pick a
 * turn at every junction (a U-turn at the map edge). Some of them are
 * jeepneys, most of all on Little Manila's roads. Pure and allocation-free
 * per step, so the client can run it at the fixed walking rate.
 */

// ------------------------------------------------------------------ signals

export type Signal = "green" | "yellow" | "red";

/** Seconds per phase: avenue green, avenue yellow, cross green, cross yellow. */
export const SIGNAL_PHASES = [14, 3, 10, 3] as const;
/** Seconds in a whole signal cycle (30). */
const CYCLE = SIGNAL_PHASES.reduce((a, b) => a + b, 0);

/** The light for the avenue (east-west, "ew") or the cross streets (north-south,
 * "ns") at time t seconds: the other axis is red whenever this one is not. */
export function signalAt(t: number, axis: "ew" | "ns"): Signal {
  let p = ((t % CYCLE) + CYCLE) % CYCLE;
  const [ewGreen, ewYellow, nsGreen] = SIGNAL_PHASES;
  const phase =
    p < ewGreen
      ? 0
      : (p -= ewGreen) < ewYellow
        ? 1
        : p - ewYellow < nsGreen
          ? 2
          : 3;
  if (axis === "ew")
    return phase === 0 ? "green" : phase === 1 ? "yellow" : "red";
  return phase === 2 ? "green" : phase === 3 ? "yellow" : "red";
}

// -------------------------------------------------------------------- roads

/** A road segment between two nodes, with what the traffic needs: unit
 * direction, lane offset, speed limit (m/s) and which axis it runs on. */
type Edge = {
  from: Vec2;
  to: Vec2;
  fromId: string;
  toId: string;
  /** Meters from node to node. */
  length: number;
  /** Unit vector from `from` to `to`. */
  dir: Vec2;
  /** Meters from the center line to each lane's center. */
  laneOffset: number;
  speedLimit: number;
  axis: "ew" | "ns";
  /** Total road width in meters, curb to curb. */
  width: number;
};

/** The curb strip (meters) on each side is for parked cars. */
const PARKING = 2.4;

/** Road node id to its [x, z] position. */
const nodeAt = new Map(ROAD_NODES.map((n) => [n.id, n.position]));

/** Builds the traffic view of a road edge: lanes sit midway between the
 * center line and the parking strip. */
function edgeOf(e: RoadEdge): Edge {
  const from = nodeAt.get(e.from) ?? [0, 0];
  const to = nodeAt.get(e.to) ?? [0, 0];
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const length = Math.hypot(dx, dz);
  return {
    from,
    to,
    fromId: e.from,
    toId: e.to,
    length,
    dir: [dx / length, dz / length],
    laneOffset: (e.width / 2 - PARKING) / 2,
    speedLimit: e.speedLimit,
    axis: Math.abs(dx) > Math.abs(dz) ? "ew" : "ns",
    width: e.width,
  };
}

/** Every road edge, in ROAD_EDGES order (a lane's `edge` indexes this). */
export const EDGES: readonly Edge[] = ROAD_EDGES.map(edgeOf);

/** Node id to the indexes of the edges meeting there. */
const AT_NODE = new Map<string, number[]>();
EDGES.forEach((e, i) => {
  for (const id of [e.fromId, e.toId]) {
    const list = AT_NODE.get(id) ?? [];
    list.push(i);
    AT_NODE.set(id, list);
  }
});

/** Junctions with lights: nodes where three or more edges meet (a cross
 * street meeting the avenue). */
const SIGNALLED = new Set(
  [...AT_NODE].filter(([, edges]) => edges.length >= 3).map(([id]) => id),
);

/** Where the signalled junctions are, for drawing their lights. */
export function signalledJunctions(): Vec2[] {
  return [...SIGNALLED].map((id) => nodeAt.get(id) ?? [0, 0]);
}

/** Half the width (m) of the widest road meeting a node other than `edge`,
 * for the stop line. */
function crossingHalfWidth(node: string, edge: number): number {
  let w = 0;
  for (const i of AT_NODE.get(node) ?? [])
    if (i !== edge) w = Math.max(w, EDGES[i].width / 2);
  return w;
}

// --------------------------------------------------------------------- cars

/** Where a lane runs: an edge and which way along it (1 from -> to). */
type Lane = { edge: number; way: 1 | -1 };

/**
 * A taxi's errand, for a cab that is one of the traffic cars: the junctions it
 * still passes (the first is the end of its current lane), then the lane it
 * stops on, `s` meters along it. Everything else (lights, following, the
 * player) it does like any car.
 */
export type CabTrip = {
  path: string[];
  stop: { lane: Lane; s: number };
  arrived: boolean;
};

/** A jeepney is drawn procedurally; cars and heavy vehicles (an ambulance,
 * a school bus) wear a downloaded body (src/game/driving/bodies.ts). */
export type VehicleKind = "car" | "jeepney" | "heavy";

/** One vehicle in the traffic. */
export type TrafficCar = {
  kind: VehicleKind;
  /** The downloaded body this vehicle wears; a jeepney has none. */
  body: BodyKey | null;
  lane: Lane;
  /** Meters traveled along the lane from its start node. */
  s: number;
  /** Meters per second along the lane. */
  speed: number;
  /** Paint, CSS hex. */
  color: string;
  /** Picks the next turn; advances at every junction. */
  turns: number;
  /** Index in the fleet; stable, and the order the roster stays sorted in. */
  id: number;
  /** Set while crossing a junction: the lane the car is turning into. */
  next: Lane | null;
  /** Set on a taxi: where it is going and whether it has got there. */
  trip?: CabTrip;
  /** Seconds its driver has seen the player on foot in its path (0: none);
   * the brakes answer only from DRIVER_REACTION on. */
  seen: number;
  /** Seconds it stays stopped after hitting someone (0: driving on). */
  halt: number;
  /** Collision state (absent on cars that don't take part in crashes). */
  crash?: TrafficCrash;
};

/** What a collision does to a traffic car, on top of its lane pose. */
type TrafficCrash = {
  /** The car's physics body, refreshed from its pose before each contact test. */
  body: CrashBody;
  /** Meters the collision has pushed it off its lane position (x, z). */
  dx: number;
  dz: number;
  /** Meters per second the push is still moving at; decays quickly. */
  vx: number;
  vz: number;
  /** Seconds it stays stunned where it stopped after a hard crash; it only
   * drifts back to its lane once this reaches 0. */
  hold: number;
  /** Cumulative damage, 0..1. */
  damage: number;
  /** It ran a yellow or red light, so a collision there is its fault. */
  fault: boolean;
  /** Meters it has swung to the right of its heading to pass a stopped
   * crashed car ahead in its lane (0 to 2.7). */
  bypass: number;
};

/** A fresh, undamaged crash record sized for `body` (a jeepney, with no
 * body, uses its own measurements). */
function crashState(body: BodyKey | null): TrafficCrash {
  return {
    body: {
      x: 0,
      z: 0,
      yaw: 0,
      vx: 0,
      vz: 0,
      halfWidth: body
        ? Math.max(BODY_WHEELS[body].frontX, BODY_WHEELS[body].rearX) + 0.17
        : 1.1,
      halfLength: (body ? BODY_LENGTH[body] : VEHICLE_LENGTH.jeepney) / 2,
      mass: BODY_MASS[body ?? "jeepney"],
    },
    dx: 0,
    dz: 0,
    vx: 0,
    vz: 0,
    hold: 0,
    damage: 0,
    fault: false,
    bypass: 0,
  };
}

/** `alarms` counts the hard stops for a person in the road (the client
 * screeches the tires and honks on each new one). */
export type Traffic = {
  cars: TrafficCar[];
  time: number;
  alarms: number;
  /** Peak ambient vehicle contact since the previous rendered frame. */
  crashSound: { energy: number; x: number; z: number };
};

/** A car hitting the player on foot: which, how fast at contact (m/s), and
 * where it was and which way it faced. */
export type TrafficHit = {
  car: TrafficCar;
  speed: number;
  x: number;
  z: number;
  yaw: number;
};

/** Bright jeepney paint: the stripes are drawn in a second color. */
export const JEEPNEY_COLORS = [
  "#ff2f4f",
  "#ffd84f",
  "#2f8aff",
  "#ff4fb3",
  "#3fe0d0",
  "#d6d1e6",
] as const;

/** Nominal length in meters of each kind, for spacing and stopping. */
export const VEHICLE_LENGTH: Record<VehicleKind, number> = {
  car: 4.2,
  jeepney: 5.6,
  heavy: 7.2,
};
/** The share of vehicles that are jeepneys. */
const JEEPNEY_SHARE = 0.2;
/** Of the vehicles that are not jeepneys, the share that is heavy. */
const HEAVY_SHARE = 0.08;
/** Meters of clear road a driver keeps behind the car ahead. */
const GAP = 2.5;

/** How many vehicles the city runs on each quality tier, and the seed that
 * lays them out (Traffic.tsx; src/game/city/budget.ts prices the low fleet). */
export const TRAFFIC_COUNT = { low: 8, high: 22 } as const;
export const TRAFFIC_SEED = 11;

/** Meters of bumper-to-bumper road one car takes in its lane. */
export const CAR_SLOT = VEHICLE_LENGTH.car + GAP;

/**
 * Meters of lane (both ways of every road) within `radius` of `at`, sampled
 * every two meters along each road's center line: all the road traffic can
 * stand on near a point, for pricing what could be in view.
 */
export function laneMetersWithin(at: Vec2, radius: number): number {
  let near = 0;
  for (const e of EDGES) {
    const steps = Math.ceil(e.length / 2);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const x = e.from[0] + (e.to[0] - e.from[0]) * t;
      const z = e.from[1] + (e.to[1] - e.from[1]) * t;
      if (Math.hypot(x - at[0], z - at[1]) <= radius) near += e.length / steps;
    }
  }
  return near * 2;
}
/** Junction radius: the curve between lanes starts this far from the node. */
const TURN = 6;
/** Comfortable acceleration and braking, m/s². */
const ACCEL = 3;
const BRAKE = 7;

/** Meters from a lane's start node to its end node. */
function laneLength(l: Lane) {
  return EDGES[l.edge].length;
}
/** The id of the node a lane runs toward. */
function endNode(l: Lane) {
  const e = EDGES[l.edge];
  return l.way === 1 ? e.toId : e.fromId;
}

/**
 * Vehicles spread over the lanes, none near a junction: jeepneys start out on
 * Little Manila's roads and cars on the rest, then both roam the whole city.
 */
export function createTraffic(count: number, seed = 1): Traffic {
  const cars: TrafficCar[] = [];
  const lanes: Lane[] = EDGES.flatMap((_, edge) => [
    { edge, way: 1 as const },
    { edge, way: -1 as const },
  ]);
  const inManila = ({ edge }: Lane) => {
    const { from, to } = EDGES[edge];
    const mid: Vec2 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    return neighborhoodAt(mid) === "little-manila";
  };
  const starts: Record<VehicleKind, Lane[]> = {
    car: lanes.filter((l) => !inManila(l)),
    jeepney: lanes.filter(inManila),
    heavy: lanes.filter((l) => !inManila(l)),
  };
  const placed: Record<VehicleKind, number> = { car: 0, jeepney: 0, heavy: 0 };
  for (let i = 0; i < count; i++) {
    const kind: VehicleKind =
      hash(i, seed, 7) < JEEPNEY_SHARE
        ? "jeepney"
        : hash(i, seed, 13) < HEAVY_SHARE
          ? "heavy"
          : "car";
    // heavy vehicles take turns with the cars on the same lanes, so they
    // never start on top of one another
    const group: VehicleKind = kind === "heavy" ? "car" : kind;
    const own = starts[group];
    const n = placed[group]++;
    const lane = own[n % own.length];
    const round = Math.floor(n / own.length);
    const len = laneLength(lane);
    const s =
      TURN + 12 + ((round * 37 + hash(i, seed) * 20) % (len - 2 * TURN - 24));
    const paint = kind === "jeepney" ? JEEPNEY_COLORS : CAR_COLORS;
    const body =
      kind === "jeepney"
        ? null
        : pickBody(
            kind === "heavy" ? HEAVY_MIX : TRAFFIC_MIX,
            hash(seed, i, 29),
          );
    cars.push({
      kind,
      body,
      lane: { ...lane },
      s,
      speed: 0,
      color: paint[Math.floor(hash(seed, i) * paint.length)],
      turns: Math.floor(hash(i * 3, seed) * 1000),
      id: i,
      next: null,
      seen: 0,
      halt: 0,
      crash: crashState(body),
    });
  }
  return { cars, time: 0, alarms: 0, crashSound: { energy: 0, x: 0, z: 0 } };
}

/** The lane a car takes after the junction it is approaching: the next road
 * on its taxi trip, else a pseudo-random other road at the node (advancing
 * `car.turns`), or the opposite lane of the same road at a dead end. */
function chooseNext(car: TrafficCar): Lane {
  const node = endNode(car.lane);
  const trip = car.trip;
  if (trip) {
    if (trip.path[0] === node) trip.path.shift();
    const to = trip.path[0];
    if (to === undefined) return trip.stop.lane;
    const edge = (AT_NODE.get(node) ?? []).find((i) => {
      const e = EDGES[i];
      return (e.fromId === node ? e.toId : e.fromId) === to;
    });
    if (edge !== undefined)
      return { edge, way: EDGES[edge].fromId === node ? 1 : -1 };
  }
  const options = (AT_NODE.get(node) ?? []).filter((i) => i !== car.lane.edge);
  // dead end: turn around into the other lane of the same edge
  if (!options.length)
    return { edge: car.lane.edge, way: car.lane.way === 1 ? -1 : 1 };
  const edge = options[car.turns % options.length];
  car.turns += 1;
  return { edge, way: EDGES[edge].fromId === node ? 1 : -1 };
}

/** Lane center at distance s along a lane, written into out (with the
 * traffic-convention yaw of the lane's direction). */
function lanePoint(
  l: Lane,
  s: number,
  out: { x: number; z: number; yaw: number },
) {
  const e = EDGES[l.edge];
  const start = l.way === 1 ? e.from : e.to;
  const dx = e.dir[0] * l.way;
  const dz = e.dir[1] * l.way;
  // keep right: the right-hand normal of (dx, dz) with +z south is (-dz, dx)
  out.x = start[0] + dx * s - dz * e.laneOffset;
  out.z = start[1] + dz * s + dx * e.laneOffset;
  out.yaw = Math.atan2(-dz, dx);
}

/** Scratch poses for lanePose's turn curve. */
const a = { x: 0, z: 0, yaw: 0 };
const b = { x: 0, z: 0, yaw: 0 };

/**
 * A car's position and heading: on its lane, or on the curve across a
 * junction from its lane's last TURN meters into the next lane's first.
 */
function lanePose(car: TrafficCar, out: { x: number; z: number; yaw: number }) {
  const len = laneLength(car.lane);
  if (!car.next || car.s < len - TURN) {
    lanePoint(car.lane, Math.min(car.s, len), out);
    return;
  }
  // quadratic curve: end of this lane, the junction, start of the next
  const t = Math.min(1, (car.s - (len - TURN)) / (2 * TURN));
  lanePoint(car.lane, len - TURN, a);
  lanePoint(car.next, TURN, b);
  const node = nodeAt.get(endNode(car.lane)) ?? [0, 0];
  // control point: where the two lane lines would cross near the node
  const cx = (a.x + b.x) / 2 + (node[0] - (a.x + b.x) / 2) * 0.6;
  const cz = (a.z + b.z) / 2 + (node[1] - (a.z + b.z) / 2) * 0.6;
  const u = 1 - t;
  out.x = u * u * a.x + 2 * u * t * cx + t * t * b.x;
  out.z = u * u * a.z + 2 * u * t * cz + t * t * b.z;
  const tx = 2 * u * (cx - a.x) + 2 * t * (b.x - cx);
  const tz = 2 * u * (cz - a.z) + 2 * t * (b.z - cz);
  out.yaw = Math.atan2(-tz, tx);
}

/** The car's drawn pose into `out` (x, z in meters, traffic-convention yaw):
 * its lane pose plus any crash displacement and bypass swing. */
export function carPose(
  car: TrafficCar,
  out: { x: number; z: number; yaw: number },
): void {
  lanePose(car, out);
  const c = car.crash;
  if (c) {
    out.x += c.dx + Math.sin(out.yaw) * c.bypass;
    out.z += c.dz + Math.cos(out.yaw) * c.bypass;
  }
}

/** Refreshes the car's physics body from its pose and speed. The body's yaw
 * is the box convention (0 faces +z), a quarter turn from the traffic yaw;
 * its velocity is the car's plus the crash push. */
function updateCrashBody(car: TrafficCar, crash: TrafficCrash): CrashBody {
  const body = crash.body;
  carPose(car, body);
  const yaw = body.yaw;
  body.yaw += Math.PI / 2;
  body.vx = car.speed * Math.cos(yaw) + crash.vx;
  body.vz = -car.speed * Math.sin(yaw) + crash.vz;
  return body;
}

/**
 * Takes a resolved contact back into a car: keeps the displacement the
 * resolver gave its body (from where it stood, x/z, to where it ended up) and,
 * for a contact with positive `energy`, its new push. A hard one (over 500)
 * damages it, stuns it for 8 s, stops it and (when `audible` and it was not
 * already stunned) raises the alarm count for the client to screech and honk.
 */
function applyCrash(
  t: Traffic,
  car: TrafficCar,
  crash: TrafficCrash,
  x: number,
  z: number,
  energy: number,
  audible = true,
): void {
  const { body } = crash;
  crash.dx += body.x - x;
  crash.dz += body.z - z;
  if (energy <= 0) return;
  const damage = impactDamage(crash.damage, energy);
  if (energy > 500) {
    if (crash.hold === 0 && audible) t.alarms++;
    crash.damage = damage;
    crash.hold = 8;
    car.speed = 0;
  }
  crash.vx = body.vx - car.speed * Math.sin(body.yaw);
  crash.vz = body.vz - car.speed * Math.cos(body.yaw);
}

/** What a frame of player-versus-traffic contact adds up to; reset by
 * crashWithTraffic. */
export type CrashReport = {
  /** Total crash energy of every contact this frame. */
  energy: number;
  /** The part of it the player is charged for: contacts where the other car
   * was not running a light and the player was closing at least as fast. */
  faultEnergy: number;
  /** Traffic cars within 25 m of the player, not counting the one hit. */
  witnesses: number;
  /** Cargo health lost (percentage points) across the contacts. */
  cargoDamage: number;
};

/** Apply contacts between the player's car and the live ambient fleet,
 * summing their energy into `report` and pushing each hit car. `canSeparate`
 * says whether the player may be moved out of the overlap; if not (pinned
 * by a curb or parked car) the traffic car takes the whole separation. */
export function crashWithTraffic(
  t: Traffic,
  player: CrashBody,
  report: CrashReport,
  canSeparate?: (fromX: number, fromZ: number, body: CrashBody) => boolean,
): void {
  report.energy = 0;
  report.faultEnergy = 0;
  report.witnesses = 0;
  report.cargoDamage = 0;
  for (const car of t.cars) {
    const c = car.crash;
    if (!c) continue;
    const npc = updateCrashBody(car, c);
    const { x, z, vx: npcVx, vz: npcVz } = npc;
    if ((x - player.x) ** 2 + (z - player.z) ** 2 < 25 ** 2) report.witnesses++;
    const { x: playerX, z: playerZ, vx, vz } = player;
    const energy = resolveCrash(player, npc);
    if (
      canSeparate &&
      (player.x !== playerX || player.z !== playerZ) &&
      !canSeparate(playerX, playerZ, player)
    ) {
      // The player is pinned by a curb or parked car: transfer its share of
      // the separation to the movable traffic car.
      npc.x += playerX - player.x;
      npc.z += playerZ - player.z;
      player.x = playerX;
      player.z = playerZ;
    }
    applyCrash(t, car, c, x, z, energy);
    if (energy <= 0) continue;
    report.energy += energy;
    const nx = vx - player.vx;
    const nz = vz - player.vz;
    report.cargoDamage += cargoDamage(Math.hypot(nx, nz));
    // Compare pre-impact speeds toward the contact along the impulse axis.
    if (!c.fault && vx * nx + vz * nz >= -(npcVx * nx + npcVz * nz)) {
      report.faultEnergy += energy;
    }
  }
  if (report.energy > 0) report.witnesses = Math.max(0, report.witnesses - 1);
}

/** Moves a car's crash push forward by `dt` seconds: it slides on its
 * velocity, which dies away fast (exp(-8 dt)), and once the stun is over it
 * eases back to its lane (exp(-1.5 dt)). */
function advanceCrash(c: TrafficCrash, dt: number): void {
  c.hold = Math.max(0, c.hold - dt);
  c.dx += c.vx * dt;
  c.dz += c.vz * dt;
  const braking = Math.exp(-8 * dt);
  c.vx *= braking;
  c.vz *= braking;
  if (c.hold === 0) {
    const recenter = Math.exp(-1.5 * dt);
    c.dx *= recenter;
    c.dz *= recenter;
  }
}

/** Tests pairs of traffic cars for contact, but only pairs where one is at
 * fault, stunned or swinging around a crash. Records the loudest audible one
 * (within 45 m of `observer`, if any; over 500 energy) in `t.crashSound`. */
function crashBetweenDrivers(t: Traffic, observer: Vec2 | null): void {
  for (let i = 0; i < t.cars.length; i++) {
    const first = t.cars[i];
    const a = first.crash;
    if (!a) continue;
    for (let j = i + 1; j < t.cars.length; j++) {
      const second = t.cars[j];
      const b = second.crash;
      if (
        !b ||
        !(a.fault || b.fault || a.hold || b.hold || a.bypass || b.bypass)
      )
        continue;
      const x = updateCrashBody(first, a);
      const y = updateCrashBody(second, b);
      const ax = x.x;
      const az = x.z;
      const bx = y.x;
      const bz = y.z;
      const energy = resolveCrash(x, y);
      const audible =
        !observer ||
        (ax - observer[0]) ** 2 + (az - observer[1]) ** 2 < 45 ** 2;
      if (audible && energy > Math.max(500, t.crashSound.energy)) {
        t.crashSound.energy = energy;
        t.crashSound.x = (ax + bx) / 2;
        t.crashSound.z = (az + bz) / 2;
      }
      applyCrash(t, first, a, ax, az, energy, audible);
      applyCrash(t, second, b, bx, bz, energy, audible);
    }
  }
}

/** Scratch pose shared by the per-car helpers below. */
const pose = { x: 0, z: 0, yaw: 0 };

/** Free road ahead of a car, in meters, up to `look`: the gap to the nearest
 * vehicle ahead (in its lane, in the lane it is turning into, or turning into
 * the same lane ahead of it) less both half-lengths and GAP. Also decides
 * whether the car swings around a stunned crashed car ahead, raising
 * `crash.bypass` at 1.5 m/s while it passes and lowering it at 1 m/s. */
function headroom(
  t: Traffic,
  car: TrafficCar,
  look: number,
  dt: number,
): number {
  let room = look;
  let passing = false;
  for (const other of t.cars) {
    if (other === car) continue;
    let ahead = Infinity;
    if (other.lane.edge === car.lane.edge && other.lane.way === car.lane.way)
      ahead = other.s - car.s;
    else if (
      car.next &&
      other.lane.edge === car.next.edge &&
      other.lane.way === car.next.way
    )
      ahead = laneLength(car.lane) - car.s + other.s;
    else if (
      car.next &&
      other.next &&
      other.next.edge === car.next.edge &&
      other.next.way === car.next.way
    )
      // both turning into the same lane: the one nearer it goes first
      ahead = laneLength(car.lane) - car.s - (laneLength(other.lane) - other.s);
    if (
      car.crash &&
      other.crash &&
      other.crash.hold > 0 &&
      other.lane.edge === car.lane.edge &&
      other.lane.way === car.lane.way &&
      ahead > -6 &&
      ahead < 14 &&
      !other.next &&
      !car.next &&
      car.speed < 6
    ) {
      passing = true;
      if (car.crash.bypass >= 2.65) continue;
    }
    // s is each vehicle's center: half of each length lies between them
    const bumpers = (VEHICLE_LENGTH[car.kind] + VEHICLE_LENGTH[other.kind]) / 2;
    if (ahead > 0) room = Math.min(room, ahead - bumpers - GAP);
  }
  const c = car.crash;
  if (c && c.hold === 0) {
    c.bypass = passing
      ? Math.min(2.7, c.bypass + 1.5 * dt)
      : Math.max(0, c.bypass - dt);
    if (c.bypass > 0) room = Math.min(room, 1);
  }
  return room;
}

/** Meters to the stop line of the red or yellow light ahead (it may be
 * negative just past the line), or Infinity when the car needs not stop
 * (no signal, green, already across, or too fast to stop comfortably on
 * yellow). With `mistakes`, a few drivers run a yellow and are marked at
 * fault. */
function lightRoom(t: Traffic, car: TrafficCar, mistakes: boolean): number {
  const node = endNode(car.lane);
  if (!SIGNALLED.has(node)) {
    if (car.crash) car.crash.fault = false;
    return Infinity;
  }
  const e = EDGES[car.lane.edge];
  const light = signalAt(t.time, e.axis);
  const stopAt =
    laneLength(car.lane) - crossingHalfWidth(node, car.lane.edge) - 1.5;
  const room = stopAt - car.s;
  const c = car.crash;
  if (
    mistakes &&
    c &&
    room > -25 &&
    room < car.speed * 1.5 &&
    ((light === "yellow" && hash(car.id, car.turns, 903) < 0.045) || c.fault)
  ) {
    c.fault = true;
    return Infinity;
  }
  if (c) c.fault = false;
  if (room < -0.5) return Infinity; // already over the line: clear the junction
  // yellow: stop only if there is room to stop comfortably
  if (light === "green") return Infinity;
  if (
    light === "yellow" &&
    car.speed * car.speed > 2 * BRAKE * 0.6 * Math.max(room, 0)
  )
    return Infinity;
  return room;
}

/** Meters of room before another vehicle (`player` is the [x, z] of the
 * player's car, the bus or the food truck; null for none) if it stands within
 * 14 m ahead of the car and 1.8 m of its line, else Infinity; measured from
 * the car's nose with a 1.5 m margin. */
function playerRoom(car: TrafficCar, player: Vec2 | null): number {
  if (!player) return Infinity;
  carPose(car, pose);
  const fx = Math.cos(pose.yaw);
  const fz = -Math.sin(pose.yaw);
  const px = player[0] - pose.x;
  const pz = player[1] - pose.z;
  const along = px * fx + pz * fz;
  const across = Math.abs(-px * fz + pz * fx);
  if (along < 0 || along > 14 || across > 1.8) return Infinity;
  return along - VEHICLE_LENGTH[car.kind] / 2 - 1.5;
}

/** How far ahead a driver watches for someone in the road, meters. */
const LOOK = 45;
/** Half a car's width plus a person's (m), for contact; a driver brakes for
 * anyone within SEEN_HALF_WIDTH of the car's line, a little wider than that. */
const CONTACT_HALF_WIDTH = 1.25;
const SEEN_HALF_WIDTH = 1.8;
/** Seconds a car stands after hitting someone: the driver's shout. */
const HALT_AFTER_HIT = 4;
/** A hard stop from this speed (m/s) screeches. */
const ALARM_SPEED = 4;

/**
 * Where the person at `at` is from the car: meters ahead of its center
 * along its heading, and meters to the side, into `out`.
 */
function relative(
  car: TrafficCar,
  at: Vec2,
  out: { along: number; across: number },
) {
  carPose(car, pose);
  const fx = Math.cos(pose.yaw);
  const fz = -Math.sin(pose.yaw);
  const px = at[0] - pose.x;
  const pz = at[1] - pose.z;
  out.along = px * fx + pz * fz;
  out.across = Math.abs(-px * fz + pz * fx);
}

/** Scratch result for `relative`. */
const rel = { along: 0, across: 0 };

/** Meters left before a cab's stopping place, Infinity if it is not on its
 * last lane yet (or it is no cab). */
function stopRoom(car: TrafficCar): number {
  const trip = car.trip;
  if (
    !trip ||
    trip.path.length > 0 ||
    car.lane.edge !== trip.stop.lane.edge ||
    car.lane.way !== trip.stop.lane.way
  )
    return Infinity;
  return trip.stop.s - car.s;
}

/**
 * Sets the simulation clock to the shared wall time (seconds), so the lights,
 * which read `t.time`, agree between players. The client calls it every frame:
 * dropped frames would otherwise let the lights drift. The cars themselves
 * are kept together by trafficSync.ts in this folder.
 */
export function syncClock(t: Traffic, wall: number): void {
  t.time = wall;
}

/**
 * Meters ahead of the car's center (up to LOOK) at which `p` stands in its view, or
 * Infinity when she is behind it, too far or off to the side.
 */
function inView(car: TrafficCar, p: Vec2): number {
  relative(car, p, rel);
  const half = VEHICLE_LENGTH[car.kind] / 2;
  if (rel.along < -half || rel.along > LOOK || rel.across > SEEN_HALF_WIDTH)
    return Infinity;
  return rel.along;
}

/**
 * Room before the nearest person on foot (the local player, or a remote
 * player the server shows us), once the driver has seen her for a reaction
 * time (a car at rest sees her at once); counts the seeing in `car.seen` and
 * an alarm on the moment the brakes bite hard.
 */
function walkerRoom(
  t: Traffic,
  car: TrafficCar,
  walker: Vec2 | null,
  others: readonly Vec2[],
  dt: number,
): number {
  let along = walker ? inView(car, walker) : Infinity;
  for (const other of others) along = Math.min(along, inView(car, other));
  if (along === Infinity) {
    car.seen = 0;
    return Infinity;
  }
  const half = VEHICLE_LENGTH[car.kind] / 2;
  const was = car.seen;
  car.seen += dt;
  if (car.seen < DRIVER_REACTION && car.speed >= MIN_HIT_SPEED) return Infinity;
  if (was < DRIVER_REACTION && car.speed > ALARM_SPEED) t.alarms++;
  return along - half - 1.5;
}

/** The hit, if the player on foot is inside the car's outline now and the car
 * is moving fast enough to matter. Allocates only on a hit. */
function contact(
  t: Traffic,
  car: TrafficCar,
  walker: Vec2 | null,
): TrafficHit | null {
  // a car stopping after a hit is still on her: that is the same hit
  if (!walker || car.speed < MIN_HIT_SPEED || car.halt > 0) return null;
  relative(car, walker, rel);
  const half = VEHICLE_LENGTH[car.kind] / 2;
  if (rel.along < -half || rel.along > half + 0.3) return null;
  if (rel.across > CONTACT_HALF_WIDTH) return null;
  // a driver who hits someone has seen her, whatever happened before, and
  // stamps on the brakes now if not already
  if (car.seen < DRIVER_REACTION) t.alarms++;
  car.seen = Math.max(car.seen, DRIVER_REACTION);
  car.halt = HALT_AFTER_HIT;
  const speed = car.speed;
  // the hit takes most of its speed at once: it stops short of where she lands
  car.speed = carSpeedAfterHit(speed);
  return { car, speed, x: pose.x, z: pose.z, yaw: pose.yaw };
}

/**
 * A hit this car made on another player's screen, `age` seconds ago, at
 * `speed` m/s: it stops as the car that hit her did, for what is left of its
 * halt. Says whether it did (not when the halt is already over).
 */
export function haltCar(car: TrafficCar, speed: number, age: number): boolean {
  const left = HALT_AFTER_HIT - Math.max(0, age);
  if (!(left > 0)) return false;
  car.seen = Math.max(car.seen, DRIVER_REACTION);
  car.halt = Math.max(car.halt, left);
  car.speed = Math.min(car.speed, carSpeedAfterHit(speed));
  return true;
}

/** Default for `others`: nobody else on foot. */
const NO_WALKERS: readonly Vec2[] = [];

/**
 * Advances every car by dt seconds at simulation time t.time + dt. The
 * player on foot is braked for like a person, after the driver's reaction
 * time and at a real stopping distance; `playerInCar` says she is driving,
 * and then traffic yields to her car as it always has (car-on-car crashes
 * are their own rules). `others` are remote players on foot: cars brake for
 * them like for her, but only she can be hit (a remote player's own client
 * decides her hits). `bus` and `truck` are the [x, z] of the local bus and
 * food truck, which cars give room to (3 m and 2 m extra). With `mistakes`
 * some drivers run yellow lights and cars may crash into each other,
 * audibly for an `observer` within 45 m. Returns a car that hit her on foot,
 * if one did.
 */
export function stepTraffic(
  t: Traffic,
  dt: number,
  player: Vec2 | null,
  bus: Vec2 | null = null,
  truck: Vec2 | null = null,
  playerInCar = false,
  mistakes = false,
  observer: Vec2 | null = null,
  others: readonly Vec2[] = NO_WALKERS,
): TrafficHit | null {
  t.time += dt;
  const walker = playerInCar ? null : player;
  let hit: TrafficHit | null = null;
  for (const car of t.cars) {
    if (car.crash) {
      advanceCrash(car.crash, dt);
      if (car.crash.hold > 0) continue;
    }
    const len = laneLength(car.lane);
    // a cab on its last lane stops short of the junction: no turn to pick
    if (!car.next && car.s > len - TURN - 20 && stopRoom(car) === Infinity)
      car.next = chooseNext(car);
    const limit = EDGES[car.lane.edge].speedLimit;
    const person = walkerRoom(t, car, walker, others, dt);
    const room = Math.min(
      headroom(t, car, 60, dt),
      lightRoom(t, car, mistakes),
      playerInCar ? playerRoom(car, player) : Infinity,
      playerRoom(car, bus) - 3,
      playerRoom(car, truck) - 2,
      stopRoom(car),
    );
    // the speed from which the car can still stop within `room`
    const safe = room <= 0 ? 0 : Math.sqrt(2 * BRAKE * room * 0.8);
    // for a person in the road, as hard as the brakes go
    const urgent = person <= 0 ? 0 : Math.sqrt(2 * HARD_BRAKE * person);
    // after a hit the driver stops dead and stays put a moment
    if (car.halt > 0) car.halt = Math.max(0, car.halt - dt);
    const stopping = car.halt > 0 ? 0 : urgent;
    const target = Math.min(limit, safe, stopping);
    const brake = stopping < safe ? HARD_BRAKE : BRAKE;
    car.speed =
      car.speed < target
        ? Math.min(target, car.speed + ACCEL * dt)
        : Math.max(target, car.speed - brake * dt);
    car.s += car.speed * dt;
    hit ??= contact(t, car, walker);
    const trip = car.trip;
    if (trip && !trip.arrived && stopRoom(car) < 0.5 && car.speed < 1.5) {
      trip.arrived = true;
      car.speed = 0;
    }
    // past the junction curve: now on the next lane
    if (car.next && car.s >= len + TURN) {
      car.s = car.s - len;
      car.lane = car.next;
      car.next = null;
    }
  }
  if (mistakes) crashBetweenDrivers(t, observer);
  return hit;
}

// ------------------------------------------------------------------- taxis

/** Index into EDGES of the road joining nodes `a` and `b` (either order), or -1. */
const edgeBetween = (a: string, b: string): number =>
  EDGES.findIndex(
    (e) => (e.fromId === a && e.toId === b) || (e.fromId === b && e.toId === a),
  );

/** Keep a stopping place clear of the junction curves at both ends. */
const clampStop = (lane: Lane, s: number) =>
  Math.max(TURN + 2, Math.min(laneLength(lane) - TURN - 3, s));

/** Meters along `lane` of the point `p` on its edge's center line. */
function sAlong(lane: Lane, p: Vec2): number {
  const e = EDGES[lane.edge];
  const start = lane.way === 1 ? e.from : e.to;
  return Math.hypot(p[0] - start[0], p[1] - start[1]);
}

/** Meters up the lane a hailed cab starts (never inside the junction curve):
 * close enough to arrive in seconds, even on a slow device, yet seen rolling
 * in. */
const CAB_RUN_IN = 25;

/**
 * A taxi that pulls up beside `rider` at `curb` (a road center-line point):
 * it comes along the lane on the rider's side of the road and stops at the
 * curb. Push it onto `Traffic.cars`; `trip.arrived` turns true when it is there.
 */
export function cabAtCurb(id: number, curb: Vec2, rider: Vec2): TrafficCar {
  const snap = snapToRoad(curb);
  const edge = edgeBetween(snap.from, snap.to);
  const e = EDGES[edge];
  // keeping right, the lane whose right-hand side faces the rider
  const way =
    (rider[0] - curb[0]) * -e.dir[1] + (rider[1] - curb[1]) * e.dir[0] >= 0
      ? 1
      : -1;
  const lane: Lane = { edge, way };
  const s = clampStop(lane, sAlong(lane, curb));
  return {
    kind: "car",
    body: "taxi",
    lane,
    s: Math.max(TURN, s - CAB_RUN_IN),
    speed: 0,
    color: "#ffd84f",
    turns: 0,
    id,
    next: null,
    seen: 0,
    halt: 0,
    crash: crashState("taxi"),
    trip: { path: [], stop: { lane, s }, arrived: false },
  };
}

/**
 * Sends a stopped cab to the road beside `dest`: through the junctions of the
 * shortest way, then onto the dest edge's lane and a stop at its point.
 */
export function cabToward(car: TrafficCar, dest: Vec2): void {
  const snap = snapToRoad(dest);
  const edge = edgeBetween(snap.from, snap.to);
  const first = endNode(car.lane);
  let best: { ids: string[]; end: string } | null = null;
  let bestCost = Infinity;
  for (const end of [snap.from, snap.to]) {
    const { ids, length } = shortest(first, end);
    const at = nodeAt.get(end) ?? snap.point;
    const cost =
      length + Math.hypot(at[0] - snap.point[0], at[1] - snap.point[1]);
    if (ids.length && cost < bestCost) {
      bestCost = cost;
      best = { ids, end };
    }
  }
  if (!best) throw new Error("No road connects the cab to the destination");
  const lane: Lane = { edge, way: EDGES[edge].fromId === best.end ? 1 : -1 };
  car.trip = {
    path: best.ids,
    stop: { lane, s: clampStop(lane, sAlong(lane, snap.point)) },
    arrived: false,
  };
}
