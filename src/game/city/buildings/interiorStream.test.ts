// Which walk-in interiors mount (#666): the room she is in and the doorway
// she stands in first, then the storefronts her camera can see through
// glass, nearest first within the frame budget, with a grace period before a
// hidden room unmounts so the edge of the view never thrashes.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec2 } from "../../core/walk.ts";
import {
  GRACE_SECONDS,
  InteriorStreamer,
  STREAM_MOUNT,
  STREAM_RELEASE,
  type StreamView,
} from "./interiorStream.ts";
import { WALK_INS, pointOutFrom as outFrom, type WalkIn } from "./walkIns.ts";

const FOV = (70 * Math.PI) / 180;

/** A camera 1.7 m up at `from`, looking at the ground point `to`. */
function look(from: Vec2, to: Vec2, halfFov = FOV, pitch = 0): StreamView {
  const dx = to[0] - from[0],
    dz = to[1] - from[1];
  const len = Math.hypot(dx, dz) || 1;
  const flat = Math.cos(pitch);
  return {
    x: from[0],
    y: 1.7,
    z: from[1],
    fx: (dx / len) * flat,
    fy: Math.sin(pitch),
    fz: (dz / len) * flat,
    halfFov,
  };
}

/** The same view with the camera lifted to height `y`. */
const raised = (v: StreamView, y: number): StreamView => ({ ...v, y });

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
  // the nearer door wins the one slot
  const nearer =
    Math.hypot(
      at[0] - ramen.aperture.center[0],
      at[1] - ramen.aperture.center[1],
    ) <
    Math.hypot(
      at[0] - sushi.aperture.center[0],
      at[1] - sushi.aperture.center[1],
    )
      ? "ramen-shop"
      : "sushi-bar";
  assert.deepEqual(one, [nearer]);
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

test("a mounted room keeps its slot against a neighbor that is only slightly nearer", () => {
  const ramen = venue("ramen-shop");
  const sushi = venue("sushi-bar");
  const wide = (95 * Math.PI) / 180;
  const [nx, nz] = ramen.aperture.normal;
  const between: Vec2 = [
    (ramen.aperture.center[0] + sushi.aperture.center[0]) / 2,
    (ramen.aperture.center[1] + sushi.aperture.center[1]) / 2,
  ];
  const at = (shift: number): Vec2 => {
    // slide along the row toward `sushi` by `shift` meters
    const [ax, az] = [
      sushi.aperture.center[0] - ramen.aperture.center[0],
      sushi.aperture.center[1] - ramen.aperture.center[1],
    ];
    const len = Math.hypot(ax, az);
    return [
      between[0] + nx * 8 + (ax / len) * shift,
      between[1] + nz * 8 + (az / len) * shift,
    ];
  };
  const s = new InteriorStreamer();
  // start nearer ramen, so it takes the one slot
  const start = at(-1);
  assert.deepEqual(
    s.update(look(start, between, wide), start, 0, 1, STREAM_MOUNT),
    ["ramen-shop"],
  );
  // a meter past the middle, sushi is nearer by a little: ramen holds on
  const past = at(1);
  assert.deepEqual(
    s.update(look(past, between, wide), past, 0.5, 1, STREAM_MOUNT),
    ["ramen-shop"],
  );
  // well past it, sushi is clearly nearer and takes over
  const far = at(8);
  assert.deepEqual(
    s.update(look(far, between, wide), far, 1, 1, STREAM_MOUNT),
    ["sushi-bar"],
  );
});

