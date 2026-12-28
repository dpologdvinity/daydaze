// Focused tests for carSolidStore: player parked car set/clear, traffic
// solids set/push/clear, yaw alignment, and slot object reuse.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROAD_HEIGHT } from "../../../game/city/buildings/ground.ts";
import type { SolidVolume } from "../../../game/core/solids.ts";
import {
  clearTrafficSolids,
  collectDynamicSolids,
  pushTrafficSolid,
  setPlayerParkedCar,
  setTrafficSolids,
} from "./carSolidStore.ts";

test("player parked car registers tiered solids and clears cleanly", () => {
  const out: SolidVolume[] = [];
  clearTrafficSolids();
  setPlayerParkedCar(null);
  assert.equal(collectDynamicSolids(out), 0);

  // yaw = 0 in carTierSolids faces +x (east): hood must have larger cx than cabin
  setPlayerParkedCar({ x: 14, z: 5.4, yaw: 0, body: "sedan" });
  const count = collectDynamicSolids(out);
  assert.equal(count, 3);
  assert.equal(out.length, 3);

  const hood = out.find((s) => s.id === "player-car-hood");
  const cabin = out.find((s) => s.id === "player-car-cabin");
  const trunk = out.find((s) => s.id === "player-car-trunk");
  assert.ok(hood && cabin && trunk);
  assert.equal(hood.shape.kind, "obb");
  assert.equal(cabin.shape.kind, "obb");
  assert.ok(hood.shape.cx > cabin.shape.cx);
  assert.equal(hood.baseY, ROAD_HEIGHT);
  assert.equal(hood.climbable, true);

  setPlayerParkedCar(null);
  assert.equal(collectDynamicSolids(out), 0);
  assert.equal(out.length, 0);
});

test("reuses slot object references when updated", () => {
  const out: SolidVolume[] = [];
  clearTrafficSolids();
  setPlayerParkedCar({ x: 10, z: 2, yaw: 0, body: "sedan" });
  collectDynamicSolids(out);
  const firstHood = out[0];

  setPlayerParkedCar({ x: 20, z: 4, yaw: 0, body: "sedan" });
  collectDynamicSolids(out);
  assert.equal(out[0], firstHood);
  assert.equal(out[0].shape.kind, "obb");
  assert.ok(out[0].shape.cx > 20);

  setPlayerParkedCar(null);
});

test("combines player parked car and dynamic traffic solids", () => {
  const out: SolidVolume[] = [];
  setPlayerParkedCar({ x: 14, z: 5.4, yaw: 0, body: "sports" }); // hood + cabin (2)
  setTrafficSolids([
    { id: "t-0", x: 0, z: 0, yaw: 0, body: "jeepney" }, // boxOnly (1)
  ]);
  assert.equal(collectDynamicSolids(out), 3);
  assert.deepEqual(
    out.map((s) => s.id),
    ["player-car-hood", "player-car-cabin", "t-0"],
  );

  // pushTrafficSolid appends cleanly after clearTrafficSolids
  clearTrafficSolids();
  pushTrafficSolid("t-1", 3, 4, 0, "ambulance");
  assert.equal(collectDynamicSolids(out), 3);
  assert.deepEqual(
    out.map((s) => s.id),
    ["player-car-hood", "player-car-cabin", "t-1"],
  );

  // count cap works on setTrafficSolids
  setTrafficSolids(
    [
      { id: "a", x: 0, z: 0, yaw: 0, body: "jeepney" },
      { id: "b", x: 5, z: 0, yaw: 0, body: "jeepney" },
    ],
    1,
  );
  assert.equal(collectDynamicSolids(out), 3);
  assert.equal(out[2].id, "a");

  clearTrafficSolids();
  setPlayerParkedCar(null);
  assert.equal(collectDynamicSolids(out), 0);
});

test("setTrafficSolids replaces IDs cleanly and clears on empty array", () => {
  const out: SolidVolume[] = [];
  setPlayerParkedCar(null);

  setTrafficSolids([
    { id: "traffic-2", x: 1, z: 2, yaw: 0, body: "jeepney" },
    { id: "traffic-5", x: 10, z: 2, yaw: 0, body: "sedan" },
  ]);
  assert.equal(collectDynamicSolids(out), 4);
  assert.equal(out[0].id, "traffic-2");
  assert.equal(out[1].id, "traffic-5-hood");

  // Drop car 2; only car 5 remains and old slots are not leaked
  setTrafficSolids([{ id: "traffic-5", x: 10, z: 2, yaw: 0, body: "sedan" }]);
  assert.equal(collectDynamicSolids(out), 3);
  assert.deepEqual(
    out.map((s) => s.id),
    ["traffic-5-hood", "traffic-5-cabin", "traffic-5-trunk"],
  );

  // Empty array clears all traffic solids
  setTrafficSolids([]);
  assert.equal(collectDynamicSolids(out), 0);
});
