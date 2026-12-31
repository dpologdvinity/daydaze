// Regression tests for the Aquarium reef wall staying clear of the seal show pool (#2071).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CreaturePose } from "../../creatures/Creature.tsx";
import { POOL } from "../../../game/events/sealShow.ts";
import { REEF_Z, reef } from "./aquarium/reef.ts";

function insidePool(x: number, z: number): boolean {
  return x >= POOL.x0 && x <= POOL.x1 && z >= POOL.z0 && z <= POOL.z1;
}

describe("Aquarium reef wall vs seal show pool", () => {
  it("stops the reef wall z range short of the seal pool", () => {
    assert.ok(
      REEF_Z.z1 < POOL.z0,
      `REEF_Z.z1 (${REEF_Z.z1}) must be less than POOL.z0 (${POOL.z0})`,
    );
  });

  it("keeps every sampled reef fish position outside the seal pool", () => {
    const pose: CreaturePose = { x: 0, y: 0, z: 0, yaw: 0, clip: "idle" };
    for (let i = 0; i < 22; i++) {
      for (let t = 0; t < 20; t += 0.25) {
        reef(pose, t, i);
        assert.equal(
          insidePool(pose.x, pose.z),
          false,
          `fish ${i} at t=${t} entered POOL: (${pose.x.toFixed(2)}, ${pose.z.toFixed(2)})`,
        );
      }
    }
  });
});
