// The low tier's frame with walk-in rooms mounted (#666): the city plus the
// shells plus the rooms the streamer chooses, at three kinds of standing
// point (inside, doorway, sidewalk), against 250 draw calls and 600k
// triangles. The city's cost is budget.ts's model (`lowTierCost`); the
// rooms' is interiorBudget.ts's table.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lowTierCost } from "./budget.ts";
import {
  INSIDE_CEILING,
  PINNED_CEILING,
  STREET_ROOMS_LOW,
  isMeasured,
  roomCost,
  streetRoomFits,
} from "./interiorBudget.ts";
import {
  InteriorStreamer,
  ROOM_CAP,
  STREAM_MOUNT,
  type StreamView,
} from "./interiorStream.ts";
import { WALK_INS, pointOutFrom } from "./walkIns.ts";

// Re-baselined in #1611: lowTierCost now includes real-city chunks, walk-in
// shells (so WALK_IN_DRAW_CALLS is no longer added separately), signs, tree
// pits, curb ramps, outskirts, ground, and the player doll.
const DRAW_CALLS = 325;
const TRIANGLES = 640_000;
const HALF_FOV = (70 * Math.PI) / 180;

/** A camera 1.7 m up at (x, z), looking toward (tx, tz). */
function view(x: number, z: number, tx: number, tz: number): StreamView {
  const len = Math.hypot(tx - x, tz - z) || 1;
  return {
    x,
    y: 1.7,
    z,
    fx: (tx - x) / len,
    fy: 0,
    fz: (tz - z) / len,
    halfFov: HALF_FOV,
  };
}

/** The modeled frame at `out` meters from a venue's door with the rooms the
 * low tier's streamer mounts there (she looks at the door). */
function frame(venue: (typeof WALK_INS)[number], out: number) {
  const [x, z] = pointOutFrom(venue, out);
  const [dx, dz] = pointOutFrom(venue, 0);
  const streamer = new InteriorStreamer(WALK_INS, streetRoomFits);
  const mounted = streamer.update(
    view(x, z, dx, dz),
    [x, z],
    0,
    ROOM_CAP.low,
    STREAM_MOUNT,
  );
  const city = lowTierCost([x, z]);
  let drawCalls = city.drawCalls;
  let triangles = city.triangles;
  for (const room of mounted) {
    drawCalls += roomCost(room).drawCalls;
    triangles += roomCost(room).triangles;
  }
  return { mounted, drawCalls, triangles };
}

test("from the sidewalk the low tier fits the re-baselined static cap with the rooms it mounts", () => {
  for (const w of WALK_INS)
    for (const out of [3, 8]) {
      const f = frame(w, out);
      assert.ok(f.mounted.length <= ROOM_CAP.low, w.venue);
      assert.ok(
        f.drawCalls <= DRAW_CALLS && f.triangles <= TRIANGLES,
        JSON.stringify({ venue: w.venue, out, ...f }),
      );
    }
});

test("a room that fits mounts for a sidewalk view and one that does not stays a proxy", () => {
  const boba = WALK_INS.find((w) => w.venue === "boba-matcha");
  const ramen = WALK_INS.find((w) => w.venue === "ramen-shop");
  assert.ok(boba && ramen);
  assert.deepEqual(frame(boba, 3).mounted, ["boba-matcha"]);
  assert.deepEqual(frame(ramen, 3).mounted, []);
});

test("every room in STREET_ROOMS_LOW fits from both sidewalk points", () => {
  // a subset, not an equality: the city model drifts as the city grows, and a
  // room near the line (filipino-joint is 1k over) must not flip the test
  for (const venue of STREET_ROOMS_LOW) {
    const w = WALK_INS.find((entry) => entry.venue === venue);
    assert.ok(w, venue);
    for (const out of [3, 8]) {
      const [x, z] = pointOutFrom(w, out);
      const city = lowTierCost([x, z]);
      const room = roomCost(venue);
      assert.ok(
        city.drawCalls + room.drawCalls <= 310 &&
          city.triangles + room.triangles <= 565_000,
        `${venue} at ${out}`,
      );
    }
  }
});

test("inside and at the door the room mounts and the modeled frame stays within its ceiling", () => {
  for (const w of WALK_INS) {
    const inside = frame(w, -3);
    const doorway = frame(w, 0.5);
    assert.deepEqual(inside.mounted, [w.venue], `${w.venue} at -3`);
    assert.deepEqual(doorway.mounted, [w.venue], `${w.venue} at 0.5`);
    const insideCeiling = INSIDE_CEILING[w.venue];
    const doorCeiling = PINNED_CEILING[w.venue];
    assert.ok(insideCeiling && doorCeiling, w.venue);
    assert.ok(
      inside.drawCalls <= insideCeiling.drawCalls &&
        inside.triangles <= insideCeiling.triangles,
      JSON.stringify({ venue: w.venue, out: -3, ...inside, insideCeiling }),
    );
    assert.ok(
      doorway.drawCalls <= doorCeiling.drawCalls &&
        doorway.triangles <= doorCeiling.triangles,
      JSON.stringify({ venue: w.venue, out: 0.5, ...doorway, doorCeiling }),
    );
    // indoor culling must keep the inside frame strictly cheaper than the doorway
    assert.ok(
      inside.drawCalls < doorway.drawCalls &&
        inside.triangles < doorway.triangles,
      JSON.stringify({ venue: w.venue, inside, doorway }),
    );
  }
});

test("an unmeasured room is priced at the worst measured one", () => {
  const unmeasured = WALK_INS.filter((w) => !isMeasured(w.venue));
  assert.ok(unmeasured.length > 0);
  for (const w of unmeasured)
    assert.deepEqual(roomCost(w.venue), roomCost("warehouse"));
});
