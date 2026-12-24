// Recorded vehicle collision cues follow energy, contact type and distance.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { playVehicleImpact, vehicleImpactCue } from "./vehicleImpact.ts";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { VEHICLE_IMPACT_IDS } from "./soundIds.ts";
import { soundsFor } from "./ambience.ts";

test("small contacts are quiet, heavy crashes and sideways slides have distinct cues", () => {
  assert.equal(vehicleImpactCue(500, false), null);
  assert.equal(vehicleImpactCue(NaN, false), null);
  assert.equal(vehicleImpactCue(1000, false)?.id, "vehicle-bump");
  assert.equal(vehicleImpactCue(4500, false)?.id, "vehicle-crash");
  assert.equal(vehicleImpactCue(10000, true)?.id, "vehicle-scrape");
  assert.equal(
    vehicleImpactCue(10000, true, 0, 45, true)?.id,
    "vehicle-scrape-alt",
  );
  assert.equal(vehicleImpactCue(70000, false)?.gain, 1);
  assert.equal(vehicleImpactCue(45000, false, 22.5)?.gain, 0.25);
  assert.equal(vehicleImpactCue(45000, false, 45), null);
});

test("all six vehicle impact recordings ship in both formats and preload in the city", () => {
  for (const id of VEHICLE_IMPACT_IDS) {
    for (const extension of ["ogg", "mp3"])
      assert.ok(
        existsSync(
          new URL(`../../public/audio/${id}.${extension}`, import.meta.url),
        ),
        id,
      );
    assert.ok(soundsFor("city").includes(id), id);
    assert.ok(!soundsFor("apartment").includes(id), id);
  }
});

test("vehicle impact playback tolerates unavailable audio", () => {
  resetSharedAudioBusForTests();
  playVehicleImpact(100, false);
  playVehicleImpact(45000, false);
  playVehicleImpact(45000, true);
});
