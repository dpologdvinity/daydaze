// City driving: the home parking spot, moving along the avenue, curbs and traffic
// stopping the car, and stepping out of it.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { CarInput, CarState } from "../../driving/car.ts";
import { carById } from "../../driving/roster.ts";
import { carObb } from "./carSolids.ts";
import { PARKED_CARS } from "../street/dressing.ts";
import { circleVsSolidMtv, type SolidVolume } from "../../core/solids.ts";
import {
  cleanGarageDamage,
  cleanParkedCar,
  collisionMoveFits,
  exitPoint,
  HOME_PARKING,
  modsOf,
  onRoad,
  parkedMoveFits,
  parkedOrHome,
  type ParkedCar,
  stepCityCar,
} from "./drive.ts";
import {
  fillCost,
  FULL_TANK_COINS,
  GAS_STATIONS,
  islandsOf,
  pumpBays,
  stationAt,
} from "./gasStations.ts";
import { must } from "../../core/typed.ts";
import { BODY_LENGTH } from "../../driving/bodies.ts";
import { BODY_WHEELS } from "../../driving/wheels.ts";
import { startCity, stepSession } from "../../speedway/session.ts";
import { createTraffic } from "./traffic.ts";

const sedan = carById("quill-lite");
if (!sedan) throw new Error("starter sedan missing");
const spec = sedan;
const half = spec.width / 2;
const GAS: CarInput = { throttle: 1, brake: 0, steer: 0 };

function run(state: CarState, input: CarInput, ticks: number) {
  let s = state;
  for (let i = 0; i < ticks; i++) s = stepCityCar(spec, s, input);
  return s;
}

test("the home parking spot is on the avenue", () => {
  assert.ok(onRoad(HOME_PARKING.at, half));
});

test("driving down the avenue moves the car east", () => {
  const start: [number, number] = [HOME_PARKING.at[0], 2];
  const s = run({ position: start, yaw: Math.PI / 2, speed: 0 }, GAS, 100);
  assert.ok(s.position[0] > start[0] + 5);
  assert.ok(onRoad(s.position, half));
});

test("the curb stops a car driven straight at it", () => {
  // nose south across the avenue: the south curb is at z = 7
  const s = run({ position: [30, 0], yaw: 0, speed: 0 }, GAS, 300);
  assert.ok(s.position[1] <= 7 - half + 1e-9);
  assert.ok(onRoad(s.position, half));
});

test("a car keeps to the asphalt through a junction turn", () => {
  let s: CarState = { position: [-80, 3], yaw: Math.PI / 2, speed: 8 };
  for (let i = 0; i < 400; i++) {
    s = stepCityCar(spec, s, { throttle: 0.4, brake: 0, steer: -1 });
    assert.ok(onRoad(s.position, half), `off road at ${s.position}`);
  }
});

test("traffic is solid: hitting a car bounces you back", () => {
  const s = stepCityCar(
    spec,
    { position: [20, 3], yaw: Math.PI / 2, speed: 10 },
    GAS,
    [[22, 3]],
  );
  assert.ok(s.speed <= 0);
  assert.ok(
    Math.hypot(s.position[0] - 22, s.position[1] - 3) >= 2.2 + half - 1e-6,
  );
});

test("the starter parking space is clear of scenery cars", () => {
  assert.ok(
    PARKED_CARS.every(
      (car) =>
        Math.hypot(car.x - HOME_PARKING.at[0], car.z - HOME_PARKING.at[1]) >
        4.5,
    ),
  );
});

test("the player can pull forward from the starter spot", () => {
  const s = run(
    { position: HOME_PARKING.at, yaw: HOME_PARKING.yaw, speed: 0 },
    GAS,
    100,
  );
  assert.ok(s.position[0] > HOME_PARKING.at[0] + 1);
});

