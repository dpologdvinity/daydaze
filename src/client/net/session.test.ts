// Tests for the singleton session helpers in offline mode.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ONLINE,
  armJoinCopy,
  joinCopy,
  onlineSession,
  startSession,
  takeJoinCopy,
} from "./session.ts";

test("offline environment reports ONLINE false and returns no session", () => {
  assert.equal(ONLINE, false);
  assert.equal(onlineSession(), null);
  assert.deepEqual(joinCopy, { room: null, copy: 1 });
  assert.equal(typeof startSession, "function");
});

test("a friend-copy request expires and is used once", () => {
  armJoinCopy("apartment", 3, 1000);
  assert.equal(takeJoinCopy("apartment", 1000 + 31_000), undefined);
  assert.equal(joinCopy.room, null);
  armJoinCopy("apartment", 3, 1000);
  assert.equal(takeJoinCopy("apartment", 1000 + 5000), 3);
  assert.equal(takeJoinCopy("apartment", 1000 + 5000), undefined);
  armJoinCopy("apartment", 3, 1000);
  assert.equal(takeJoinCopy("city", 1000), undefined);
});

test("an invite-link request (never armed) does not expire", () => {
  joinCopy.room = "apartment";
  joinCopy.copy = 2;
  assert.equal(takeJoinCopy("apartment", Date.now() + 3_600_000), 2);
  assert.equal(joinCopy.room, null);
});

test("a friend-copy request is still valid exactly at the limit", () => {
  armJoinCopy("apartment", 4, 0);
  assert.equal(takeJoinCopy("apartment", 30_000), 4);
});
