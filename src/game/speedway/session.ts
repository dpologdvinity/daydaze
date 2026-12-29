// Driving sessions the client runs at a fixed tick: a Speedway race, a bumper
// car game or your own car on the city streets. Sessions are mutated in place
// by stepSession, and each keeps the previous tick so the renderer can
// interpolate. hudOf turns any session into what the HUD shows.

import { cargoDamage } from "../city/events/courier.ts";
import type { CarMods } from "../city/traffic/drive.ts";
import { TICK_HZ, type StepClock } from "../driving/fixedStep.ts";
import type { CarImpact, CarInput, CarSpec, CarState } from "../driving/car.ts";
import {
  collisionMoveFits,
  parkedMoveFits,
  stepCityCar,
  type ParkedImpact,
} from "../city/traffic/drive.ts";
import { BODY_MASS, bodyOfCar } from "../driving/bodies.ts";
import { impactDamage, type CrashBody } from "../driving/crash.ts";
import {
  crashWithTraffic,
  type CrashReport,
  type Traffic,
} from "../city/traffic/traffic.ts";
import { TANK_RANGE } from "../city/traffic/gasStations.ts";
import type { Vec2 } from "../core/walk.ts";
import { stepBumpers, type Bumper } from "./bumper.ts";
import { type BotSkill } from "./bots.ts";
import { createRace, standings, stepRace, type Race } from "./race.ts";
import type { Track } from "./track.ts";

/** Milliseconds per fixed tick. */
const TICK_MS = 1000 / TICK_HZ;
/** Laps in every Speedway race. */
const RACE_LAPS = 3;
/** Cars in a bumper game, the player included. */
const BUMPER_CARS = 6;

/** One time-trial race. `prev` is the tick before `race`, for interpolation. */
export type RaceSession = {
  kind: "race";
  track: Track;
  race: Race;
  prev: Race;
  ticks: number;
  clock: StepClock;
};

/** One bumper car game. `prev` is the tick before `cars`, for interpolation. */
export type BumperSession = {
  kind: "bumpers";
  cars: readonly Bumper[];
  prev: readonly Bumper[];
  ticks: number;
  clock: StepClock;
};

/** Your own car out on the city streets. `traffic` is refreshed by the
 * client each frame with route-vehicle and event-car obstacle points. */
export type CitySession = {
  kind: "city";
  /** The car as bought; `roadSpec` is this plus damage and weather. */
  spec: CarSpec;
  color: string;
  /** Rims, underglow and tint, as the car was parked with. */
  mods: CarMods;
  car: CarState;
  prev: CarState;
  traffic: [number, number][];
  /** Moving traffic to crash into; null when none is simulated. */
  fleet: Traffic | null;
  /** Set when the city traffic frame has already advanced this session. */
  trafficAlpha: number | null;
  /** Accumulated body damage, 0..1; heavy damage slows and pulls the car. */
  damage: number;
  /** Per-tick working copy of `spec` with damage and wetness applied. */
  roadSpec: CarSpec;
  /** Road wetness, 0..1, updated with the city's weather. */
  wetness: number;
  /** Reused per-tick input after fuel and damage adjustments. */
  pedals: CarInput;
  /** The car as a rigid body for traffic collisions (reused, mutated). */
  contact: CrashBody;
  /** Reused scratch result of the last traffic collision. */
  report: CrashReport;
  parkedImpact: ParkedImpact;
  /** Strongest parked-car impact in joules since the client played its sound. */
  parkedCrashSound: number;
  /** Whether that parked-car impact was a sideways scrape. */
  parkedCrashScrape: boolean;
  /** Strongest moving-vehicle impact since the previous rendered frame. */
  trafficCrashSound: number;
  /** Sideways slide velocity from collisions, m/s (decays 6% per tick). */
  slideX: number;
  slideZ: number;
  /** Wanted-level heat earned from at-fault crashes and fleeing the scene. */
  crashHeat: number;
  /** Courier cargo damage accumulated while driving. */
  cargoDamage: number;
  roadImpact: CarImpact;
  /** Set by an impact hard enough to hurt the driver (4500 J or more). */
  injuryImpact: boolean;
  /** The at-fault crash scene being waited out, or null. */
  incident: {
    x: number;
    z: number;
    safeTicks: number;
    witnesses: number;
  } | null;
  /** Storage `incident` points at, so a crash allocates nothing. */
  incidentBuffer: {
    x: number;
    z: number;
    safeTicks: number;
    witnesses: number;
  };
  /** Two reusable position arrays swapped each tick (no per-tick allocation). */
  positions: [[number, number], [number, number]];
  /** The tank, 0..1; an empty tank won't take the gas pedal. */
  fuel: number;
  ticks: number;
  clock: StepClock;
};

