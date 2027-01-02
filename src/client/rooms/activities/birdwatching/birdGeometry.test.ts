// Procedural bird meshes remain small, colored, finite and distinct at low tier.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BIRDS } from "../../../../game/hobbies/birdwatching.ts";
import { geometryFor } from "./birdGeometry.ts";

test("all eight birds produce a single low-cost vertex-colored geometry", () => {
  const sizes = new Set<string>();
  for (const bird of BIRDS) {
    const geometry = geometryFor(bird);
    const points = geometry.getAttribute("position");
    assert.ok(points.count > 0 && points.count / 3 < 4000, bird.id);
    assert.equal(geometry.getAttribute("color").count, points.count);
    assert.ok(Array.from(points.array).every(Number.isFinite));
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;
    assert.ok(bounds);
    sizes.add([bounds.max.x, bounds.max.y, bounds.max.z].join(","));
    geometry.dispose();
  }
  assert.ok(sizes.size >= 6);
});
