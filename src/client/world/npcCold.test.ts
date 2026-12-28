// Tests for src/client/world/npcCold.ts: one NPC's cold step (germ-cloud
// catch, forced and natural sneezes and coughs, reach, cadence).
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import {
  npcHasCold,
  npcWearsMask,
  type GermCloud,
} from "../../game/health/cold.ts";
import {
  coldDesk,
  healedNpcs,
  infectedNpcs,
  type ColdSneezeEvent,
} from "./cold.ts";
import { newNpcColdTimer, stepNpcCold } from "./npcCold.ts";
import { playerSpot } from "./playerSpot.ts";

let exposures: ColdSneezeEvent[] = [];

/** Every coldRoll() returns `v` (0 = always passes a chance check). */
function rollAlways(v: number): void {
  mock.method(globalThis.crypto, "getRandomValues", (buf: Uint32Array) => {
    buf[0] = Math.floor(v * 4294967295);
    return buf;
  });
}

/** An id with no natural cold and no mask this hour, so a test controls her state. */
function plainId(prefix: string): string {
  const hour = Math.floor(Date.now() / 3_600_000);
  for (let i = 0; ; i++) {
    const id = `${prefix}-${i}`;
    if (!npcHasCold(id, hour) && !npcWearsMask(id, hour)) return id;
  }
}

const cloudAt = (x: number, z: number): GermCloud => ({
  pos: [x, z],
  createdAt: Date.now() - 100,
  expiresAt: Date.now() + 60_000,
  radius: 3,
  peakChance: 1,
  severity: "mild",
  source: "sneeze",
  indoor: false,
});

beforeEach(() => {
  exposures = [];
  coldDesk.onExpose = (e) => exposures.push(e);
  coldDesk.germClouds = [];
  coldDesk.forcedSickNpcId = null;
  infectedNpcs.clear();
  healedNpcs.clear();
  playerSpot.x = 0;
  playerSpot.y = 0;
  playerSpot.z = 0;
});

afterEach(() => {
  mock.restoreAll();
  coldDesk.onExpose = null;
  coldDesk.germClouds = [];
  infectedNpcs.clear();
  healedNpcs.clear();
});

test("a healthy NPC in a germ cloud catches a cold, and nothing happens before her next check", () => {
  const id = plainId("cloud");
  rollAlways(0);
  coldDesk.germClouds = [cloudAt(0.2, 0)];
  const timer = newNpcColdTimer();
  assert.equal(stepNpcCold(id, 0, 0, 0, 0, true, 1, false, 10, timer), false);
  assert.equal(infectedNpcs.has(id), true);
  assert.equal(exposures.length, 0);
  // between checks she reads her last state; the next check sees her cold,
  // and with the player right beside her she sneezes at once
  assert.equal(stepNpcCold(id, 0, 0, 0, 0, true, 1, false, 10.1, timer), false);
  assert.equal(stepNpcCold(id, 0, 0, 0, 0, true, 1, false, 10.5, timer), true);
  assert.equal(exposures.length, 1);
});

test("a germ cloud on another floor doesn't reach her", () => {
  const id = plainId("upstairs");
  rollAlways(0);
  coldDesk.germClouds = [{ ...cloudAt(0, 0), y: 0 }];
  stepNpcCold(id, 0, 4, 0, 0, true, 1, false, 10, newNpcColdTimer());
  assert.equal(infectedNpcs.has(id), false);
  stepNpcCold(id, 0, 0.5, 0, 0, true, 1, false, 10, newNpcColdTimer());
  assert.equal(infectedNpcs.has(id), true);
});

test("a healthy NPC clear of every cloud, or rolling high, stays healthy", () => {
  const id = plainId("clear");
  coldDesk.germClouds = [cloudAt(20, 0)];
  rollAlways(0);
  assert.equal(
    stepNpcCold(id, 0, 0, 0, 0, true, 1, false, 10, newNpcColdTimer()),
    false,
  );
  coldDesk.germClouds = [cloudAt(0, 0)];
  rollAlways(0.999);
  stepNpcCold(id, 0, 0, 0, 0, true, 1, false, 20, newNpcColdTimer());
  assert.equal(infectedNpcs.has(id), false);
});

test("a sick NPC near the player coughs on a low roll and covers it", () => {
  const id = plainId("cough");
  infectedNpcs.set(id, Date.now());
  rollAlways(0);
  assert.equal(
    stepNpcCold(id, 1, 0, 0, 0, false, 2, true, 50, newNpcColdTimer()),
    true,
  );
  assert.equal(exposures.length, 1);
  assert.equal(exposures[0]?.kind, "cough");
  assert.equal(exposures[0]?.coverKind, "elbow");
  assert.equal(exposures[0]?.indoor, true);
  assert.equal(exposures[0]?.fromY, 0);
});

test("a sick NPC sneezes uncovered on a high roll, then waits out her cooldown", () => {
  const id = plainId("sneeze");
  infectedNpcs.set(id, Date.now());
  rollAlways(0.999);
  const timer = newNpcColdTimer();
  stepNpcCold(id, 1, 0, 0, 0, true, 3, false, 50, timer);
  assert.equal(exposures.length, 1);
  assert.equal(exposures[0]?.kind, "sneeze");
  assert.equal(exposures[0]?.coverKind, "none");
  stepNpcCold(id, 1, 0, 0, 0, true, 3, false, 51, timer);
  assert.equal(exposures.length, 1);
});

test("a sick NPC far away or on another floor does not reach the player", () => {
  const id = plainId("far");
  infectedNpcs.set(id, Date.now());
  rollAlways(0.999);
  assert.equal(
    stepNpcCold(id, 30, 0, 0, 0, true, 4, false, 50, newNpcColdTimer()),
    true,
  );
  assert.equal(
    stepNpcCold(id, 1, 5, 0, 0, true, 4, false, 50, newNpcColdTimer()),
    true,
  );
  assert.equal(exposures.length, 0);
});

test("a healed NPC counts as healthy", () => {
  const id = plainId("healed");
  infectedNpcs.set(id, Date.now());
  healedNpcs.add(id);
  assert.equal(
    stepNpcCold(id, 1, 0, 0, 0, true, 5, false, 50, newNpcColdTimer()),
    false,
  );
  assert.equal(exposures.length, 0);
});

test("the dev panel's forced sneeze comes half a second later, uncovered, from any distance", () => {
  const id = plainId("forced");
  const timer = newNpcColdTimer();
  infectedNpcs.set(id, Date.now());
  coldDesk.forcedSickNpcId = id;
  coldDesk.forceNearestNpcSickAt += 1;
  rollAlways(0);
  // heard at t=50: due at 50.5
  stepNpcCold(id, 40, 0, 0, 0, false, 6, false, 50, timer);
  assert.equal(exposures.length, 0);
  stepNpcCold(id, 40, 0, 0, 0, false, 6, false, 50.6, timer);
  assert.equal(exposures.length, 1);
  assert.equal(exposures[0]?.kind, "sneeze");
  assert.equal(exposures[0]?.coverKind, "none");
  assert.equal(coldDesk.forcedSickNpcId, null);
});

test("a forced pick of another NPC leaves her timer alone", () => {
  const id = plainId("other");
  const timer = newNpcColdTimer();
  coldDesk.forcedSickNpcId = "someone-else";
  coldDesk.forceNearestNpcSickAt += 1;
  stepNpcCold(id, 0, 0, 0, 0, true, 7, false, 1, timer);
  assert.equal(timer.readyAt, 0);
  assert.equal(timer.heardForce, coldDesk.forceNearestNpcSickAt);
});
