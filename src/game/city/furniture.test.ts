// Street furniture draw distances: small props vanish sooner than lamps, and
// sooner still on the low tier.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FURNITURE_KINDS,
  FURNITURE_LOD,
  FURNITURE_RANGE,
  PAD_RADIUS,
  furnitureDetail,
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

test("heavy furniture switches to its far twin past the near range and on the low tier", () => {
  assert.equal(furnitureDetail("fireescape", 20, false), "near");
  assert.equal(furnitureDetail("fireescape", 50, false), "far");
  assert.equal(furnitureDetail("fireescape", 80, false), null);
  assert.equal(furnitureDetail("fireescape", 10, true), null);

  assert.equal(furnitureDetail("bicycle", 15, false), "near");
  assert.equal(furnitureDetail("bicycle", 35, false), "far");
  assert.equal(furnitureDetail("bicycle", 60, false), null);

  // low tier always uses the far twin when in range
  assert.equal(furnitureDetail("newsbox", 10, true), "far");
  assert.equal(furnitureDetail("newsbox", 40, true), null);

  // overview scales the near threshold alongside visibility
  assert.equal(furnitureDetail("fountain", 10, false, true), "near");
  assert.equal(furnitureDetail("fountain", 30, false, true), "far");

  // kinds without a far twin stay near
  assert.equal(furnitureDetail("lamp", 70, false), "near");

  for (const kind of FURNITURE_KINDS) {
    const near = FURNITURE_LOD[kind];
    if (near !== undefined)
      assert.ok(
        near > 0 && near <= FURNITURE_RANGE[kind][1],
        `${kind}: ${near}`,
      );
  }
});

test("small transit machines use the full model when close even on low", () => {
  for (const kind of ["fare-kiosk", "ticket-terminal"] as const) {
    assert.equal(furnitureDetail(kind, 3, true), "near");
    assert.equal(furnitureDetail(kind, 15, true), "far");
    assert.equal(furnitureDetail(kind, 15, false), "near");
    assert.equal(furnitureDetail(kind, 40, false), "far");
  }
});

test("lodScale extends near-detail thresholds without ignoring overview or visibility", () => {
  // bicycle near range is 22 m (max visibility 50 m on high)
  assert.equal(furnitureDetail("bicycle", 30, false, false, 1), "far");
  assert.equal(furnitureDetail("bicycle", 30, false, false, 1.5), "near");
  assert.equal(furnitureDetail("bicycle", 60, false, false, 2.4), null);
  // low-tier small transit machines scale past 8 m when lodScale > 1, but stay far in overview
  assert.equal(furnitureDetail("fare-kiosk", 15, true, false, 1), "far");
  assert.equal(furnitureDetail("fare-kiosk", 15, true, false, 2.4), "near");
  assert.equal(furnitureDetail("fare-kiosk", 12, true, true, 2.4), "far");
});
