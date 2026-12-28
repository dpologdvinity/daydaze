// Tests for the Catwalk's set-dressing placements: everything hangs inside the
// hall and under its ceiling, the bulbs ring each mirror, and every rail has
// its shirts.
import assert from "node:assert/strict";
import test from "node:test";
import { FLOOR_BOUNDS, RAILS, RUNWAY, VANITIES } from "./catwalk.ts";
import {
  BULB_SPOTS,
  BULBS,
  CHANDELIER_SPOTS,
  HANGER_SPOTS,
  LIGHT_SPOTS,
  MIRROR,
  SHIRT_COLORS,
  TRUSS_SPOTS,
  TRUSS_Y,
} from "./catwalkRig.ts";

const inHall = (x: number, z: number) =>
  x > FLOOR_BOUNDS.x0 &&
  x < FLOOR_BOUNDS.x1 &&
  z > FLOOR_BOUNDS.z0 &&
  z < FLOOR_BOUNDS.z1;

test("the rig's truss and lights hang inside the hall, over the runway", () => {
  // two rails of ten segments and four crosses of four
  assert.equal(TRUSS_SPOTS.length, 2 * 10 + 4 * 4);
  assert.equal(LIGHT_SPOTS.length, 16);
  for (const s of [...TRUSS_SPOTS, ...LIGHT_SPOTS]) {
    assert.ok(inHall(s.x, s.z), `${s.x},${s.z}`);
    assert.ok(s.y < TRUSS_Y && s.y > 4, `${s.y}`);
    assert.ok(Math.abs(s.x) <= 2.5 + 1e-9, `over the runway: ${s.x}`);
    assert.ok(s.z >= RUNWAY.z0 - 0.5 && s.z <= RUNWAY.z1 + 0.5, `${s.z}`);
  }
  // each light faces the runway's middle from its own side
  for (const l of LIGHT_SPOTS)
    assert.equal(Math.sign(l.x), -Math.sign(Math.sin(l.ry)));
});

test("each vanity's mirror is ringed with evenly spaced bulbs", () => {
  assert.equal(BULB_SPOTS.length, VANITIES.length * BULBS);
  VANITIES.forEach((v, i) => {
    const ring = BULB_SPOTS.slice(i * BULBS, (i + 1) * BULBS);
    for (const b of ring) {
      // the bulb sits on the mirror's ellipse in the vanity's frame, so its
      // offset from the mirror's center has the same length scaled by radii
      const dy = (b.y - MIRROR.y) / MIRROR.ry;
      const along = Math.hypot(b.x - v.x, b.z - v.z);
      assert.ok(Math.abs(dy) <= 1 + 1e-9);
      assert.ok(along <= Math.hypot(MIRROR.rx, MIRROR.z) + 1e-9, `${along}`);
      assert.ok(inHall(b.x, b.z));
    }
    // the ring closes: its highest and lowest bulbs are a mirror height apart
    const ys = ring.map((b) => b.y);
    assert.ok(
      Math.abs(Math.max(...ys) - Math.min(...ys) - 2 * MIRROR.ry) < 0.05,
    );
  });
});

test("every garment rail carries five shirts on its own bar, in rotating colors", () => {
  assert.equal(HANGER_SPOTS.length, RAILS.length * 5);
  RAILS.forEach((r, i) => {
    const shirts = HANGER_SPOTS.slice(i * 5, (i + 1) * 5);
    for (const s of shirts) {
      assert.equal(s.x, r.x);
      assert.ok(Math.abs(s.z - r.z) <= 0.52 + 1e-9);
    }
    assert.equal(new Set(shirts.map((s) => s.color)).size, 5);
  });
  assert.ok(HANGER_SPOTS.every((s) => SHIRT_COLORS.some((c) => c === s.color)));
});

test("the chandeliers hang inside the hall, clear of the runway and the rig", () => {
  assert.equal(CHANDELIER_SPOTS.length, 4);
  for (const c of CHANDELIER_SPOTS) {
    assert.ok(inHall(c.x, c.z));
    assert.ok(Math.abs(c.x) > RUNWAY.half + 2.5, `clear of the rig: ${c.x}`);
  }
});