test("the city session stops at a parked car's bumper and can reverse away", () => {
  const car = PARKED_CARS.find(
    (car) => Math.abs(car.x - 22) < 0.01 && car.z > 5 && car.z < 6,
  );
  assert.ok(car);
  const contactX = car.x - (BODY_LENGTH[car.body] + spec.length) / 2;
  const session = startCity(
    spec,
    "#ffffff",
    [contactX - 2, car.z],
    Math.PI / 2,
  );
  for (let i = 0; i < 250; i++) stepSession(session, GAS);
  assert.ok(session.car.position[0] <= contactX + 1e-6);
  assert.ok(session.car.position[0] > contactX - 0.5);
  assert.equal(session.car.speed, 0);
  for (let i = 0; i < 50; i++)
    stepSession(session, { throttle: 0, brake: 1, steer: 0 });
  assert.ok(session.car.position[0] < contactX - 0.5);
});

test("the side of a parked car blocks a car turning toward the curb", () => {
  const car = PARKED_CARS.find(
    (car) => Math.abs(car.x - 29.2) < 0.01 && car.z > 5 && car.z < 6,
  );
  assert.ok(car);
  const s = run({ position: [car.x, 0], yaw: 0, speed: 20 }, GAS, 150);
  assert.ok(s.position[1] < car.z - spec.length / 2);
  assert.equal(s.speed, 0);
});

test("a sideways crash slide cannot carry the player into a parked car", () => {
  const car = PARKED_CARS.find(
    (car) => Math.abs(car.x - 29.2) < 0.01 && car.z > 5 && car.z < 6,
  );
  assert.ok(car);
  const session = startCity(spec, "#ffffff", [car.x, car.z - 2], Math.PI / 2);
  session.fleet = createTraffic(0);
  session.slideZ = 25;
  stepSession(session, { throttle: 0, brake: 0, steer: 0 });
  assert.deepEqual(session.car.position, [car.x, car.z - 2]);
  assert.equal(session.slideZ, 0);
  assert.ok(session.damage > 0);
  assert.ok(session.parkedCrashSound > 0);
  assert.equal(session.parkedCrashScrape, true);
});

test("a large crash slide cannot jump through a parked car in one tick", () => {
  const car = PARKED_CARS.find(
    (car) => Math.abs(car.x - 22) < 0.01 && car.z > 5 && car.z < 6,
  );
  assert.ok(car);
  const session = startCity(spec, "#ffffff", [car.x - 3.6, car.z], 0);
  session.fleet = createTraffic(0);
  session.slideX = 360; // 7.2 meters at 50 Hz, with both endpoints clear
  stepSession(session, { throttle: 0, brake: 0, steer: 0 });
  assert.deepEqual(session.car.position, [car.x - 3.6, car.z]);
  assert.equal(session.slideX, 0);
});

test("continuous sweep blocks a shallow diagonal corner graze between old substeps", () => {
  const car = PARKED_CARS.find(
    (car) => Math.abs(car.x - 22) < 0.01 && car.z > 5 && car.z < 6,
  );
  assert.ok(car);
  const parkedHalfW =
    Math.max(BODY_WHEELS[car.body].frontX, BODY_WHEELS[car.body].rearX) + 0.17;
  const parkedHalfL = BODY_LENGTH[car.body] / 2;
  // Pass diagonally over the northwest corner of the parked car: both start
  // and end are disjoint from the parked box, clipping the corner at mid-step.
  const cornerX = car.x - parkedHalfL;
  const cornerZ = car.z - parkedHalfW;
  const halfW = spec.width / 2;
  const halfL = spec.length / 2;
  const normal = { x: 0, z: 0 };
  const hit = parkedMoveFits(
    spec,
    {
      position: [cornerX - halfL - 0.15, cornerZ - halfW + 0.08],
      yaw: Math.PI / 2,
      speed: 0,
    },
    {
      position: [cornerX + halfL + 0.15, cornerZ - halfW - 0.08],
      yaw: Math.PI / 2,
      speed: 0,
    },
    normal,
  );
  assert.equal(hit, false, "diagonal corner graze must be detected");
  assert.ok(Math.hypot(normal.x, normal.z) > 0.99);

  // Clean near miss passing 2 cm clear of the same corner stays allowed.
  const miss = parkedMoveFits(
    spec,
    {
      position: [cornerX - halfL - 0.15, cornerZ - halfW - 0.02],
      yaw: Math.PI / 2,
      speed: 0,
    },
    {
      position: [cornerX + halfL + 0.15, cornerZ - halfW - 0.02],
      yaw: Math.PI / 2,
      speed: 0,
    },
  );
  assert.equal(miss, true, "near miss 2 cm clear must pass");
});

