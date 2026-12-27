// Mermaid cove: swimmers stay on their loops in the lagoon clear of the rocks,
// swimPose fills the object it is given, and the singer sits by the shells.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import {
  COVE_ROCKS,
  EXIT,
  LOG_SEATS,
  SAND,
  SHELL_SPOTS,
  SPAWN,
  SINGER_SPOT,
  SWIM_LOOPS,
  swimPose,
} from "./mermaidCove.ts";
import { ROOMS } from "../../core/rooms.ts";
import type { Vec2 } from "../../world/walk.ts";

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;

test("a swimmer stays on her loop's ellipse", () => {
  for (const loop of SWIM_LOOPS) {
    for (let t = 0; t < 60; t += 0.7) {
      const { x, z } = swimPose(loop, t);
      const u = (x - loop.center[0]) / loop.radii[0];
      const v = (z - loop.center[1]) / loop.radii[1];
      assert.ok(near(u * u + v * v, 1, 1e-9));
    }
  }
});

test("a swimmer's nose (her -z) points where she swims next", () => {
  for (const loop of SWIM_LOOPS) {
    for (let t = 0; t < 30; t += 1.3) {
      const now = swimPose(loop, t);
      const next = swimPose(loop, t + 0.01);
      const dx = next.x - now.x;
      const dz = next.z - now.z;
      const len = Math.hypot(dx, dz);
      // yaw turns the model's -z to (-sin yaw, -cos yaw)
      const dot = (-Math.sin(now.yaw) * dx + -Math.cos(now.yaw) * dz) / len;
      assert.ok(dot > 0.999, `loop at t=${t}: heading off by ${dot}`);
    }
  }
});

test("swimPose fills and returns the object it is given", () => {
  const out = { x: 0, z: 0, yaw: 0 };
  const loop = SWIM_LOOPS[0];
  assert.ok(loop);
  assert.equal(swimPose(loop, 3, out), out);
  assert.deepEqual(out, swimPose(loop, 3));
});

test("the swim loops stay in the lagoon and clear of the rocks", () => {
  for (const loop of SWIM_LOOPS) {
    for (let t = 0; t < 60; t += 0.25) {
      const { x, z } = swimPose(loop, t);
      // a mermaid is about 3 m long, so keep 1.5 m of water to the sand
      assert.ok(z < SAND.z0 - 1.5, `z ${z} is too near the beach`);
      for (const rock of COVE_ROCKS) {
        const gap = Math.hypot(x - rock.x, z - rock.z) - rock.r;
        assert.ok(gap > 1, `loop passes ${gap.toFixed(2)} m from a rock`);
      }
    }
  }
});

test("the singer comes in to sing in the water, in front of the shells", () => {
  const [x, z] = SINGER_SPOT;
  assert.ok(z < SAND.z0 && z > SAND.z0 - 3);
  assert.ok(x > SAND.x0 && x < SAND.x1);
});

test("cove decorations have blockers and leave the entry and singing shells clear", () => {
  const area = areaOf(ROOMS["mermaid-cove"]);
  const blocked = (at: Vec2) => isBlocked(area, at);

  // The throne and fountain both occupy the sand.
  assert.ok(blocked([-4.8, 5.1]));
  assert.ok(blocked([6, 3.65]));
  assert.ok(blocked([1.25, 8.5]));

  // The center aisle and the strip in front of the shells stay connected.
  for (let z = 3.4; z <= EXIT[1]; z += 0.1) {
    for (const x of [-0.45, 0, 0.45]) assert.ok(!blocked([x, z]));
  }
  for (let x = -4.5; x <= 4.5; x += 0.1) {
    assert.ok(!blocked([x, 3.4]));
  }
  for (const at of [SPAWN, EXIT, ...LOG_SEATS, ...SHELL_SPOTS]) {
    assert.ok(!blocked(at));
  }
});
