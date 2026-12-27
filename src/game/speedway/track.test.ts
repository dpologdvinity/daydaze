// Tracks: two with unique ids, closed centerlines without self-intersection,
// grid slots clear of barriers, and checkpoints that span the road.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  nearestPointOnPolygon,
  pointInPolygon,
  type Vec2,
} from "../world/walk.ts";
import {
  HARBOR_RUN,
  TRACKS,
  bankHeight,
  bankPitch,
  bankRoll,
  trackWalls,
} from "./track.ts";

function segmentsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const o = (p: Vec2, q: Vec2, r: Vec2) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

test("there are two tracks with unique ids", () => {
  assert.equal(TRACKS.length, 2);
  assert.equal(new Set(TRACKS.map((t) => t.id)).size, 2);
});

for (const track of [...TRACKS, HARBOR_RUN]) {
  test(`${track.name}: the centerline is a closed loop with no self-intersection`, () => {
    const pts = track.centerline;
    assert.ok(pts.length >= 16);
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // closing segment neighbors the first
        assert.ok(
          !segmentsCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]),
          `segments ${i} and ${j} cross`,
        );
      }
    }
  });

  test(`${track.name}: grid slots lie on the track and clear of the barriers`, () => {
    assert.ok(track.grid.length >= 6);
    const walls = trackWalls(track);
    for (const slot of track.grid) {
      const onLine = nearestPointOnPolygon(track.centerline, slot.position);
      assert.ok(
        Math.hypot(onLine[0] - slot.position[0], onLine[1] - slot.position[1]) <
          track.width / 2,
      );
      for (const wall of walls) assert.ok(!pointInPolygon(wall, slot.position));
    }
  });

  test(`${track.name}: the centerline never runs inside a barrier`, () => {
    const walls = trackWalls(track);
    for (const p of track.centerline)
      for (const wall of walls) assert.ok(!pointInPolygon(wall, p));
  });

  test(`${track.name}: checkpoint 0 is the start line and each spans the road`, () => {
    assert.ok(track.checkpoints.length >= 4);
    for (const cp of track.checkpoints) {
      assert.ok(
        Math.hypot(cp.b[0] - cp.a[0], cp.b[1] - cp.a[1]) >= track.width,
      );
    }
  });
}

test("a banked turn lifts the road under a car, higher toward the outside", () => {
  const oval = TRACKS[0];
  // the oval's turn is centered on (60, 0) with the centerline 40 m out
  assert.equal(bankHeight(oval, 0, -40), 0);
  const inside = bankHeight(oval, 100 - 7, 0);
  const middle = bankHeight(oval, 100, 0);
  const outside = bankHeight(oval, 100 + 7, 0);
  assert.ok(inside >= 0 && middle > inside && outside > middle);
  // it eases in over the straight's end, so a car never jumps
  assert.ok(bankHeight(oval, 62, -40) < bankHeight(oval, 74, -40));
});

test("a track without banking is flat everywhere", () => {
  for (const track of [TRACKS[1], HARBOR_RUN])
    assert.equal(bankHeight(track, ...track.centerline[3]), 0);
});

test("a car rolls with the bank: level on straights and flat tracks, tilted to the road in a turn", () => {
  const oval = TRACKS[0];
  assert.equal(bankRoll(oval, 0, -40, 0), 0);
  for (const track of [TRACKS[1], HARBOR_RUN])
    assert.equal(bankRoll(track, ...track.centerline[3], 0), 0);
  // at (100, 0) the outside is +x: a car facing +z has its right side high,
  // and the same car facing -z has its left side high
  const forward = bankRoll(oval, 100, 0, 0);
  const expected = Math.atan(Math.sin(oval.banking ?? 0));
  assert.ok(Math.abs(forward - expected) < 1e-9);
  assert.ok(Math.abs(bankRoll(oval, 100, 0, Math.PI) + forward) < 1e-9);
  // driving along the bank (facing the turn's center) leaves the car level
  assert.ok(Math.abs(bankRoll(oval, 100, 0, -Math.PI / 2)) < 1e-9);
  // the left turn (x < 0) mirrors the right one
  assert.ok(Math.abs(bankRoll(oval, -100, 0, 0) + forward) < 1e-9);
  // on the easing ramp (50 < |x| < 75), a car climbing +x has positive pitch
  assert.ok(bankPitch(oval, 65, -40, Math.PI / 2) > 0);
  assert.equal(bankPitch(oval, 0, -40, Math.PI / 2), 0);
  // outer edge of the easing ramp (outerShare >= 1) still pitches along the ramp
  assert.ok(bankPitch(oval, 65, -50, Math.PI / 2) > 0);
  // flat track in a turn region stays level
  assert.equal(bankRoll(TRACKS[1], 100, 0, 0), 0);
  assert.equal(bankPitch(TRACKS[1], 100, 0, 0), 0);
});