test("a car saved overlapping a parked car can reverse out", () => {
  const car = PARKED_CARS.find(
    (car) => Math.abs(car.x - 22) < 0.01 && car.z > 5 && car.z < 6,
  );
  assert.ok(car);
  const session = startCity(spec, "#ffffff", [car.x - 3, car.z], Math.PI / 2);
  for (let i = 0; i < 100; i++)
    stepSession(session, { throttle: 0, brake: 1, steer: 0 });
  assert.ok(
    session.car.position[0] < car.x - (BODY_LENGTH[car.body] + spec.length) / 2,
  );
});

test("a legacy side overlap allows escape but not forward traversal through the parked car", () => {
  const car = PARKED_CARS.find(
    (car) => Math.abs(car.x - 22) < 0.01 && car.z > 5 && car.z < 6,
  );
  assert.ok(car);
  const position: [number, number] = [car.x - 1, car.z - 1.5];
  const session = startCity(spec, "#ffffff", position, Math.PI / 2);
  for (let i = 0; i < 150; i++) stepSession(session, GAS);
  assert.deepEqual(session.car.position, position);
  for (let i = 0; i < 100; i++)
    stepSession(session, { throttle: 0, brake: 1, steer: 0 });
  assert.ok(
    session.car.position[0] < car.x - (BODY_LENGTH[car.body] + spec.length) / 2,
  );
});

test("you step out on the car's left", () => {
  // facing +x, left is -z
  const [x, z] = exitPoint({ position: [0, 0], yaw: Math.PI / 2, speed: 0 });
  assert.ok(Math.abs(x) < 1e-9);
  assert.ok(z < -2);
});

test("a saved parked car is checked before use", () => {
  const known = (id: string) => id === "quill-lite";
  const good = {
    id: "quill-lite",
    color: "#ff4fb3",
    at: [30, 3],
    yaw: 1,
    fuel: 0.25,
  };
  assert.deepEqual(cleanParkedCar(good, known), good);
  // saves from before gas stations fill the tank
  const { fuel: _, ...old } = good;
  assert.equal(cleanParkedCar(old, known)?.fuel, 1);
  assert.equal(cleanParkedCar({ ...good, id: "rocket" }, known), null);
  assert.equal(cleanParkedCar({ ...good, color: "red" }, known), null);
  // custom-shop mods survive; unknown ones fall back to stock
  const modded = {
    ...good,
    rims: "gold",
    glow: "cyan",
    tint: "limo",
    wrap: "checker",
  };
  assert.deepEqual(cleanParkedCar(modded, known), modded);
  assert.deepEqual(
    cleanParkedCar({ ...good, rims: "diamond", glow: 3 }, known),
    good,
  );
  assert.equal(cleanParkedCar({ ...good, at: [30, 50] }, known), null);
  assert.equal(cleanParkedCar({ ...good, yaw: NaN }, known), null);
  assert.equal(cleanParkedCar("car", known), null);
});

test("parked cars leave the station entrances clear", () => {
  for (const station of GAS_STATIONS) {
    for (const car of PARKED_CARS) {
      if (Math.abs(car.x - station.street) >= 2) continue;
      const halfLength = BODY_LENGTH[car.body] / 2;
      assert.ok(
        car.z + halfLength <= station.z0 || car.z - halfLength >= station.z1,
        `car at ${car.x},${car.z} blocks ${station.id}`,
      );
    }
  }
});

