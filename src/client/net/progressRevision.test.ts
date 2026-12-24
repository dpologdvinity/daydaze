// Unit tests for shared client-side progress revision and request ordering.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  acceptProgressRevision,
  beginProgressRequest,
  resetProgressRevision,
  shouldAdoptProgress,
} from "./progressRevision.ts";

test("progressRevision adopts strictly newer revisions and resets cleanly", () => {
  resetProgressRevision();
  assert.equal(acceptProgressRevision("u1", 2), true);
  assert.equal(acceptProgressRevision("u1", 1), false);
  assert.equal(acceptProgressRevision("u1", 2), true);
  assert.equal(acceptProgressRevision("u1", 3), true);

  // Account switch resets revision tracking.
  assert.equal(acceptProgressRevision("u2", 1), true);
  resetProgressRevision("u2");
  assert.equal(acceptProgressRevision("u2", 1), true);
});

test("shouldAdoptProgress prefers server revision and falls back to order only without one", () => {
  resetProgressRevision();
  const r1 = beginProgressRequest();
  const r2 = beginProgressRequest();
  assert.equal(shouldAdoptProgress("u1", undefined, r2), true);
  assert.equal(shouldAdoptProgress("u1", undefined, r1), false);

  // Once a server revision is known, unversioned replies are ignored.
  assert.equal(shouldAdoptProgress("u1", 5, r1), true);
  assert.equal(
    shouldAdoptProgress("u1", undefined, beginProgressRequest()),
    false,
  );
  // Stale server revisions are rejected even with a newer request order.
  assert.equal(shouldAdoptProgress("u1", 4, beginProgressRequest()), false);
  assert.equal(shouldAdoptProgress("u1", 6, beginProgressRequest()), true);
});
