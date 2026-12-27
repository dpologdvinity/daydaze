// Rotating shared meets require the player's parked car and never pay twice per slot.
import test from "node:test";
import assert from "node:assert/strict";
import {
  MEET_SLOT_MS,
  meetAt,
  canAttendMeet,
  recordCarMeet,
  cleanCarMeetJournal,
  mergeCarMeetJournal,
} from "./carMeets.ts";
import { createDefaultSave, loadSave, serializeSave } from "../core/save.ts";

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
