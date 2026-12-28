// Seats: each faces its table or bar half a meter back, sofas give two seats and
// beds one lying spot, and regulars' chairs are never offered to the player.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isRoomId, ROOMS } from "./rooms.ts";
import { clipOf } from "./dance/clips.ts";
import { HOME_ORIGIN, SEATS, homeSeats, seatsIn } from "./seats.ts";
import { seatSolidsOf } from "./seatSolids.ts";
import { BLANKET_SEATS } from "./city/street/blankets.ts";
import { pointInPolygon } from "./core/walk.ts";
import { DINER_SEATS as KAMAYAN_DINERS } from "./venues/outdoors/kamayanHall.ts";
import { DINER_SEATS as GALLERIA_DINERS } from "./venues/outdoors/galleria.ts";
import { areaOf, isBlocked } from "./area.ts";

test("every seat's approach point is on its room's floor", () => {
  for (const s of SEATS) {
    const room = ROOMS[s.room];
    assert.ok(room, `${s.id}: unknown room`);
    assert.ok(
      pointInPolygon(room.walkable, s.approach),
      `${s.id} approach is off the floor`,
    );
  }
});

test("seats face their table or bar and stand half a meter in front", () => {
  for (const s of SEATS) {
    const d = Math.hypot(s.approach[0] - s.at[0], s.approach[1] - s.at[1]);
    // loungers are walked up to from the side, clear of their frame
    if (!s.lie) assert.ok(Math.abs(d - 0.5) < 1e-9, s.id);
    assert.ok(s.height > 0.3 && s.height < 1.0);
  }
  assert.equal(new Set(SEATS.map((s) => s.id)).size, SEATS.length);
  assert.equal(seatsIn("velvet-room").length, 5);
});

test("a sofa in the apartment gives two seats facing out from its back", () => {
  const seats = homeSeats([{ id: "sofa", cell: [2, 1], rotation: 0 }]);
  assert.equal(seats.length, 2);
  for (const s of seats) {
    assert.equal(s.room, "apartment");
    // facing +z, approached from the front
    assert.ok(s.approach[1] > s.at[1]);
  }
  assert.equal(
    homeSeats([{ id: "lamp", cell: [0, 0], rotation: 0 }]).length,
    0,
  );
});

test("a bed is one spot to lie on, walked up to from the side nearer the middle", () => {
  const [bed] = homeSeats([{ id: "bed", cell: [0, 0], rotation: 0 }]);
  assert.ok(bed?.lie);
  // the bed's left edge is on the room's left wall: approach from its right
  assert.ok(bed.approach[0] > bed.at[0] + 1);
  assert.ok(pointInPolygon(ROOMS.apartment.walkable, bed.approach));
});

test("chairs the regulars sit in are never offered to the player", () => {
  const ids = (room: Parameters<typeof seatsIn>[0]) =>
    seatsIn(room).map((s) => s.id);
  for (const i of KAMAYAN_DINERS)
    assert.ok(!ids("kamayan-hall").includes(`kamayan-bench-${i}`));
  for (const i of GALLERIA_DINERS)
    assert.ok(!ids("galleria").includes(`galleria-chair-${i}`));
  assert.ok(!ids("boba-matcha").includes("boba-matcha-table0-l"));
  assert.ok(ids("boba-matcha").includes("boba-matcha-table0-r"));
});

test("every seat in every room is walked up to from open floor", () => {
  for (const id of Object.keys(ROOMS)) {
    if (!isRoomId(id) || id === "apartment") continue;
    const area = areaOf(ROOMS[id]);
    for (const s of seatsIn(id))
      assert.equal(isBlocked(area, s.approach), false, `${s.id} approach`);
  }
});

test("an office chair by a desk faces it and types; a lone one just sits", () => {
  const [at] = homeSeats([
    { id: "desk", cell: [2, 0], rotation: 0 },
    { id: "office-chair", cell: [2, 1], rotation: 0 },
  ]);
  assert.ok(at);
  assert.equal(at.hold, "seat-typing");
  // the desk is the row above (smaller z): she faces -z. The desk crowds the
  // front, so she is walked up to from a side: never behind the chair, never
  // standing at the desk (its middle is at -1, -2.5)
  assert.ok(Math.abs(Math.abs(at.yaw) - Math.PI) < 0.7);
  const toward =
    (at.approach[0] - at.at[0]) * Math.sin(at.yaw) +
    (at.approach[1] - at.at[1]) * Math.cos(at.yaw);
  assert.ok(Math.abs(toward) < 1e-9, "level with the chair, beside it");
  assert.ok(Math.hypot(at.approach[0] + 1, at.approach[1] + 2.5) > 1.2);
  const [alone] = homeSeats([
    { id: "office-chair", cell: [5, 4], rotation: 0 },
  ]);
  assert.ok(alone);
  assert.equal(alone.hold, undefined);
});

test("every seat's own hold is a baked held pose or seated loop", () => {
  const holds = SEATS.filter((s) => s.hold);
  // the cafes' tables
  assert.ok(holds.length >= 20);
  for (const s of holds) {
    const kind = clipOf(s.hold)?.kind;
    assert.ok(kind === "sit" || kind === "seat", `${s.id}: ${s.hold}`);
  }
});