test("a wide window seen close and from the side still mounts with a narrow lens", () => {
  const w = venue("ramen-shop");
  const narrow = (25 * Math.PI) / 180;
  const window = w.openings.find((o) => o.kind === "window");
  assert.ok(window);
  // 2.5 m out from the window's middle, then 3 m along the facade, looking
  // at the window's middle: the nearest edge is far off the lens's axis
  const mid: Vec2 = [
    (window.a[0] + window.b[0]) / 2,
    (window.a[1] + window.b[1]) / 2,
  ];
  const [nx, nz] = w.aperture.normal;
  const along = [-nz, nx];
  const at: Vec2 = [
    mid[0] + nx * 2.5 + along[0] * 3,
    mid[1] + nz * 2.5 + along[1] * 3,
  ];
  const s = new InteriorStreamer();
  assert.deepEqual(s.update(look(at, mid, narrow), at, 0, 1, STREAM_MOUNT), [
    "ramen-shop",
  ]);
});

test("a camera pitched at the sky or the ground does not see the glass", () => {
  const w = venue("ramen-shop");
  const at = outFrom(w, 8);
  const up = new InteriorStreamer();
  assert.deepEqual(
    up.update(look(at, outFrom(w, 0), FOV / 2, 1.3), at, 0, 1, STREAM_MOUNT),
    [],
  );
});

test("a camera high over a footprint does not pin the room under it", () => {
  const w = venue("ramen-shop");
  const [a, , c] = w.footprint;
  const over: Vec2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
  const view = raised(look(over, outFrom(w, 30)), 60);
  const away = outFrom(w, 40, 40);
  assert.deepEqual(
    new InteriorStreamer().update(view, away, 0, 1, STREAM_MOUNT),
    [],
  );
});

test("nothing mounts when the cap is zero, even inside a room", () => {
  const w = venue("sushi-bar");
  const at = outFrom(w, -4);
  assert.deepEqual(
    new InteriorStreamer().update(
      look(at, outFrom(w, 0)),
      at,
      0,
      0,
      STREAM_MOUNT,
    ),
    [],
  );
});

test("a room in its grace period gives its slot to one that is wanted now", () => {
  const ramen = venue("ramen-shop");
  const sushi = venue("sushi-bar");
  const s = new InteriorStreamer();
  const at = outFrom(ramen, 8);
  assert.deepEqual(
    s.update(look(at, outFrom(ramen, 0)), at, 0, 1, STREAM_MOUNT),
    ["ramen-shop"],
  );
  // she turns, with a narrow lens, to Sushi Bar's glass: Steam Ladle is only
  // in its grace period, so Sushi Bar takes the one slot at once
  const toSushi = look(at, outFrom(sushi, 0), (8 * Math.PI) / 180);
  assert.deepEqual(s.update(toSushi, at, 0.5, 1, STREAM_MOUNT), ["sushi-bar"]);
});

test("a camera far above a door does not take the near-plane exception", () => {
  const w = venue("ramen-shop");
  const above = outFrom(w, 1);
  const view = raised(look(above, outFrom(w, 40, 40)), 30);
  const away = outFrom(w, 40, 40);
  assert.deepEqual(
    new InteriorStreamer().update(view, away, 0, 1, STREAM_MOUNT),
    [],
  );
});

test("a room barred from the street still mounts inside and at the door, not for a sidewalk view", () => {
  const w = venue("ramen-shop");
  const none = () => false;
  const sidewalk = outFrom(w, 8);
  const toGlass = look(sidewalk, outFrom(w, 0));
  assert.deepEqual(
    new InteriorStreamer(WALK_INS, none).update(
      toGlass,
      sidewalk,
      0,
      1,
      STREAM_MOUNT,
    ),
    [],
  );
  const door = outFrom(w, 0.5);
  assert.deepEqual(
    new InteriorStreamer(WALK_INS, none).update(
      look(door, outFrom(w, -5)),
      door,
      0,
      1,
      STREAM_MOUNT,
    ),
    ["ramen-shop"],
  );
  const inside = outFrom(w, -3);
  assert.deepEqual(
    new InteriorStreamer(WALK_INS, none).update(
      look(inside, outFrom(w, 30)),
      inside,
      0,
      1,
      STREAM_MOUNT,
    ),
    ["ramen-shop"],
  );
});
