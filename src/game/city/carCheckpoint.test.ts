// Tests for throttled driving checkpoints and safe courier resume spawns.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CHECKPOINT_INTERVAL_MS,
  courierResumeSpawn,
  shouldSaveCarCheckpoint,
} from "./carCheckpoint.ts";
import type { ParkedCar } from "./drive.ts";
import { CITY_AREA } from "./layout.ts";
import type { Spawn } from "../core/rooms.ts";

const baseCar = (over: Partial<ParkedCar> = {}): ParkedCar => ({
  id: "sedan",
  color: "#ffffff",
  at: [10, 12],
  yaw: 0,
  fuel: 1,
  damage: 0,
  ...over,
});

const FALLBACK: Spawn = { position: [0, 0], yaw: 0 };

test("shouldSaveCarCheckpoint saves first snapshot and ignores invalid coords", () => {
  assert.equal(shouldSaveCarCheckpoint(null, baseCar(), 0), true);
  assert.equal(
    shouldSaveCarCheckpoint(null, baseCar({ at: [Number.NaN, 12] }), 5000),
    false,
  );
  assert.equal(
    shouldSaveCarCheckpoint(
      baseCar(),
      baseCar({ yaw: Number.POSITIVE_INFINITY }),
      5000,
    ),
    false,
  );
});

test("shouldSaveCarCheckpoint throttles frequent writes and stationary cars", () => {
  const prev = baseCar();
  assert.equal(
    shouldSaveCarCheckpoint(
      prev,
      baseCar({ at: [20, 12] }),
      CHECKPOINT_INTERVAL_MS - 1,
    ),
    false,
  );
  assert.equal(
    shouldSaveCarCheckpoint(prev, baseCar({ at: [10.5, 12] }), 5000),
    false,
  );
});

test("shouldSaveCarCheckpoint triggers on movement, turn, fuel, or damage", () => {
  const prev = baseCar();
  assert.equal(
    shouldSaveCarCheckpoint(
      prev,
      baseCar({ at: [12, 12] }),
      CHECKPOINT_INTERVAL_MS,
    ),
    true,
  );
  assert.equal(
    shouldSaveCarCheckpoint(
      prev,
      baseCar({ yaw: 0.2 }),
      CHECKPOINT_INTERVAL_MS,
    ),
    true,
  );
  assert.equal(
    shouldSaveCarCheckpoint(
      prev,
      baseCar({ fuel: 0.95 }),
      CHECKPOINT_INTERVAL_MS,
    ),
    true,
  );
  assert.equal(
    shouldSaveCarCheckpoint(
      prev,
      baseCar({ damage: 0.1 }),
      CHECKPOINT_INTERVAL_MS,
    ),
    true,
  );
});

test("courierResumeSpawn places player safely beside valid car or falls back", () => {
  assert.deepEqual(courierResumeSpawn(null, CITY_AREA, FALLBACK), FALLBACK);
  assert.deepEqual(
    courierResumeSpawn(baseCar({ at: [Number.NaN, 0] }), CITY_AREA, FALLBACK),
    FALLBACK,
  );
  const resumed = courierResumeSpawn(
    baseCar({ at: [120, 12], yaw: 1.5 }),
    CITY_AREA,
    FALLBACK,
  );
  assert.ok(Number.isFinite(resumed.position[0]));
  assert.ok(Number.isFinite(resumed.position[1]));
  assert.equal(resumed.yaw, 1.5);
  assert.ok(
    Math.hypot(resumed.position[0] - 120, resumed.position[1] - 12) < 6,
  );
});
