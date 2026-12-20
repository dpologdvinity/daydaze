// Venue folk stand on open floor (seated ones sit inside a blocker: a seat) and
// hold poses the mocap library really has.
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, isBlocked } from "./area.ts";
import { MOCAP_SOURCES } from "./dance/mocapSources.ts";
import { isRoomId, ROOMS } from "./rooms.ts";
import { VENUE_FOLK } from "./venueFolk.ts";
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