/** Any driving session; switch on `kind`. */
export type Session = RaceSession | BumperSession | CitySession;

/**
 * Puts your car on the street at `at` facing `yaw`, stopped. `fuel` is the
 * tank, 0..1; `mods` are the car's cosmetic upgrades.
 */
export function startCity(
  spec: CarSpec,
  color: string,
  at: Vec2,
  yaw: number,
  fuel = 1,
  mods: CarMods = {},
  damage = 0,
): CitySession {
  const car: CarState = { position: at, yaw, speed: 0 };
  return {
    kind: "city",
    spec,
    color,
    mods,
    car,
    prev: car,
    traffic: [],
    fleet: null,
    trafficAlpha: null,
    damage,
    roadSpec: { ...spec },
    wetness: 0,
    pedals: { throttle: 0, brake: 0, steer: 0 },
    contact: {
      x: at[0],
      z: at[1],
      vx: 0,
      vz: 0,
      yaw,
      mass: BODY_MASS[bodyOfCar(spec.id) ?? "sedan"],
      halfWidth: spec.width / 2,
      halfLength: spec.length / 2,
    },
    report: { energy: 0, faultEnergy: 0, witnesses: 0, cargoDamage: 0 },
    parkedImpact: { x: 0, z: 0, speed: 0 },
    parkedCrashSound: 0,
    parkedCrashScrape: false,
    trafficCrashSound: 0,
    slideX: 0,
    slideZ: 0,
    crashHeat: 0,
    cargoDamage: 0,
    roadImpact: { deltaV: 0 },
    injuryImpact: false,
    incident: null,
    incidentBuffer: { x: 0, z: 0, safeTicks: 0, witnesses: 0 },
    positions: [
      [0, 0],
      [0, 0],
    ],
    fuel,
    ticks: 0,
    clock: { accumulator: 0 },
  };
}

/** Starts a 3-lap race against `bots` bots of one skill, its clock at 0. */
export function startRace(
  track: Track,
  spec: CarSpec,
  bots: number,
  skill: BotSkill,
  botSpec: CarSpec = spec,
): RaceSession {
  const race = createRace(track, RACE_LAPS, spec, bots, skill, 0, botSpec);
  return {
    kind: "race",
    track,
    race,
    prev: race,
    ticks: 0,
    clock: { accumulator: 0 },
  };
}

/**
 * Starts a bumper car game: six cars in a 5 m ring, each facing along the ring,
 * the player first.
 */
export function startBumpers(): BumperSession {
  const cars: Bumper[] = Array.from({ length: BUMPER_CARS }, (_, i) => {
    const a = (i / BUMPER_CARS) * Math.PI * 2;
    return {
      id: i === 0 ? "player" : `bot-${i}`,
      state: {
        position: [5 * Math.cos(a), 5 * Math.sin(a)],
        yaw: a + Math.PI / 2,
        speed: 0,
      },
      isPlayer: i === 0,
      hits: 0,
    };
  });
  return {
    kind: "bumpers",
    cars,
    prev: cars,
    ticks: 0,
    clock: { accumulator: 0 },
  };
}

/** True when moving the body here hits no wall or parked car. */
function playerSeparationFits(
  fromX: number,
  fromZ: number,
  body: CrashBody,
): boolean {
  const position: Vec2 = [body.x, body.z];
  return (
    collisionMoveFits(position, body.halfWidth) &&
    parkedMoveFits(
      { width: body.halfWidth * 2, length: body.halfLength * 2 },
      { position: [fromX, fromZ], yaw: body.yaw, speed: 0 },
      { position, yaw: body.yaw, speed: 0 },
    )
  );
}

