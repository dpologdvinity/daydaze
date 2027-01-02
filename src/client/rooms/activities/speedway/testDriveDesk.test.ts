// The free test-drive request uses a validated selection and no ownership state.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  testDriveDesk,
  selectTestDrive,
  requestTestDrive,
  clearTestDriveOnUnmount,
  prepareTestDriveLoaner,
} from "./testDriveDesk.ts";
import { driving } from "../../../world/driving.ts";

test("selecting and requesting a loaner validates the road model", () => {
  const original = testDriveDesk.get();
  const request = driving.request;
  try {
    assert.ok(selectTestDrive("pebble"));
    assert.equal(selectTestDrive("zip-kart"), false);
    assert.equal(testDriveDesk.get().id, "pebble");
    requestTestDrive();
    assert.equal(driving.request, "test-drive");
    assert.equal(testDriveDesk.get().loaner, true);
  } finally {
    testDriveDesk.set(original);
    driving.request = request;
  }
});

test("a first-mount cleanup cannot discard the pending loaner before the track renders", () => {
  const previous = testDriveDesk.get();
  const request = driving.request;
  try {
    requestTestDrive();
    clearTestDriveOnUnmount(false);
    assert.equal(testDriveDesk.get().loaner, true);
    clearTestDriveOnUnmount(true);
    assert.equal(testDriveDesk.get().loaner, false);
    prepareTestDriveLoaner();
    assert.equal(testDriveDesk.get().loaner, true);
    prepareTestDriveLoaner();
    requestTestDrive();
    driving.request = null;
    clearTestDriveOnUnmount(false);
    assert.equal(testDriveDesk.get().loaner, false);
  } finally {
    testDriveDesk.set(previous);
    driving.request = request;
  }
});
