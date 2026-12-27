// Photography assignments only advance for a qualifying shot, once per ID.
import assert from "node:assert/strict";
import { createDefaultSave } from "./core/save.ts";
import test from "node:test";
import {
  PHOTO_ASSIGNMENTS,
  cleanPhotoAssignments,
  mergePhotoAssignments,
  recordPhotoAssignment,
  photoSetsCompleted,
  photoFameGain,
  withPhotoAssignments,
  type PhotoContext,
} from "./photoAssignments.ts";

test("the catalog contains twelve unique assignments in three sets", () => {
  assert.equal(PHOTO_ASSIGNMENTS.length, 12);
  assert.equal(new Set(PHOTO_ASSIGNMENTS.map((entry) => entry.id)).size, 12);
  assert.equal(new Set(PHOTO_ASSIGNMENTS.map((entry) => entry.set)).size, 3);
});

const marina: PhotoContext = {
  room: "marina",
  district: "beachside",
  hour: 6.5,
  rain: 0,
};

test("sunrise at the marina advances the journal once", () => {
  const empty = cleanPhotoAssignments(null);
  assert.equal(recordPhotoAssignment(empty, { ...marina, hour: 10 }), empty);
  assert.equal(
    recordPhotoAssignment(empty, { ...marina, room: "city" }),
    empty,
  );
  const captured = recordPhotoAssignment(empty, marina);
  assert.deepEqual(captured, ["marina-sunrise"]);
  assert.equal(recordPhotoAssignment(captured, marina), captured);
});

test("a rainy nighttime capture qualifies in Nightlife Row", () => {
  const dry: PhotoContext = {
    room: "city",
    district: "nightlife-row",
    hour: 23,
    rain: 0,
  };
  const empty = cleanPhotoAssignments([]);
  assert.equal(recordPhotoAssignment(empty, dry), empty);
  assert.equal(
    recordPhotoAssignment(empty, { ...dry, rain: 1, hour: 12 }),
    empty,
  );
  assert.deepEqual(recordPhotoAssignment(empty, { ...dry, rain: 0.6 }), [
    "nightlife-showers",
  ]);
});

test("saved assignments are allowlisted and independent captures merge", () => {
  const before = cleanPhotoAssignments([
    "marina-sunrise",
    "unlisted",
    "marina-sunrise",
    3,
  ]);
  assert.deepEqual(before, ["marina-sunrise"]);
  const museum = cleanPhotoAssignments(["museum-archive"]);
  assert.deepEqual(mergePhotoAssignments(before, museum), [
    "marina-sunrise",
    "museum-archive",
  ]);
  assert.equal(mergePhotoAssignments(before, before), before);
});

test("a set completes only after all four shots have been recorded", () => {
  const waterfront = PHOTO_ASSIGNMENTS.filter(
    (entry) => entry.set === "waterfront",
  ).map((entry) => entry.id);
  assert.deepEqual(photoSetsCompleted(waterfront.slice(0, 3)), []);
  assert.deepEqual(photoSetsCompleted(waterfront), ["waterfront"]);
});

test("guest sets settle once and account uploads remain collectible", () => {
  const save = createDefaultSave("Mango");
  const set = PHOTO_ASSIGNMENTS.filter(
    (entry) => entry.set === "waterfront",
  ).map((entry) => entry.id);
  assert.equal(withPhotoAssignments(save, [], true), save);
  assert.equal(photoFameGain(set, []), 0);
  const guest = withPhotoAssignments(save, set, true);
  assert.equal(guest.progression.xp.fame, 40);
  assert.equal(withPhotoAssignments(guest, set, true), guest);
  const signedIn = withPhotoAssignments(save, set, false);
  assert.deepEqual(signedIn.photoAssignments, set);
  assert.equal(signedIn.progression.xp.fame, 0);
});

test("place-only assignments ignore the hour, and a wrong place never qualifies", () => {
  const aquarium: PhotoContext = {
    room: "aquarium",
    district: "downtown",
    hour: 3,
    rain: 0,
  };
  assert.deepEqual(recordPhotoAssignment([], aquarium), ["aquarium-blue"]);
  assert.deepEqual(
    recordPhotoAssignment([], { ...aquarium, room: "zoo", hour: 12 }),
    [],
  );
});
