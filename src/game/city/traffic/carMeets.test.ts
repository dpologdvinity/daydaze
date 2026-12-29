// Rotating shared meets require the player's parked car and never pay twice per slot.
import test from "node:test";
import assert from "node:assert/strict";
import {
  MEET_SLOT_MS,
  meetAt,
  upcomingMeets,
  canAttendMeet,
  confirmCarMeet,
  recordCarMeet,
  cleanCarMeetJournal,
  mergeCarMeetJournal,
} from "./carMeets.ts";
import { createDefaultSave, loadSave, serializeSave } from "../../save.ts";

test("a shared 15-minute slot rotates sites and themes", () => {
  const first = meetAt(0),
    second = meetAt(MEET_SLOT_MS),
    third = meetAt(MEET_SLOT_MS * 2);
  assert.notEqual(first.station.id, second.station.id);
  assert.notEqual(second.theme, third.theme);
  assert.equal(meetAt(MEET_SLOT_MS * 3).station.id, first.station.id);
});
test("parking and standing nearby allows one check-in per slot", () => {
  const meet = meetAt(0);
  const car = {
    id: "quill-lite",
    color: "#ff4fb3",
    yaw: 0,
    fuel: 1,
    at: meet.at,
  };
  assert.equal(canAttendMeet(meet, car, meet.at, true), false);
  assert.equal(canAttendMeet(meet, car, [0, 0], false), false);
  assert.equal(
    canAttendMeet(meet, { ...car, at: [0, 0] }, meet.at, false),
    false,
  );
  assert.equal(canAttendMeet(meet, car, meet.at, false), true);
  const save = { ...createDefaultSave("Mango"), car };
  const joined = recordCarMeet(save, meet, meet.at, false, true);
  assert.ok(joined);
  assert.equal(joined.progression.xp.fame, 20);
  assert.equal(recordCarMeet(joined, meet, meet.at, false, true), null);
  const reloaded = loadSave(serializeSave(joined), "Mango");
  assert.deepEqual(reloaded.carMeets, joined.carMeets);
  assert.equal(recordCarMeet(reloaded, meet, meet.at, false, true), null);
  assert.equal(
    recordCarMeet(save, meet, meet.at, false, false)?.progression.xp.fame,
    0,
  );
});
test("malformed journal entries are discarded", () => {
  assert.equal(cleanCarMeetJournal({ slot: -1, attended: 2 }), undefined);
  assert.equal(cleanCarMeetJournal({ slot: 1, attended: 0 }), undefined);
});

test("a later slot cannot be undone by a stale journal", () => {
  const old = { slot: 10, attended: 5 };
  const latest = { slot: 11, attended: 6 };
  assert.equal(mergeCarMeetJournal(latest, old), latest);
  assert.deepEqual(mergeCarMeetJournal(old, latest), latest);
  assert.equal(mergeCarMeetJournal(undefined, old), old);
  assert.equal(mergeCarMeetJournal(old, undefined), old);
});

test("upcomingMeets returns nothing for zero, negative, fractional, or non-finite counts", () => {
  assert.deepEqual(upcomingMeets(0, 0), []);
  assert.deepEqual(upcomingMeets(0, -3), []);
  assert.deepEqual(upcomingMeets(0, 0.9), []);
  assert.deepEqual(upcomingMeets(0, Number.NaN), []);
  assert.deepEqual(upcomingMeets(0, Number.POSITIVE_INFINITY), []);
});

test("upcomingMeets wraps stations and themes across a cycle", () => {
  const rows = upcomingMeets(MEET_SLOT_MS - 1, 4);
  assert.equal(rows.length, 4);
  const [first, second, third, fourth] = rows;
  assert.equal(first.slot, 0);
  assert.equal(first.starts, 0);
  assert.equal(first.ends, MEET_SLOT_MS);
  assert.equal(first.stationId, first.station.id);
  assert.equal(first.stationName, first.station.name);
  assert.equal(second.slot, 1);
  assert.equal(second.starts, MEET_SLOT_MS);
  assert.equal(second.ends, MEET_SLOT_MS * 2);
  assert.notEqual(first.stationId, second.stationId);
  assert.notEqual(second.theme, third.theme);
  assert.equal(fourth.slot, 3);
  assert.equal(fourth.stationId, first.stationId);
  assert.equal(fourth.stationName, first.stationName);
  assert.equal(fourth.theme, first.theme);
});

test("upcomingMeets advances at the slot boundary and clamps inputs", () => {
  const atBoundary = upcomingMeets(MEET_SLOT_MS, 2);
  assert.equal(atBoundary[0].slot, 1);
  assert.equal(atBoundary[0].starts, MEET_SLOT_MS);
  assert.equal(atBoundary[1].slot, 2);
  assert.equal(atBoundary[0].stationId, meetAt(MEET_SLOT_MS).station.id);

  assert.equal(upcomingMeets(0, 2.8).length, 2);

  const clamped = upcomingMeets(-1000, 1);
  assert.equal(clamped[0].slot, 0);
  assert.equal(clamped[0].starts, 0);
});

test("upcomingMeets marks attended slots from the journal", () => {
  const start = MEET_SLOT_MS * 5;
  assert.deepEqual(
    upcomingMeets(start, 3).map((m) => m.attended),
    [false, false, false],
  );
  assert.deepEqual(
    upcomingMeets(start, 3, { slot: 4, attended: 1 }).map((m) => m.attended),
    [false, false, false],
  );
  assert.deepEqual(
    upcomingMeets(start, 3, { slot: 5, attended: 2 }).map((m) => m.attended),
    [true, false, false],
  );
  assert.deepEqual(
    upcomingMeets(start, 3, { slot: 6, attended: 3 }).map((m) => m.attended),
    [true, true, false],
  );
});

test("an acknowledged attendance preserves the car that changed while the request was pending", () => {
  const save = createDefaultSave("Mango");
  const confirmed = confirmCarMeet(save, 17);
  assert.equal(confirmed.car, null);
  assert.deepEqual(confirmed.carMeets, { slot: 17, attended: 1 });
  assert.equal(confirmCarMeet(confirmed, 17), confirmed);
  assert.equal(confirmCarMeet(confirmed, 16), confirmed);
});
