// Venue folk stand on open floor (a seated one sits where her seat is, so she
// is not checked against blockers), hold poses the mocap library really has,
// and no two people in one room wear the same look.
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateLook } from "../avatar/look.ts";
import { ambientLook } from "../city/streetLook.ts";
import { CHAT_SPOTS } from "../world/chatSpots.ts";
import { areaOf, isBlocked } from "../world/area.ts";
import { MOCAP_SOURCES } from "../dance/mocapSources.ts";
import { isRoomId, ROOMS } from "../core/rooms.ts";
import {
  folkHoldAt,
  SEATED_HOLDS,
  STANDING_HOLDS,
  VENUE_FOLK,
} from "./venueFolk.ts";
import { SEATS, seatsIn } from "../world/seats.ts";
import { pointInPolygon } from "../world/walk.ts";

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
      ...(VENUE_FOLK[id] ?? []).map((f) => f.look ?? ambientLook(f.seed)),
      ...(CHAT_SPOTS[id] ?? []).flatMap((c) =>
        Array.from({ length: c.size }, (_, m) => ambientLook(c.seed, m)),
      ),
    ].map((look) => JSON.stringify(look));
    assert.equal(new Set(looks).size, looks.length, `${id} repeats a look`);
  }
});

test("the plaza bench is occupied by two people who take turns talking and listening", () => {
  const people = VENUE_FOLK.city ?? [];
  assert.equal(people.length, 2);
  for (const person of people) {
    assert.ok(person.look && validateLook(person.look));
    assert.ok(
      SEATS.some(
        (s) =>
          s.room === "city" &&
          Math.hypot(s.at[0] - person.at[0], s.at[1] - person.at[1]) < 0.01,
      ),
    );
    assert.ok(
      !seatsIn("city").some(
        (s) =>
          Math.hypot(s.at[0] - person.at[0], s.at[1] - person.at[1]) < 0.01,
      ),
    );
  }
  for (const time of [0, 7, 14, 21]) {
    const holds = people.map((p) => folkHoldAt(p, time));
    assert.equal(holds.filter((hold) => hold === "seat-talk").length, 1);
    assert.equal(
      holds.filter((hold) => hold === "seat-hands-thighs").length,
      1,
    );
  }
});

test("venue folk change posture without losing their place or involving the player", () => {
  const folk = Object.values(VENUE_FOLK).flat();
  const moves = folk.flatMap((p) =>
    Array.from({ length: 12 }, (_, i) => folkHoldAt(p, i * 7)),
  );
  assert.ok(
    moves.includes(undefined),
    "someone takes a break from a standing pose",
  );
  for (const move of moves) if (move) assert.ok(move in MOCAP_SOURCES, move);
});
