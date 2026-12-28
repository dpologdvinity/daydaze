// A city collision moves both vehicles, damages them, and stops the NPC.
import assert from "node:assert/strict";
import test from "node:test";
import { carPose, createTraffic, stepTraffic } from "./traffic.ts";
import { crashWithTraffic } from "./traffic.ts";

test("rear-ending a traffic car knocks it forward and triggers a crash stop", () => {
  const traffic = createTraffic(1);
  const npc = traffic.cars[0];
  const pose = { x: 0, z: 0, yaw: 0 };
  carPose(npc, pose);
  const fx = Math.cos(pose.yaw);
  const fz = -Math.sin(pose.yaw);
  const player = {
    x: pose.x - 3.5 * fx,
    z: pose.z - 3.5 * fz,
    yaw: pose.yaw + Math.PI / 2,
    vx: 18 * fx,
    vz: 18 * fz,
    mass: 1500,
    halfWidth: 0.9,
    halfLength: 2.2,
  };
  const report = { energy: 0, faultEnergy: 0, witnesses: 0, cargoDamage: 0 };
  crashWithTraffic(traffic, player, report);
  assert.ok(report.energy > 6000);
  assert.equal(report.faultEnergy, report.energy);
  assert.ok(npc.crash && npc.crash.damage > 0 && npc.crash.hold > 0);
  assert.ok(player.vx * fx + player.vz * fz < 18);
  assert.equal(traffic.alarms, 1);
  assert.equal(traffic.crashSound.energy, 0); // played by the player session
  for (let i = 0; i < 100; i++) stepTraffic(traffic, 0.02, null);
  assert.equal(npc.speed, 0);
  assert.ok(npc.crash.hold > 0);
});

test("a severe fleet collision damages the courier cargo by the actual player impulse", () => {
  const traffic = createTraffic(1);
  const npc = traffic.cars[0];
  npc.speed = 0;
  const pose = { x: 0, z: 0, yaw: 0 };
  carPose(npc, pose);
  const fx = Math.cos(pose.yaw);
  const fz = -Math.sin(pose.yaw);
  const player = {
    x: pose.x - 3.5 * fx,
    z: pose.z - 3.5 * fz,
    yaw: pose.yaw + Math.PI / 2,
    vx: 42 * fx,
    vz: 42 * fz,
    mass: 1500,
    halfWidth: 0.9,
    halfLength: 2.2,
  };
  const report = { energy: 0, faultEnergy: 0, witnesses: 0, cargoDamage: 0 };
  crashWithTraffic(traffic, player, report);
  assert.ok(Math.hypot(42 * fx - player.vx, 42 * fz - player.vz) > 15);
  assert.ok(report.cargoDamage >= 15 && report.cargoDamage <= 25);
});

test("the standard fleet can crash without a player present", () => {
  const traffic = createTraffic(22, 11);
  for (let i = 0; i < 80 * 50 && traffic.alarms === 0; i++)
    stepTraffic(traffic, 1 / 50, null, null, null, false, true);
  assert.ok(traffic.crashSound.energy > 500);
  assert.ok(Number.isFinite(traffic.crashSound.x));
  assert.ok(Number.isFinite(traffic.crashSound.z));
  assert.ok(
    traffic.cars.filter((car) => (car.crash?.hold ?? 0) > 0).length >= 2,
  );
});
