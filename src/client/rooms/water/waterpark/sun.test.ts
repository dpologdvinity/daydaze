// Tests that the water park's directional light points toward the visible sun
// disc and that the pool's floats share the water shader's uTime uniform.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SUN_POSITION } from "./Sky.tsx";

test("WaterPark directionalLight uses SUN_POSITION from Sky.tsx", () => {
  const skySrc = readFileSync(new URL("./Sky.tsx", import.meta.url), "utf8");
  const parkSrc = readFileSync(
    new URL("../WaterPark.tsx", import.meta.url),
    "utf8",
  );
  assert.deepEqual(SUN_POSITION, [-34, 40, -70]);
  assert.match(skySrc, /<mesh\s+position=\{SUN_POSITION\}>/);
  assert.match(parkSrc, /<directionalLight\s+position=\{SUN_POSITION\}/);
});

test("Pool shares water.uniforms.uTime with Floats", () => {
  const poolSrc = readFileSync(new URL("./Pool.tsx", import.meta.url), "utf8");
  assert.match(poolSrc, /<Floats\s+time=\{water\.uniforms\.uTime\}\s*\/>/);
  assert.doesNotMatch(poolSrc, /clock\.elapsedTime/);
});
