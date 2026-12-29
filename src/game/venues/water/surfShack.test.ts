// Unit tests for Swell Surf Co. layout invariants (src/game/venues/water/surfShack.ts).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SHACK, SHACK_BOARD_COUNT, shackBoardZ } from "./surfShack.ts";

describe("surfShack east-wall board rack", () => {
  it("keeps every board strictly inside the north and south shack walls", () => {
    for (let i = 0; i < SHACK_BOARD_COUNT; i++) {
      const z = shackBoardZ(i);
      assert.ok(
        z > SHACK.z0 + 0.3,
        `board ${i} z=${z} must be > ${SHACK.z0 + 0.3}`,
      );
      assert.ok(
        z < SHACK.z1 - 0.3,
        `board ${i} z=${z} must be < ${SHACK.z1 - 0.3}`,
      );
    }
  });
});
