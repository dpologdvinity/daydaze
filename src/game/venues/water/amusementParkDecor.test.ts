// The Amusement Park's Meshy decor: each footprint blocks the player, and the
// walks to the rides it stands beside (and the rides' own sweeps) stay clear.
import assert from "node:assert/strict";
import test from "node:test";
import {
  KIDDIE_TRACK,
  newPose,
  RIDES,
  STARLIGHT_TRACK,
  STARSHIP_AT,
  trackPose,
} from "./amusementPark.ts";
import {
  KIDDIE_SIGNAL,
  MIDWAY_CART,
  PARK_DECOR_BLOCKERS,
  STARLIGHT_CREST,
  STARLIGHT_PORTAL,
  STARLIGHT_STATION,
  STARSHIP_SCULPTURE,
} from "./amusementParkDecor.ts";
import { areaOf, BODY_RADIUS, isBlocked } from "../../world/area.ts";
import { BOOTH_APPROACH } from "../../photoBooth.ts";
import { HOTSPOTS } from "../../world/hotspots.ts";
import { ROOMS } from "../../core/rooms.ts";
import { must } from "../../core/typed.ts";
import {
  nearestPointOnPolygon,
  pointInPolygon,
  type Vec2,
} from "../../world/walk.ts";

const area = areaOf(ROOMS["amusement-park"]);
const blocked = (at: Vec2) => isBlocked(area, at);

/** True when a walker standing at `p` touches one of the decor's own blockers
 * (inside it, or within the body radius), leaving the rides' blockers out. */
const touchesDecor = (p: Vec2) =>
  PARK_DECOR_BLOCKERS.some((b) => {
    const [nx, nz] = nearestPointOnPolygon(b, p);
    return (
      pointInPolygon(b, p) || Math.hypot(nx - p[0], nz - p[1]) < BODY_RADIUS
    );
  });

/** Samples along a polyline of waypoints every ~0.1 m. */
function along(waypoints: readonly Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (let w = 0; w + 1 < waypoints.length; w++) {
    const [ax, az] = waypoints[w];
    const [bx, bz] = waypoints[w + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1));
    for (let i = 0; i <= n; i++)
      out.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]);
  }
  return out;
}

test("every decor blocker is a closed four-corner footprint", () => {
  for (const b of PARK_DECOR_BLOCKERS) assert.equal(b.length, 4);
});

test("the photo booth is solid from the fairground and its midway approach remains open", () => {
  assert.ok(blocked([-9.7, -8.4]));
  assert.ok(!blocked(BOOTH_APPROACH));
});

test("the Starlight's station posts and queue portal legs block the player", () => {
  for (const post of STARLIGHT_STATION.posts)
    assert.ok(blocked(post), String(post));
  const [px, pz] = STARLIGHT_PORTAL.at;
  const mid = (STARLIGHT_PORTAL.opening + STARLIGHT_PORTAL.outer) / 2;
  assert.ok(blocked([px - mid, pz]));
  assert.ok(blocked([px + mid, pz]));
});

test("the queue portal's opening lets a body-width walker through, and the route to the ring is open", () => {
  const [px, pz] = STARLIGHT_PORTAL.at;
  // straight through the middle of the opening, along the walk from the arch
  for (const p of along([
    [px, pz + 2],
    [px, pz - 1],
  ]))
    assert.ok(!blocked(p), String(p));
  // and on to the Starlight's boarding ring
  const ring = RIDES.starlight.spot;
  for (const p of along([[px, pz - 1], [ring[0], pz - 1], ring]))
    assert.ok(!blocked(p), String(p));
  // the cobbled path from the arch stays clear of the portal's right leg
  for (const p of along([
    [1.4, -30],
    [1.4, -34],
  ]))
    assert.ok(!blocked(p), String(p));
});

test("the station roof clears the Starlight's cars and riders through a full lap", () => {
  const { roof } = STARLIGHT_STATION;
  // a car is about 1.6 m long (0.8 m either way) and, with its rider, stands
  // at most 1.5 m above the track line
  const HALF_CAR = 0.8;
  const TOP = 1.5;
  const pose = newPose();
  let under = 0;
  for (let d = 0; d < STARLIGHT_TRACK.length; d += 0.1) {
    // five cars, 2.4 m apart (Rides.tsx CAR_SPACING)
    for (let k = 0; k < 5; k++) {
      trackPose(STARLIGHT_TRACK, d - k * 2.4, pose);
      const inside =
        pose.x > roof.x0 - HALF_CAR &&
        pose.x < roof.x1 + HALF_CAR &&
        pose.z > roof.z0 &&
        pose.z < roof.z1;
      if (!inside) continue;
      under++;
      assert.ok(
        pose.y + TOP < roof.under,
        `car ${k} at d=${d.toFixed(1)} reaches ${(pose.y + TOP).toFixed(2)} m under a ${roof.under} m roof`,
      );
    }
  }
  assert.ok(under > 0, "the cars do pass under the roof");
});

test("the roof's posts stand clear of the track's line and the boarding walk", () => {
  const { postSide } = STARLIGHT_STATION;
  const pose = newPose();
  for (const [x, z] of STARLIGHT_STATION.posts) {
    for (let d = 0; d < STARLIGHT_TRACK.length; d += 0.1) {
      trackPose(STARLIGHT_TRACK, d, pose);
      // the cars are 0.84 m wide: half of that plus the post's half side
      if (Math.abs(pose.x - x) < 1) {
        assert.ok(
          Math.abs(pose.z - z) > 0.42 + postSide / 2 + 0.2,
          `${x},${z}`,
        );
      }
    }
  }
  // the seat's step-on and step-off line, from the ring to the first seat
  const ring = RIDES.starlight.spot;
  const seat = trackPose(STARLIGHT_TRACK, 0);
  for (const p of along([ring, [seat.x, seat.z]]))
    assert.ok(!touchesDecor(p), String(p));
});

