// Tests for measured GLB solid dimensions and prop classification in
// src/game/city/solidDimensions.ts.

import assert from "node:assert/strict";
import { test } from "node:test";
import { BODY_KEYS, BODY_LENGTH } from "../driving/bodies.ts";
import { FURNITURE_KINDS, type FurnitureKind } from "./street/furniture.ts";
import {
  CAR_HEIGHTS,
  FURNITURE_SOLIDS,
  type SolidDim,
} from "./solidDimensions.ts";

function near(actual: number, expected: number, label: string, tol = 0.05) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} ± ${tol}, got ${actual}`,
  );
}

test("every FurnitureKind has an entry in FURNITURE_SOLIDS", () => {
  for (const kind of FURNITURE_KINDS) {
    const dim = FURNITURE_SOLIDS[kind];
    assert.ok(dim, `missing FURNITURE_SOLIDS entry for "${kind}"`);
    assert.ok(
      dim.kind === "obb" || dim.kind === "cylinder",
      `${kind}: unexpected shape kind`,
    );
    if (dim.kind === "obb") {
      assert.ok(Number.isFinite(dim.hx) && dim.hx > 0, `${kind}: invalid hx`);
      assert.ok(Number.isFinite(dim.hz) && dim.hz > 0, `${kind}: invalid hz`);
    } else {
      assert.ok(Number.isFinite(dim.r) && dim.r > 0, `${kind}: invalid r`);
    }
    assert.ok(
      Number.isFinite(dim.height) && dim.height > 0,
      `${kind}: invalid height`,
    );
  }
});

test("flat, wall-mounted, and decorative foliage kinds have role skip", () => {
  const skipKinds: readonly FurnitureKind[] = [
    "blanket",
    "towel",
    "duck",
    "herb-3",
    "ivy",
    "ivy-2",
    "ivy-3",
    "wisteria",
    "hanging-planter",
    "acunit",
    "acunit-2",
    "fireescape",
    "fireescape-r",
  ];
  for (const kind of skipKinds) {
    assert.equal(
      FURNITURE_SOLIDS[kind].role,
      "skip",
      `${kind} must have role "skip"`,
    );
  }
});

test("arches have role arch and seats have role seat", () => {
  assert.equal(FURNITURE_SOLIDS["ivy-arch"].role, "arch");
  assert.equal(FURNITURE_SOLIDS["rose-arch"].role, "arch");

  for (const kind of ["bench", "boardbench", "chaise"] as const) {
    assert.equal(
      FURNITURE_SOLIDS[kind].role,
      "seat",
      `${kind} must have role "seat"`,
    );
  }
});

test("climbable street props match measured GLB dimensions", () => {
  type ExpectedProp =
    | { kind: "obb"; hx: number; hz: number; height: number }
    | { kind: "cylinder"; r: number; height: number };
  const expected: readonly (readonly [FurnitureKind, ExpectedProp])[] = [
    // From `node scripts/measure-solid-bounds.mjs`
    ["trashcan", { kind: "obb", hx: 0.262, hz: 0.342, height: 0.95 }],
    ["dumpster", { kind: "obb", hx: 1.0, hz: 0.531, height: 1.663 }],
    ["planter", { kind: "obb", hx: 0.633, hz: 0.335, height: 1.064 }],
    ["hydrant", { kind: "cylinder", r: 0.149, height: 0.749 }],
    ["mailbox", { kind: "obb", hx: 0.094, hz: 0.281, height: 1.15 }],
    ["newsbox", { kind: "obb", hx: 0.514, hz: 1.241, height: 1.1 }],
    ["bicycle", { kind: "obb", hx: 0.9, hz: 0.312, height: 1.061 }],
  ];

  for (const [kind, want] of expected) {
    const dim: SolidDim = FURNITURE_SOLIDS[kind];
    assert.equal(dim.role, "solid", `${kind}: expected role "solid"`);
    assert.equal(dim.climbable, true, `${kind}: expected climbable true`);
    assert.equal(dim.kind, want.kind, `${kind}: expected shape ${want.kind}`);
    near(dim.height, want.height, `${kind}.height`);
    if (dim.kind === "obb" && want.kind === "obb") {
      near(dim.hx, want.hx, `${kind}.hx`);
      near(dim.hz, want.hz, `${kind}.hz`);
    } else if (dim.kind === "cylinder" && want.kind === "cylinder") {
      near(dim.r, want.r, `${kind}.r`);
    }
  }
});

test("every BodyKey and jeepney has valid CAR_HEIGHTS", () => {
  const keys = [...BODY_KEYS, "jeepney"] as const;
  for (const key of keys) {
    const h = CAR_HEIGHTS[key];
    assert.ok(h, `missing CAR_HEIGHTS entry for "${key}"`);
    assert.ok(h.hoodY > 0 && Number.isFinite(h.hoodY), `${key}: invalid hoodY`);
    assert.ok(h.roofY > 0 && Number.isFinite(h.roofY), `${key}: invalid roofY`);
    assert.ok(
      h.trunkY > 0 && Number.isFinite(h.trunkY),
      `${key}: invalid trunkY`,
    );
    assert.ok(h.hoodY <= h.roofY, `${key}: hoodY must be <= roofY`);
    assert.ok(h.trunkY <= h.roofY, `${key}: trunkY must be <= roofY`);
    assert.ok(h.hoodLen >= 0, `${key}: hoodLen must be >= 0`);
    assert.ok(h.cabinLen > 0, `${key}: cabinLen must be > 0`);
    const maxLen = key === "jeepney" ? 5.75 : BODY_LENGTH[key] + 0.05;
    assert.ok(
      h.hoodLen + h.cabinLen <= maxLen,
      `${key}: hoodLen + cabinLen (${h.hoodLen + h.cabinLen}) exceeds ${maxLen}`,
    );
  }
  assert.equal(CAR_HEIGHTS.ambulance.boxOnly, true);
  assert.equal(CAR_HEIGHTS.schoolbus.boxOnly, true);
});
