// The facade crowns stand on their venue's door, facing the street, and every
// registered crown finds its walk-in.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FACADE_CROWNS, PLACED_CROWNS, crownPose } from "./facadeCrowns.ts";

test("every crown belongs to a walk-in venue", () => {
  assert.equal(PLACED_CROWNS.length, FACADE_CROWNS.length);
});

for (const { crown, walkIn, pose } of PLACED_CROWNS) {
  const { center, normal } = walkIn.aperture;
  test(`${crown.venue}: the crown is centered over the door, its back on the facade`, () => {
    const [x, , z] = pose.position;
    // along the door's normal: the back face (half a depth behind the center) is just off the wall
    const out = (x - center[0]) * normal[0] + (z - center[1]) * normal[1];
    assert.ok(Math.abs(out - crown.depth / 2) < 0.05, `${out} m out`);
    // across the facade: no offset from the door's center
    const across = (x - center[0]) * normal[1] - (z - center[1]) * normal[0];
    assert.ok(Math.abs(across) < 1e-9);
  });

  test(`${crown.venue}: the crown faces the street`, () => {
    // three.js rotation.y turns +z to (sin yaw, cos yaw)
    assert.ok(Math.abs(Math.sin(pose.yaw) - normal[0]) < 1e-9);
    assert.ok(Math.abs(Math.cos(pose.yaw) - normal[1]) < 1e-9);
  });

  test(`${crown.venue}: the crown is over the door and windows and inside the frontage`, () => {
    const tops = walkIn.openings.map((o) => o.top);
    assert.ok(crown.bottom > Math.max(...tops));
    const xs = walkIn.footprint.map(([x]) => x);
    const zs = walkIn.footprint.map(([, z]) => z);
    const frontage = Math.max(
      Math.max(...xs) - Math.min(...xs),
      Math.max(...zs) - Math.min(...zs),
    );
    assert.ok(crown.width < frontage);
  });
}

test("a crown moves with its door", () => {
  const first = PLACED_CROWNS[0];
  assert.ok(first);
  const moved = {
    ...first.walkIn,
    aperture: {
      ...first.walkIn.aperture,
      center: [10, 20] as const,
      normal: [0, 1] as const,
    },
  };
  const pose = crownPose(moved, first.crown);
  assert.equal(pose.position[0], 10);
  assert.ok(
    Math.abs(pose.position[2] - (20 + first.crown.depth / 2 + 0.01)) < 1e-9,
  );
  assert.equal(pose.yaw, 0);
});