test("no seat is walked up to from behind it, or from inside another seat", () => {
  const behind: string[] = [];
  for (const s of SEATS) {
    if (s.lie) continue;
    const toward =
      (s.approach[0] - s.at[0]) * Math.sin(s.yaw) +
      (s.approach[1] - s.at[1]) * Math.cos(s.yaw);
    if (toward < -1e-9) behind.push(s.id);
    for (const o of SEATS)
      if (o !== s && o.room === s.room)
        assert.ok(
          Math.hypot(s.approach[0] - o.at[0], s.approach[1] - o.at[1]) >= 0.35,
          `${s.id} approach stands in ${o.id}`,
        );
  }
  // only backless seats keep a way in from behind, because no floor beside or
  // in front of them is a clear walk: the Velvet Room's bar stools (the floor
  // ends at them), the hot tub, and benches walked up to across their bays
  assert.deepEqual(
    [...new Set(behind.map((id) => id.replace(/-\d.*$/, "")))].sort(),
    [
      "bowling-bench",
      "drive-in-bench",
      "driving-range-bench",
      "roof-tub",
      "velvet-stool",
    ],
  );
});

test("an armchair, a stool and a loveseat each give a seat to sit on", () => {
  const [chair] = homeSeats([{ id: "armchair", cell: [2, 2], rotation: 0 }]);
  assert.ok(chair);
  assert.equal(chair.id, "home-armchair-0");
  // facing +z, approached from the front
  assert.ok(chair.approach[1] > chair.at[1]);
  assert.equal(
    homeSeats([{ id: "stool", cell: [2, 2], rotation: 0 }]).length,
    1,
  );
  const love = homeSeats([{ id: "sofa-small", cell: [2, 2], rotation: 0 }]);
  assert.equal(love.length, 2);
  assert.equal(new Set(love.map((s) => s.id)).size, 2);
});

test("a single bed is one spot to lie on, like the big bed", () => {
  const [bed] = homeSeats([{ id: "bed-single", cell: [3, 1], rotation: 0 }]);
  assert.ok(bed?.lie);
  assert.equal(bed.id, "home-bed-0");
  assert.ok(pointInPolygon(ROOMS.apartment.walkable, bed.approach));
});

test("Green Haze's couches seat the player, except where Sage lounges", () => {
  const seats = seatsIn("green-haze");
  assert.equal(seats.length, 7);
  assert.ok(!seats.some((s) => s.id === "green-haze-nook0-back-b"));
  // every one faces in toward its table, reclined
  for (const s of seats) assert.equal(s.hold, "sit-reclined");
});

test("a bed is walked up to from a side that no other piece crowds", () => {
  // a single bed at [3, 1] is approached from its right; the stool at [4, 1]
  // touches it there, so she comes from the left instead
  const [bed] = homeSeats([
    { id: "bed-single", cell: [3, 1], rotation: 0 },
    { id: "stool", cell: [4, 1], rotation: 0 },
  ]);
  assert.ok(bed?.lie);
  const stool = [HOME_ORIGIN[0] + 4.5, HOME_ORIGIN[1] + 1.5] as const;
  assert.ok(
    Math.abs(bed.approach[0] - stool[0]) > 0.8 ||
      Math.abs(bed.approach[1] - stool[1]) > 0.8,
    "the approach is inside the stool's clearance",
  );
  assert.ok(pointInPolygon(ROOMS.apartment.walkable, bed.approach));
});

test("BLANKET_SEATS produce zero role seat solids", () => {
  const blanketIds = new Set(BLANKET_SEATS.map((b) => b.id));
  const blankets = seatsIn("city").filter((s) => blanketIds.has(s.id));
  assert.equal(blankets.length, BLANKET_SEATS.length);
  assert.deepEqual(seatSolidsOf(blankets), []);
});

test("seatSolidsOf attaches unit seatFacing from approach direction (fallback to yaw) and defaults baseY to 0", () => {
  const sample = SEATS.filter(
    (s) => !BLANKET_SEATS.some((b) => b.id === s.id),
  ).slice(0, 10);
  const solids = seatSolidsOf(sample);
  assert.equal(solids.length, sample.length);
  for (let i = 0; i < sample.length; i++) {
    const s = sample[i];
    const sol = solids[i];
    assert.equal(sol.role, "seat");
    assert.equal(sol.climbable, true);
    assert.equal(sol.seatId, s.id);
    assert.equal(sol.baseY, 0);
    assert.ok(Math.abs(sol.topY - s.height) < 1e-9);
    assert.ok(sol.seatFacing);
    const [fx, fz] = sol.seatFacing;
    assert.ok(Math.abs(Math.hypot(fx, fz) - 1) < 1e-9);
    const dx = s.approach[0] - s.at[0];
    const dz = s.approach[1] - s.at[1];
    const len = Math.hypot(dx, dz);
    const ex = len >= 1e-6 ? dx / len : Math.sin(s.yaw);
    const ez = len >= 1e-6 ? dz / len : Math.cos(s.yaw);
    assert.ok(Math.abs(fx - ex) < 1e-9);
    assert.ok(Math.abs(fz - ez) < 1e-9);
  }
  const [fallback] = seatSolidsOf([
    {
      id: "zero-approach",
      room: "city",
      at: [1, 2],
      approach: [1, 2],
      height: 0.5,
      yaw: Math.PI / 3,
    },
  ]);
  assert.ok(fallback?.seatFacing);
  assert.ok(Math.abs(fallback.seatFacing[0] - Math.sin(Math.PI / 3)) < 1e-9);
  assert.ok(Math.abs(fallback.seatFacing[1] - Math.cos(Math.PI / 3)) < 1e-9);
});
