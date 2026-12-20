// Which walk-in interiors mount (#666): the room she is in and the doorway
// she stands in first, then the storefronts her camera can see through
// glass, nearest first within the frame budget, with a grace period before a
// hidden room unmounts so the edge of the view never thrashes.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec2 } from "../walk.ts";
import {
  GRACE_SECONDS,
  InteriorStreamer,
  STREAM_MOUNT,
  STREAM_RELEASE,
  type StreamView,
} from "./interiorStream.ts";
import { WALK_INS, type WalkIn } from "./walkIns.ts";

const FOV = (70 * Math.PI) / 180;

/** A point `out` meters out from the door's center (negative: inside). */
const outFrom = (w: WalkIn, out: number, along = 0): Vec2 => {
  const [nx, nz] = w.aperture.normal;
  return [
    w.aperture.center[0] + nx * out - nz * along,
    w.aperture.center[1] + nz * out + nx * along,
  ];
};

/** A camera 1.7 m up at `from`, looking at the ground point `to`. */
function look(from: Vec2, to: Vec2, halfFov = FOV): StreamView {
  const dx = to[0] - from[0],
    dz = to[1] - from[1];
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: from[0],
    y: 1.7,
    z: from[1],
    fx: dx / len,
    fy: 0,
    fz: dz / len,
    halfFov,
  };
}

const venue = (id: string): WalkIn => {
  const w = WALK_INS.find((p) => p.venue === id);
  assert.ok(w, id);
  return w;
};

test("the room she is inside is pinned, even looking away", () => {
  const w = venue("sushi-bar");
  const at = outFrom(w, -4);
  const s = new InteriorStreamer();
  // she faces the back wall's far side; the camera looks along the wall
  const away = look(at, outFrom(w, -30));
  assert.deepEqual(s.update(away, at, 0, 1, STREAM_MOUNT), ["sushi-bar"]);
});

test("the doorway pins its room, with the camera turned to the street", () => {
  const w = venue("ramen-shop");
  const at = outFrom(w, 0.5);
  const s = new InteriorStreamer();
  const street = look(at, outFrom(w, 40, 20));
  assert.deepEqual(s.update(street, at, 0, 1, STREAM_MOUNT), ["ramen-shop"]);
});

test("a storefront mounts when the sidewalk camera faces its glass, not when it looks away", () => {
  const w = venue("ramen-shop");
  const at = outFrom(w, 8);
  const toGlass = new InteriorStreamer();
  assert.deepEqual(
    toGlass.update(look(at, outFrom(w, 0)), at, 0, 1, STREAM_MOUNT),
    ["ramen-shop"],
  );
  const turned = new InteriorStreamer();
  assert.deepEqual(
    turned.update(look(at, outFrom(w, 30)), at, 0, 1, STREAM_MOUNT),
    [],
  );
});

test("the back of a building shows no room: facing its facade through it mounts nothing", () => {
  const w = venue("ramen-shop");
  const [nx, nz] = w.aperture.normal;
  // how deep the footprint runs behind the door's plane
  const depth = Math.max(
    ...w.footprint.map(
      (p) =>
        -(
          (p[0] - w.aperture.center[0]) * nx +
          (p[1] - w.aperture.center[1]) * nz
        ),
    ),
  );
  const behind = outFrom(w, -(depth + 4));
  const s = new InteriorStreamer();
  const view = look(behind, outFrom(w, 0));
  assert.deepEqual(s.update(view, behind, 0, 2, STREAM_MOUNT), []);
});

