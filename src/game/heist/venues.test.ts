// Unit tests validating every heist venue layout against ROOMS so safes,
// guards, keycard targets, and lasers sit inside walkable space and never
// instant-spot players on room spawn.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { areaOf, isBlocked } from "../area.ts";
import { pointInPolygon } from "../core/walk.ts";
import { ROOMS } from "../rooms.ts";
import { detectThreat } from "./stealth.ts";
import { HEIST_ROOM_IDS, HEIST_VENUES, isHeistRoom } from "./venues.ts";

describe("heist venues", () => {
  it("registers Velvet Room, Player 2, and Starlight Yacht", () => {
    assert.deepEqual(
      [...HEIST_ROOM_IDS],
      ["velvet-room", "arcade-bar", "yacht"],
    );
    assert.equal(isHeistRoom("velvet-room"), true);
    assert.equal(isHeistRoom("arcade-bar"), true);
    assert.equal(isHeistRoom("yacht"), true);
    assert.equal(isHeistRoom("plaza"), false);
  });

  it("places every safe, guard, keycard target, and exit portal on valid room geometry", () => {
    for (const id of HEIST_ROOM_IDS) {
      const venue = HEIST_VENUES[id];
      const room = ROOMS[id];
      const area = areaOf(room);

      assert.equal(venue.id, id);
      assert.equal(
        pointInPolygon(room.walkable, venue.safePosition),
        true,
        `${id} safe inside walkable floor`,
      );
      assert.equal(
        isBlocked(area, venue.safePosition),
        false,
        `${id} safe clear of blockers`,
      );
      assert.ok(
        room.portals.some((p) => p.id === venue.exitPortalId),
        `${id} exit portal exists`,
      );
      assert.ok(venue.payoutCoins > 0);
      assert.ok(venue.payoutXp > 0);
      assert.ok(venue.guards.length >= 1);
      assert.ok(venue.cameras.length >= 1);
      assert.ok(venue.lasers.length >= 1);
      assert.ok(
        venue.guards.some((g) => g.carriesKeycard) ||
          venue.distractedTargets.length >= 1,
        `${id} has at least one keycard carrier`,
      );

      for (const guard of venue.guards) {
        for (const wp of guard.waypoints) {
          assert.equal(
            pointInPolygon(room.walkable, wp),
            true,
            `${id} guard ${guard.id} waypoint on floor`,
          );
          assert.equal(
            isBlocked(area, wp),
            false,
            `${id} guard ${guard.id} waypoint clear`,
          );
        }
      }
      for (const target of venue.distractedTargets) {
        assert.equal(
          pointInPolygon(room.walkable, target.position),
          true,
          `${id} distracted target ${target.id} on floor`,
        );
      }
    }
  });

  it("never spots a player immediately at room spawn across a full sweep cycle", () => {
    for (const id of HEIST_ROOM_IDS) {
      const venue = HEIST_VENUES[id];
      const room = ROOMS[id];
      for (let t = 0; t <= 12; t += 0.25) {
        assert.equal(
          detectThreat(venue, room.spawn.position, t, room.blockers),
          null,
          `${id} spawn spotted at t=${t}s`,
        );
      }
    }
  });
});
