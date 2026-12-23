// Local crash consequences through the city driving session's normal entry point.
import assert from "node:assert/strict";
import test from "node:test";
import { ROAD_CARS } from "../driving/roster.ts";
import { startCity, stepCrashScene, stepSession } from "../speedway/session.ts";
import { cleanParkedCar } from "./drive.ts";
import { createTraffic, EDGES, carPose } from "./traffic.ts";

const gas = { throttle: 1, brake: 0, steer: 0 };

test("a crash adds heat and leaving the scene adds more", () => {
  const traffic = createTraffic(2);
  const index = EDGES.findIndex(
    (edge) => edge.from[1] === 0 && edge.to[1] === 0,
  );
  const npc = traffic.cars[0];
  npc.lane = { edge: index, way: 1 };
  npc.s = 40;
  const witness = traffic.cars[1];
  witness.lane = { edge: index, way: -1 };
  witness.s = EDGES[index].length - 40;
  const pose = { x: 0, z: 0, yaw: 0 };
  carPose(npc, pose);
  const fx = Math.cos(pose.yaw);
  const fz = -Math.sin(pose.yaw);
  const session = startCity(
    ROAD_CARS[0],
    "#ffffff",
    [pose.x - 4 * fx, pose.z - 4 * fz],
    pose.yaw + Math.PI / 2,
  );
  session.car.speed = 20;
  session.fleet = traffic;
  stepSession(session, gas);
  assert.ok(session.damage > 0);
  assert.equal(session.injuryImpact, true);
  assert.equal(session.crashHeat, 15);
  session.fleet = null;
  for (let i = 0; i < 300 && session.incident; i++) stepSession(session, gas);
  assert.equal(session.incident, null);
  assert.equal(session.crashHeat, 53);
});

test("a low speed collision does not injure the driver", () => {
  const traffic = createTraffic(1);
  const index = EDGES.findIndex(
    (edge) => edge.from[1] === 0 && edge.to[1] === 0,
  );
  const npc = traffic.cars[0];
  npc.lane = { edge: index, way: 1 };
  npc.s = 40;
  npc.speed = 0;
  const pose = { x: 0, z: 0, yaw: 0 };
  carPose(npc, pose);
  const fx = Math.cos(pose.yaw);
  const fz = -Math.sin(pose.yaw);
  const session = startCity(
    ROAD_CARS[0],
    "#ffffff",
    [pose.x - 4 * fx, pose.z - 4 * fz],
    pose.yaw + Math.PI / 2,
  );
  session.car.speed = 2;
  session.fleet = traffic;
  stepSession(session, gas);
  assert.ok(session.damage > 0);
  assert.equal(session.injuryImpact, false);
  assert.equal(session.cargoDamage, 0);
});

test("leaving on foot only adds heat before the driver stays at the scene", () => {
  const session = startCity(ROAD_CARS[0], "#ffffff", [14, 5.4], 0);
  session.incident = { x: 14, z: 5.4, safeTicks: 0, witnesses: 2 };
  for (let i = 0; i < 250; i++) stepCrashScene(session, 14, 5.4, true);
  stepCrashScene(session, 40, 5.4, false);
  assert.equal(session.crashHeat, 0);
  session.incident = { x: 14, z: 5.4, safeTicks: 0, witnesses: 2 };
  stepCrashScene(session, 40, 5.4, false);
  assert.equal(session.crashHeat, 41);
});

test("heavy damage lowers top speed and pulls steering", () => {
  const road = EDGES.find((edge) => edge.from[1] === 0 && edge.to[1] === 0);
  assert.ok(road);
  const yaw = Math.atan2(road.dir[0], road.dir[1]);
  const at = road.from;
  const clean = startCity(ROAD_CARS[0], "#ffffff", at, yaw);
  const damaged = startCity(ROAD_CARS[0], "#ffffff", at, yaw, 1, {}, 0.9);
  clean.car.speed = damaged.car.speed = clean.spec.topSpeed;
  stepSession(clean, gas);
  stepSession(damaged, gas);
  assert.ok(damaged.car.speed < clean.car.speed);
  assert.notEqual(damaged.car.yaw, clean.car.yaw);
});

test("validated parked cars cap damage and older saves start clean", () => {
  const car = {
    id: ROAD_CARS[0].id,
    color: "#ffffff",
    at: [14, 5.4],
    yaw: 0,
    fuel: 1,
  };
  assert.equal(cleanParkedCar(car, () => true)?.damage, undefined);
  assert.equal(
    cleanParkedCar({ ...car, damage: "broken" }, () => true)?.damage,
    undefined,
  );
  assert.equal(cleanParkedCar({ ...car, damage: 9 }, () => true)?.damage, 1);
});

test("a high-speed curb impact records cargo damage once per fixed step", () => {
  const session = startCity(ROAD_CARS[0], "#ffffff", [14, 6.1], 0);
  session.car.speed = 25;
  stepSession(session, gas);
  assert.ok(session.cargoDamage >= 15);
  const damage = session.cargoDamage;
  stepSession(session, gas);
  assert.equal(session.cargoDamage, damage);
});

test("car performance lost to prior damage does not count as a new cargo collision", () => {
  const fastest = ROAD_CARS.reduce((a, b) => (a.topSpeed > b.topSpeed ? a : b));
  const session = startCity(fastest, "#ffffff", [14, 0], Math.PI / 2, 1, {}, 1);
  session.car.speed = fastest.topSpeed;
  stepSession(session, gas);
  assert.ok(session.car.speed < fastest.topSpeed - 15);
  assert.equal(session.cargoDamage, 0);
});