test("a storefront too far to matter is skipped, and a mounted one holds to the release radius", () => {
  const w = venue("ramen-shop");
  const faceDoor = (out: number) => {
    const at = outFrom(w, out);
    return { at, view: look(at, outFrom(w, 0)) };
  };
  // the opening's nearest sample is a few meters off the door's center, so
  // stay clear of the radii with 6 m of margin each side
  const far = faceDoor(STREAM_MOUNT + 8);
  const cold = new InteriorStreamer();
  assert.deepEqual(cold.update(far.view, far.at, 0, 1, STREAM_MOUNT), []);
  const between = faceDoor((STREAM_MOUNT + STREAM_RELEASE) / 2 + 1);
  const warm = new InteriorStreamer();
  const close = faceDoor(6);
  warm.update(close.view, close.at, 0, 1, STREAM_MOUNT);
  assert.deepEqual(warm.update(between.view, between.at, 1, 1, STREAM_MOUNT), [
    "ramen-shop",
  ]);
  const gone = faceDoor(STREAM_RELEASE + 20);
  assert.deepEqual(warm.update(gone.view, gone.at, 1.1, 1, STREAM_MOUNT), [
    "ramen-shop",
  ]);
  assert.deepEqual(
    warm.update(gone.view, gone.at, 1.1 + GRACE_SECONDS + 0.1, 1, STREAM_MOUNT),
    [],
  );
});

test("a room that leaves the view stays for the grace period, and comes back without a gap", () => {
  const w = venue("ramen-shop");
  const at = outFrom(w, 8);
  const toGlass = look(at, outFrom(w, 0));
  const turned = look(at, outFrom(w, 30));
  const s = new InteriorStreamer();
  assert.deepEqual(s.update(toGlass, at, 10, 1, STREAM_MOUNT), ["ramen-shop"]);
  assert.deepEqual(s.update(turned, at, 10.5, 1, STREAM_MOUNT), ["ramen-shop"]);
  // back in view before the grace ran out: the clock restarts
  assert.deepEqual(s.update(toGlass, at, 11, 1, STREAM_MOUNT), ["ramen-shop"]);
  assert.deepEqual(s.update(turned, at, 12.5, 1, STREAM_MOUNT), ["ramen-shop"]);
  assert.deepEqual(
    s.update(turned, at, 12.5 + GRACE_SECONDS + 0.1, 1, STREAM_MOUNT),
    [],
  );
});

test("a busy row mounts the nearest within the cap; the occupied room outranks a nearer window", () => {
  const ramen = venue("ramen-shop");
  const sushi = venue("sushi-bar");
  const mid: Vec2 = [
    (ramen.aperture.center[0] + sushi.aperture.center[0]) / 2,
    (ramen.aperture.center[1] + sushi.aperture.center[1]) / 2,
  ];
  const [nx, nz] = ramen.aperture.normal;
  const at: Vec2 = [mid[0] + nx * 7, mid[1] + nz * 7];
  const wide = look(at, mid, (95 * Math.PI) / 180);
  const both = new InteriorStreamer().update(wide, at, 0, 2, STREAM_MOUNT);
  assert.deepEqual([...both].sort(), ["ramen-shop", "sushi-bar"]);
  const one = new InteriorStreamer().update(wide, at, 0, 1, STREAM_MOUNT);
  assert.equal(one.length, 1);
  // inside Steam Ladle, the camera looks out at its neighbor: she is pinned
  const inside = outFrom(ramen, -3);
  const outward = look(inside, outFrom(sushi, 6), (95 * Math.PI) / 180);
  const pinned = new InteriorStreamer().update(
    outward,
    inside,
    0,
    1,
    STREAM_MOUNT,
  );
  assert.deepEqual(pinned, ["ramen-shop"]);
});

test("an unchanged pick returns the same array, so the client skips a render", () => {
  const w = venue("ramen-shop");
  const at = outFrom(w, 8);
  const view = look(at, outFrom(w, 0));
  const s = new InteriorStreamer();
  const first = s.update(view, at, 0, 1, STREAM_MOUNT);
  assert.equal(s.update(view, at, 0.2, 1, STREAM_MOUNT), first);
});

test("repeated passes keep the mounted set bounded by the cap", () => {
  const s = new InteriorStreamer();
  let t = 0;
  for (let pass = 0; pass < 6; pass++)
    for (const w of WALK_INS) {
      for (const out of [20, 8, 0.5, -3, 8, 20]) {
        t += 0.6;
        const at = outFrom(w, out);
        const mounted = s.update(
          look(at, outFrom(w, 0)),
          at,
          t,
          2,
          STREAM_MOUNT,
        );
        assert.ok(mounted.length <= 2, `${w.venue} ${out}: ${mounted.length}`);
      }
    }
});
