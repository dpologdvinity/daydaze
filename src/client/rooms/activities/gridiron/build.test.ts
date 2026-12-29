// Unit tests for Gridiron scoreboard post placement relative to stand banks.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { Kit } from "../../shops/food/real/kit.ts";
import {
  BANKS,
  addScoreboardPosts,
  SCOREBOARD_POST_RADIUS,
  SCOREBOARD_POST_XS,
  SCOREBOARD_POST_Z,
} from "./build.ts";

const STEP_DEPTH = 0.9;
const FRONT_BARRIER_BACK = -0.27;
const BACK_WALL_THICKNESS = 0.3;

function toBankLocal(
  bank: (typeof BANKS)[number],
  x: number,
  z: number,
): { along: number; back: number } {
  const cos = Math.cos(bank.yaw);
  const sin = Math.sin(bank.yaw);
  const dx = x - bank.at[0];
  const dz = z - bank.at[1];
  return {
    along: dx * cos - dz * sin,
    back: -dx * sin - dz * cos,
  };
}

describe("gridiron scoreboard posts", () => {
  it("sit outside every stand bank footprint", () => {
    for (const x of SCOREBOARD_POST_XS) {
      for (const [i, bank] of BANKS.entries()) {
        const { along, back } = toBankLocal(bank, x, SCOREBOARD_POST_Z);
        const insideAlong =
          Math.abs(along) <= bank.length / 2 + SCOREBOARD_POST_RADIUS;
        const insideBack =
          back >= FRONT_BARRIER_BACK - SCOREBOARD_POST_RADIUS &&
          back <=
            bank.rows * STEP_DEPTH +
              BACK_WALL_THICKNESS +
              SCOREBOARD_POST_RADIUS;
        assert.equal(
          insideAlong && insideBack,
          false,
          `post at (${x}, ${SCOREBOARD_POST_Z}) overlaps BANKS[${i}] (along=${along.toFixed(2)}, back=${back.toFixed(2)})`,
        );
      }
    }
  });

  it("builds two 12 m posts at the scoreboard's x offsets and z", () => {
    const kit = new Kit();
    addScoreboardPosts(kit);
    const box = new THREE.Box3().setFromObject(kit.build());
    const r = SCOREBOARD_POST_RADIUS;
    const [x0, x1] = [
      Math.min(...SCOREBOARD_POST_XS),
      Math.max(...SCOREBOARD_POST_XS),
    ];
    const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
    assert.ok(near(box.min.x, x0 - r) && near(box.max.x, x1 + r));
    assert.ok(
      near(box.min.z, SCOREBOARD_POST_Z - r) &&
        near(box.max.z, SCOREBOARD_POST_Z + r),
    );
    assert.ok(near(box.min.y, 0) && near(box.max.y, 12));
  });
});
