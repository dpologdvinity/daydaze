// Tests for the singleton session helpers in offline mode.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ONLINE, joinCopy, onlineSession, startSession } from "./session.ts";

test("offline environment reports ONLINE false and returns no session", () => {
  assert.equal(ONLINE, false);
  assert.equal(onlineSession(), null);
  assert.deepEqual(joinCopy, { room: null, copy: 1 });
  assert.equal(typeof startSession, "function");
});
