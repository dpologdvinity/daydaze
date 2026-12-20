// Venue folk stand on open floor (a seated one sits where her seat is, so she
// is not checked against blockers), hold poses the mocap library really has,
// and no two people in one room wear the same look.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PEDESTRIANS } from "./city/pedestrians.ts";
import { CHAT_SPOTS } from "./chatSpots.ts";
import { mix } from "./dance/idlePlan.ts";
import { areaOf, isBlocked } from "./area.ts";
import { MOCAP_SOURCES } from "./dance/mocapSources.ts";
import { isRoomId, ROOMS } from "./rooms.ts";
import { SEATED_HOLDS, STANDING_HOLDS, VENUE_FOLK } from "./venueFolk.ts";
import { pointInPolygon } from "./walk.ts";

test("every venue's folk are on the floor, in real poses, and the standing ones unblocked", () => {
  let n = 0;
  for (const [id, list] of Object.entries(VENUE_FOLK)) {
    assert.ok(isRoomId(id), id);
    const room = ROOMS[id];
    const area = areaOf(room);
    for (const f of list ?? []) {
      n++;
      assert.ok(f.hold in MOCAP_SOURCES, `${id} ${f.hold}`);
      const holds: readonly string[] =
        f.seat === undefined ? STANDING_HOLDS : SEATED_HOLDS;
      assert.ok(
        holds.includes(f.hold),
        `${id} ${f.hold} is not ${f.seat === undefined ? "a standing" : "a seated"} hold`,
      );
      if (f.beyond) continue;
      assert.ok(pointInPolygon(room.walkable, f.at), `${id} ${f.at} off floor`);
      // a sitter shares her seat's blocker; seated means a seat height
      assert.equal(
        f.hold.startsWith("sit-"),
        f.seat !== undefined,
        `${id} ${f.hold}`,
      );
      if (f.seat === undefined)
        assert.equal(isBlocked(area, f.at), false, `${id} ${f.at} blocked`);
    }
  }
  assert.ok(n >= 15);
});

test("no two people in a room share a sidewalk look", () => {
  // the same indices client/rooms/shared/VenueFolk.tsx and VenueChats.tsx draw
  for (const id of Object.keys(VENUE_FOLK)) {
    if (!isRoomId(id)) continue;
    const looks = [
      ...(VENUE_FOLK[id] ?? []).map((f) => mix(f.seed, 40)),
      ...(CHAT_SPOTS[id] ?? []).flatMap((c) =>
        Array.from({ length: c.size }, (_, m) => mix(c.seed, 40 + m)),
      ),
    ].map((h) => h % PEDESTRIANS.length);
    assert.equal(new Set(looks).size, looks.length, `${id} repeats a look`);
  }
});