test("the crest stands on the roof, centered over it and inside its width", () => {
  const { roof } = STARLIGHT_STATION;
  assert.equal(STARLIGHT_CREST.y, roof.under + roof.thick);
  const half = STARLIGHT_CREST.size.width / 2;
  assert.ok(STARLIGHT_CREST.at[0] - half >= roof.x0);
  assert.ok(STARLIGHT_CREST.at[0] + half <= roof.x1);
  assert.ok(STARLIGHT_CREST.at[1] > roof.z0 && STARLIGHT_CREST.at[1] < roof.z1);
});

test("the midway cart blocks the player, outside the walkable midway", () => {
  const { at, size } = MIDWAY_CART;
  assert.ok(blocked(at));
  const { walkable } = ROOMS["amusement-park"];
  // none of the cart's corners (nor its middle) stands on the midway's floor
  for (const dx of [-0.5, 0, 0.5])
    for (const dz of [-1, 0, 1])
      assert.ok(
        !pointInPolygon(walkable, [
          at[0] + dx * size.depth,
          at[1] + dz * size.width,
        ]),
        `${dx},${dz}`,
      );
});

test("the midway's main route, its game counter and the exit stay open past the cart", () => {
  const room = ROOMS["amusement-park"];
  const spawn = room.spawn.position;
  const counter = must(HOTSPOTS.find((h) => h.id === "carnival-midway"));
  const ports = room.portals.map((p) => p.position);
  // the west edge of the midway, where the cart stands beside, runs clear
  for (const p of along([
    [-8.4, 7],
    [-8.4, -7.5],
  ]))
    assert.ok(!blocked(p), String(p));
  for (const [tx, tz] of [counter.position, ...ports]) {
    for (const p of along([spawn, [tx, tz]]))
      assert.ok(!blocked(p), `${tx},${tz}: ${p}`);
  }
});

test("the star signal blocks the player at its footing, flush to the Haunted House's wall", () => {
  assert.ok(blocked(KIDDIE_SIGNAL.at));
  // the manor's east wall is at x 29 (its blocker in rooms.ts spans 21 to 29)
  const west = KIDDIE_SIGNAL.at[0] - KIDDIE_SIGNAL.size.width / 2;
  assert.ok(
    west >= 29 && west < 29.15,
    `the signal's west edge is at ${west.toFixed(2)}`,
  );
  // a step to the east of the footing is the lane
  assert.ok(!blocked([KIDDIE_SIGNAL.at[0] + 1.2, KIDDIE_SIGNAL.at[1]]));
});

test("the lane to the toy train's station stays at least a body wide and reaches its ring", () => {
  const ring = RIDES["kiddie-train"].spot;
  const [, sz] = KIDDIE_SIGNAL.at;
  // the widest unbroken run of open floor across the lane at the signal's own
  // z, on a 5 cm grid (separate gaps do not add up)
  let run = 0;
  let widest = 0;
  for (let x = 29; x <= 34; x += 0.05) {
    run = blocked([x, sz]) ? 0 : run + 0.05;
    widest = Math.max(widest, run);
  }
  assert.ok(
    widest >= 1.4,
    `the lane is ${widest.toFixed(2)} m wide at the signal`,
  );
  // from the lane's north end down to the ring, then onto the station platform
  for (const p of along([[31.4, -11], [31.4, -19], ring]))
    assert.ok(!blocked(p), String(p));
  assert.ok(!blocked(ring));
});

test("the star signal stands clear of the toy train's sweep and its boarding ring", () => {
  const [sx, sz] = KIDDIE_SIGNAL.at;
  const pose = newPose();
  let nearest = Infinity;
  for (let d = 0; d < KIDDIE_TRACK.length; d += 0.1) {
    trackPose(KIDDIE_TRACK, d, pose);
    nearest = Math.min(nearest, Math.hypot(pose.x - sx, pose.z - sz));
  }
  // the engine is about 1.2 m wide at this scale: a meter and a half is clear
  assert.ok(nearest > 3, `the track passes ${nearest.toFixed(2)} m away`);
  const ring = RIDES["kiddie-train"].spot;
  assert.ok(Math.hypot(ring[0] - sx, ring[1] - sz) > 2);
});

test("the Starship sculpture's plinth blocks the player and clears the rotor", () => {
  const { at, plinth } = STARSHIP_SCULPTURE;
  assert.ok(blocked(at));
  // the rotor's pad is 3.4 m in radius (rooms.ts blocks it as such): the
  // plinth's nearest corner stays at least 0.4 m outside it
  const [rx, rz] = STARSHIP_AT;
  let nearest = Infinity;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      nearest = Math.min(
        nearest,
        Math.hypot(
          at[0] + (sx * plinth.width) / 2 - rx,
          at[1] + (sz * plinth.depth) / 2 - rz,
        ),
      );
  assert.ok(
    nearest > 3.4 + 0.4,
    `${nearest.toFixed(2)} m from the rotor's center`,
  );
});

test("the lane and the stair slot to the Starship's ring stay open past the sculpture", () => {
  const ring = RIDES.starship.spot;
  // down the lane between the flume's lift and the Starlight, then west along
  // the 1.1 m slot between the flume's edge and the rotor to the ring
  for (const p of along([[-16.5, -38], [-16.5, -44.4], ring]))
    assert.ok(!blocked(p), String(p));
  // the sculpture stands a body clear of the slot, so it never narrows it
  const [, sz] = STARSHIP_SCULPTURE.at;
  assert.ok(sz + STARSHIP_SCULPTURE.plinth.depth / 2 < -44.4 - 1);
});