/** Books a parked-car impact: cargo and body damage, injury, crash sound. */
function recordParkedImpact(
  s: CitySession,
  speed: number,
  scrape = false,
): void {
  const energy = 0.5 * s.contact.mass * speed * speed;
  s.cargoDamage += cargoDamage(speed);
  s.damage = impactDamage(s.damage, energy);
  if (energy >= 4500) s.injuryImpact = true;
  if (energy > Math.max(500, s.parkedCrashSound)) {
    s.parkedCrashSound = energy;
    s.parkedCrashScrape = scrape;
  }
}

/**
 * One city tick: apply damage, wetness and fuel to the pedals, drive, then
 * resolve parked-car and traffic collisions and any crash scene.
 */
function stepCityCollision(s: CitySession, input: CarInput): void {
  const heavy = s.damage >= 0.65 ? s.damage : 0;
  s.roadSpec.topSpeed = s.spec.topSpeed * (1 - 0.42 * heavy);
  const wetness = Number.isFinite(s.wetness)
    ? Math.max(0, Math.min(1, s.wetness))
    : 0;
  s.roadSpec.brake = s.spec.brake * (1 - 0.35 * wetness);
  s.roadSpec.grip = s.spec.grip * (1 - 0.3 * wetness);
  s.pedals.throttle = s.fuel > 0 ? input.throttle : 0;
  s.pedals.brake = input.brake;
  s.pedals.steer = input.steer + 0.14 * heavy;
  s.car = stepCityCar(
    s.roadSpec,
    s.car,
    s.pedals,
    s.traffic,
    s.parkedImpact,
    s.roadImpact,
  );
  s.cargoDamage += cargoDamage(s.roadImpact.deltaV);
  recordParkedImpact(s, s.parkedImpact.speed);
  const car = s.car;
  const fleet = s.fleet;
  if (fleet) {
    const body = s.contact;
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const position =
      s.prev.position === s.positions[0] ? s.positions[1] : s.positions[0];
    position[0] = car.position[0] + s.slideX / TICK_HZ;
    position[1] = car.position[1] + s.slideZ / TICK_HZ;
    if (s.slideX !== 0 || s.slideZ !== 0) {
      const parkedFits = parkedMoveFits(
        s.spec,
        car,
        { ...car, position },
        s.parkedImpact,
      );
      if (!parkedFits) {
        recordParkedImpact(
          s,
          Math.max(
            0,
            s.slideX * s.parkedImpact.x + s.slideZ * s.parkedImpact.z,
          ),
          true,
        );
      }
      if (!parkedFits || !collisionMoveFits(position, body.halfWidth)) {
        position[0] = car.position[0];
        position[1] = car.position[1];
        s.slideX = s.slideZ = 0;
      }
    }
    body.x = position[0];
    body.z = position[1];
    body.yaw = car.yaw;
    body.vx = car.speed * fx + s.slideX;
    body.vz = car.speed * fz + s.slideZ;
    crashWithTraffic(fleet, body, s.report, playerSeparationFits);
    position[0] = body.x;
    position[1] = body.z;
    car.position = position;
    car.speed = body.vx * fx + body.vz * fz;
    s.slideX = (body.vx - car.speed * fx) * 0.94;
    s.slideZ = (body.vz - car.speed * fz) * 0.94;
    const { energy, faultEnergy, witnesses } = s.report;
    if (energy > 500)
      s.trafficCrashSound = Math.max(s.trafficCrashSound, energy);
    s.cargoDamage += s.report.cargoDamage;
    s.damage = impactDamage(s.damage, energy);
    if (energy >= 4500) s.injuryImpact = true;
    if (faultEnergy >= 4500) {
      const incident = s.incidentBuffer;
      incident.x = body.x;
      incident.z = body.z;
      incident.safeTicks = 0;
      incident.witnesses = Math.min(4, witnesses);
      s.incident = incident;
      s.crashHeat += 12 + 3 * incident.witnesses;
    }
  }
  stepCrashScene(s, car.position[0], car.position[1], Math.abs(car.speed) < 1);
}

