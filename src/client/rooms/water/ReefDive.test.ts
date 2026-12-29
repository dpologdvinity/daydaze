// Focused regression tests for ReefDive placement and reduced-motion sighting timing.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const source = readFileSync(
  resolve(import.meta.dirname, "ReefDive.tsx"),
  "utf8",
);

describe("ReefDive", () => {
  it("computes jelly lift >= 3 for negative, zero, and positive x", () => {
    const jellyLift = (x: number) => 3 + (((x % 3) + 3) % 3);
    for (const x of [-10, -5, -3, -2, -1, -0.5, 0, 0.5, 1, 2, 3, 5, 10]) {
      const lift = jellyLift(x);
      assert.ok(
        lift >= 3 && lift < 6,
        `expected 3 <= lift < 6 for x=${x}, got ${lift}`,
      );
    }
    assert.match(
      source,
      /lift:\s*3\s*\+\s*\(\(\(j\.at\[0\]\s*%\s*3\)\s*\+\s*3\)\s*%\s*3\)/,
    );
  });

  it("places the anchor on terrainY instead of a fixed y", () => {
    assert.match(
      source,
      /name="anchor"[\s\S]*?terrainY\(WRECK\.at\[0\]\s*\+\s*7,\s*WRECK\.at\[1\]\s*\+\s*3\)/,
    );
  });

  it("uses the same reduced-motion clock in Diving as Swimmer", () => {
    const divingMatch = source.match(/function Diving[\s\S]*?^}/m);
    assert.ok(divingMatch, "expected Diving component");
    const divingBody = divingMatch[0];
    assert.match(divingBody, /const calm = useReducedMotion\(\);/);
    assert.match(
      divingBody,
      /lifePose\(life,\s*i,\s*calm\s*\?\s*0\s*:\s*clock\(\),\s*scratch\.current\)/,
    );
  });
});
