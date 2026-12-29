// Unit tests for the fuel pump audio lifecycle and shipped Opus assets.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import {
  FUEL_PUMP_LOOP_GAIN,
  FUEL_PUMP_LOOP_ID,
  FUEL_PUMP_RECEIPT_GAIN,
  FUEL_PUMP_START_GAIN,
  FUEL_PUMP_STOP_GAIN,
  createFuelPumpAudio,
} from "./fuelPump.ts";
import {
  FUEL_SOUND_IDS,
  soundFileFormats,
  type OneShotId,
} from "./soundIds.ts";

function recordCalls() {
  const events: string[] = [];
  const deps = {
    playOneShot(id: OneShotId, gain: number) {
      events.push(`oneShot:${id}:${gain}`);
    },
    setLoop(id: string, level: number, rate?: number) {
      events.push(`loop:${id}:${level}:${rate ?? "default"}`);
    },
  };
  return { events, deps };
}

test("fuel pump start, completion, and idempotency", () => {
  const { events, deps } = recordCalls();
  const pump = createFuelPumpAudio(deps);

  assert.equal(pump.isActive(), false);
  // Stopping before start is a no-op.
  pump.stop(true);
  assert.deepEqual(events, []);

  pump.start();
  pump.start();
  assert.equal(pump.isActive(), true);
  assert.deepEqual(events, [
    `oneShot:fuel-pump-start:${FUEL_PUMP_START_GAIN}`,
    `loop:${FUEL_PUMP_LOOP_ID}:${FUEL_PUMP_LOOP_GAIN}:1`,
  ]);

  events.length = 0;
  pump.stop(true);
  pump.stop(true);
  assert.equal(pump.isActive(), false);
  assert.deepEqual(events, [
    `loop:${FUEL_PUMP_LOOP_ID}:0:default`,
    `oneShot:fuel-pump-stop:${FUEL_PUMP_STOP_GAIN}`,
    `oneShot:shop-checkout:${FUEL_PUMP_RECEIPT_GAIN}`,
  ]);
});

test("partial fill stops the motor with shutoff click and no receipt chime", () => {
  const { events, deps } = recordCalls();
  const pump = createFuelPumpAudio(deps);

  pump.start();
  events.length = 0;
  pump.stop(false);

  assert.equal(pump.isActive(), false);
  assert.deepEqual(events, [
    `loop:${FUEL_PUMP_LOOP_ID}:0:default`,
    `oneShot:fuel-pump-stop:${FUEL_PUMP_STOP_GAIN}`,
  ]);
});

test("dispose silences an active pump loop without firing a shutoff click", () => {
  const { events, deps } = recordCalls();
  const pump = createFuelPumpAudio(deps);

  pump.start();
  events.length = 0;
  pump.dispose();
  pump.dispose();

  assert.equal(pump.isActive(), false);
  assert.deepEqual(events, [`loop:${FUEL_PUMP_LOOP_ID}:0:default`]);
});

test("fuel pump Ogg Opus recordings exist under public/audio", () => {
  for (const id of FUEL_SOUND_IDS) {
    const [preferred] = soundFileFormats(id);
    assert.ok(
      existsSync(
        new URL(`../../public/audio/${id}.${preferred}`, import.meta.url),
      ),
      `missing ${id}.${preferred}`,
    );
  }
  assert.ok(
    existsSync(
      new URL(`../../public/audio/${FUEL_PUMP_LOOP_ID}.ogg`, import.meta.url),
    ),
    `missing ${FUEL_PUMP_LOOP_ID}.ogg`,
  );
});