test("a car drives off the street onto a gas station's forecourt", () => {
  const glow = GAS_STATIONS[0];
  // southbound on Cross Street A, turning west into the open gap north of the curb hatch
  let s: CarState = { position: [-63, -130], yaw: 0, speed: 0 };
  s = run(s, GAS, 40);
  for (let i = 0; i < 150 && s.yaw > -Math.PI / 2; i++)
    s = stepCityCar(spec, s, { throttle: 0.5, brake: 0, steer: -1 });
  assert.ok(s.yaw <= -Math.PI / 2, "could not turn into the station");
  s = run(s, GAS, 100);
  assert.ok(
    s.position[0] < glow.street,
    `still on the street at ${s.position}`,
  );
});

test("the pump islands are solid", () => {
  for (const island of islandsOf(GAS_STATIONS[0])) {
    const xs = island.map((p) => p[0]);
    const zs = island.map((p) => p[1]);
    const c: [number, number] = [
      (Math.min(...xs) + Math.max(...xs)) / 2,
      (Math.min(...zs) + Math.max(...zs)) / 2,
    ];
    let s: CarState = {
      position: [c[0] + 4, c[1]],
      yaw: -Math.PI / 2,
      speed: 0,
    };
    s = run(s, GAS, 120);
    assert.ok(
      s.position[0] > Math.max(...xs),
      `drove through at ${s.position}`,
    );
  }
});

test("pump bays find their station; filling costs coins by the empty share", () => {
  const glow = GAS_STATIONS[0];
  for (const bay of pumpBays(glow)) assert.equal(stationAt(bay), glow);
  assert.equal(stationAt([0, 0]), null);
  assert.equal(fillCost(0), FULL_TANK_COINS);
  assert.equal(fillCost(1), 1);
  assert.equal(fillCost(0.5), FULL_TANK_COINS / 2);
  assert.equal(fillCost(NaN), FULL_TANK_COINS);
});

test("driving burns gas, and an empty tank won't take the pedal", () => {
  const s = startCity(spec, "#ff4fb3", HOME_PARKING.at, HOME_PARKING.yaw, 1);
  for (let i = 0; i < 200; i++) stepSession(s, GAS);
  assert.ok(s.fuel < 1);
  const empty = startCity(
    spec,
    "#ff4fb3",
    HOME_PARKING.at,
    HOME_PARKING.yaw,
    0,
  );
  for (let i = 0; i < 100; i++) stepSession(empty, GAS);
  assert.equal(empty.car.speed, 0);
  assert.deepEqual(empty.car.position, HOME_PARKING.at);
});

test("rain makes the car take longer to brake than on a dry road", () => {
  const dry = startCity(spec, "#ffffff", [30, 0], Math.PI / 2);
  const wet = startCity(spec, "#ffffff", [30, 0], Math.PI / 2);
  dry.car = { ...dry.car, speed: 12 };
  wet.car = { ...wet.car, speed: 12 };
  wet.wetness = 1;
  const brake = { throttle: 0, brake: 1, steer: 0 };
  stepSession(dry, brake);
  stepSession(wet, brake);
  assert.ok(wet.car.speed > dry.car.speed);
});

test("rain reduces steering authority at speed", () => {
  const dry = startCity(spec, "#ffffff", [30, 0], Math.PI / 2);
  const wet = startCity(spec, "#ffffff", [30, 0], Math.PI / 2);
  dry.car = { ...dry.car, speed: 12 };
  wet.car = { ...wet.car, speed: 12 };
  wet.wetness = 1;
  const turn = { throttle: 0, brake: 0, steer: 1 };
  stepSession(dry, turn);
  stepSession(wet, turn);
  assert.ok(wet.car.yaw < dry.car.yaw);
});

