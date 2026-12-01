// Street furniture draw distances: small props vanish sooner than lamps, and
// sooner still on the low tier.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FURNITURE_KINDS,
  FURNITURE_RANGE,
  PAD_RADIUS,
  furnitureVisible,
} from "./furniture.ts";

test("small props vanish sooner than lamps, and sooner on the low tier", () => {
  assert.ok(furnitureVisible("lamp", 58, true));
  assert.ok(furnitureVisible("lamp", 70, false));
  // pulled out to the overview, props near her are not drawn, lamps included
  assert.ok(!furnitureVisible("bench", 30, true, true));
  assert.ok(furnitureVisible("bench", 10, true, true));
  assert.ok(!furnitureVisible("meter", 80, false));
  assert.ok(furnitureVisible("meter", 20, true));
  for (const kind of FURNITURE_KINDS) {
    const [low, high] = FURNITURE_RANGE[kind];
    assert.ok(low <= high, `${kind}: low range ${low} > high range ${high}`);
  }
});

test("contact pads are sized for the piece, and the lamp has one", () => {
  assert.ok(PAD_RADIUS.lamp !== undefined);
  for (const [kind, radius] of Object.entries(PAD_RADIUS))
    assert.ok(radius >= 0.3 && radius <= 2.5, `${kind} pad ${radius}`);
});