/**
 * Ticks an at-fault crash scene. Staying within 24 m and stopped for 5 s
 * clears it; driving off adds heat. Works on foot too (`x`, `z` and `stopped`
 * describe the driver, not the car).
 */
export function stepCrashScene(
  s: CitySession,
  x: number,
  z: number,
  stopped: boolean,
): void {
  const incident = s.incident;
  if (!incident) return;
  if (Math.hypot(x - incident.x, z - incident.z) > 24) {
    s.crashHeat += 35 + 3 * incident.witnesses;
    s.incident = null;
  } else {
    incident.safeTicks = stopped ? incident.safeTicks + 1 : 0;
    if (incident.safeTicks >= 5 * TICK_HZ) s.incident = null;
  }
}

/** Advances one fixed tick. `input` is the player's controls for this tick. */
export function stepSession(session: Session, input: CarInput): void {
  session.ticks++;
  if (session.kind === "race") {
    session.prev = session.race;
    session.race = stepRace(session.race, input, session.ticks * TICK_MS);
  } else if (session.kind === "city") {
    session.prev = session.car;
    stepCityCollision(session, input);
    const [ax, az] = session.prev.position;
    const [bx, bz] = session.car.position;
    session.fuel = Math.max(
      0,
      session.fuel - Math.hypot(bx - ax, bz - az) / TANK_RANGE,
    );
  } else {
    session.prev = session.cars;
    session.cars = stepBumpers(session.cars, input, session.ticks);
  }
}

/**
 * Numbers for the driving HUD. Race-only fields (laps, times, place) read 0 or
 * null in the city and at the bumper cars.
 */
export type Hud = {
  phase: string;
  /** Lap being driven, 1-based; 0 before the first start-line crossing. */
  lap: number;
  laps: number;
  /** Time into the lap being driven, in ms. */
  lapMs: number;
  bestMs: number | null;
  place: number;
  field: number;
  hits: number;
  /** The player's car, m/s; negative in reverse. */
  speed: number;
  /** The city car's tank, 0..1; 1 elsewhere. */
  fuel: number;
  /** Drafting intensity 0..1 when drafting behind a leader. */
  draft?: number;
  /** True while inside a pit box. */
  inPit?: boolean;
};

/** Current speed of the player's car in any driving session, in m/s. */
export function playerSpeed(session: Session): number {
  if (session.kind === "city") return session.car.speed;
  if (session.kind === "bumpers") return session.cars[0].state.speed;
  return session.race.cars[0].state.speed;
}

/** What the HUD shows. The player is always the first car. */
export function hudOf(session: Session): Hud {
  if (session.kind === "city") {
    return {
      phase: "city",
      lap: 0,
      laps: 0,
      lapMs: 0,
      bestMs: null,
      place: 1,
      field: 1,
      hits: 0,
      speed: session.car.speed,
      fuel: session.fuel,
    };
  }
  if (session.kind === "bumpers") {
    return {
      phase: "bumpers",
      lap: 0,
      laps: 0,
      lapMs: 0,
      bestMs: null,
      place: 1,
      field: session.cars.length,
      hits: session.cars[0].hits,
      speed: session.cars[0].state.speed,
      fuel: 1,
    };
  }
  const { race, ticks } = session;
  const me = race.cars[0];
  const nowMs = ticks * TICK_MS;
  // After the finish the lap counter has run past the last lap, so show the total.
  const finished = me.finishedMs !== null;
  return {
    phase: race.phase,
    lap: Math.min(me.lap.lap, race.laps),
    laps: race.laps,
    lapMs: finished
      ? me.lap.lapTimesMs.reduce((sum, ms) => sum + ms, 0)
      : me.lap.lap === 0
        ? 0
        : nowMs - me.lap.lapStartMs,
    bestMs: me.lap.bestLapMs,
    place: standings(race).indexOf("player") + 1,
    field: race.cars.length,
    hits: 0,
    speed: me.state.speed,
    fuel: 1,
    draft: me.draft ?? 0,
    inPit: me.pit?.inBox ?? false,
  };
}