test("driving into a parked car stops or deflects instead of passing through", () => {
  // Find an east-west curb car on the avenue with clear approach room west of it.
  const target = PARKED_CARS.find(
    (c) => Math.abs(c.z - 5.8) < 0.01 && c.x > 25 && c.x < 40,
  );
  assert.ok(target, "expected an avenue curb parked car between x=25 and x=40");
  const obb = carObb(target.x, target.z, target.yaw, target.body);
  const solid: SolidVolume = {
    id: "target-parked",
    shape: obb,
    baseY: 0,
    topY: 2,
    role: "solid",
    climbable: false,
  };
  const startX = target.x - 6;
  const mtv = { x: 0, z: 0, depth: 0 };
  assert.equal(
    circleVsSolidMtv(startX, target.z, half, solid, mtv),
    false,
    "start position should be clear of the parked car",
  );
  let s: CarState = {
    position: [startX, target.z],
    yaw: Math.PI / 2,
    speed: 0,
  };
  for (let i = 0; i < 180; i++) {
    s = stepCityCar(spec, s, GAS);
    assert.ok(onRoad(s.position, half), `pushed off road at ${s.position}`);
    assert.equal(
      circleVsSolidMtv(s.position[0], s.position[1], half, solid, mtv),
      false,
      `penetrated parked car at tick ${i}: (${s.position[0]}, ${s.position[1]})`,
    );
  }
  assert.ok(
    s.position[0] < target.x,
    `passed through parked car to ${s.position[0]} (target x=${target.x})`,
  );
});

test("a car starting overlapped with a parked car can escape outward", () => {
  // HOME_PARKING overlaps curb hatch at [14.8, 5.8]; driving east exits it cleanly.
  const s = run(
    { position: HOME_PARKING.at, yaw: Math.PI / 2, speed: 0 },
    GAS,
    70,
  );
  assert.ok(s.position[0] > HOME_PARKING.at[0] + 3);
  assert.ok(onRoad(s.position, half));
});

test("saved damage is clamped and kept only for garage cars", () => {
  assert.deepEqual(cleanGarageDamage(null, ["a"]), {});
  assert.deepEqual(cleanGarageDamage("x", ["a"]), {});
  assert.deepEqual(
    cleanGarageDamage({ a: 0.4, b: 0.9, c: 7, d: 0, e: "bad" }, [
      "a",
      "c",
      "d",
      "e",
      "z",
    ]),
    { a: 0.4, c: 1 },
  );
  const known = () => true;
  const car = { id: "q", color: "#ff4fb3", at: [30, 3], yaw: 0, fuel: 1 };
  assert.equal(cleanParkedCar({ ...car, damage: 3 }, known)?.damage, 1);
  assert.equal(cleanParkedCar({ ...car, damage: 0 }, known)?.damage, undefined);
});

test("no saved car parks the starter sedan at home; mods carry over only when set", () => {
  const home = parkedOrHome(null);
  assert.equal(home.id, "quill-lite");
  assert.deepEqual(home.at, HOME_PARKING.at);
  const mine: ParkedCar = {
    id: "x",
    color: "#000000",
    at: [1, 2],
    yaw: 0,
    fuel: 0.5,
  };
  assert.equal(parkedOrHome(mine), mine);
  assert.deepEqual(modsOf({}), {});
  assert.deepEqual(modsOf({ rims: "gold", wrap: "checker" }), {
    rims: "gold",
    wrap: "checker",
  });
  assert.deepEqual(modsOf({ glow: "cyan", tint: "limo" }), {
    glow: "cyan",
    tint: "limo",
  });
});

test("collisionMoveFits needs asphalt and clearance from the pump islands", () => {
  assert.equal(collisionMoveFits([0, 0], 0.5), true);
  assert.equal(collisionMoveFits([0, 500], 0.5), false);
  const island = must(islandsOf(GAS_STATIONS[0])[0]);
  // the pad beside an island is drivable; its middle is a wall
  assert.equal(collisionMoveFits([island[0][0] - 3, island[0][1]], 0.5), true);
  const [a, , b] = island;
  const inside: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  assert.equal(collisionMoveFits(inside, 0.5), false);
});
