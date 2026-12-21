// Tests for the retry timeout clamp.

import assert from "node:assert/strict";
import { test } from "node:test";
import { RETRY_TIMEOUT_MS, retryTimeout } from "./retry-timeout.ts";

test("caps long budgets", () => {
  assert.equal(retryTimeout(1_800_000), RETRY_TIMEOUT_MS);
});

test("keeps shorter budgets", () => {
  assert.equal(retryTimeout(60_000), 60_000);
});

test("0 (no timeout) is capped too", () => {
  assert.equal(retryTimeout(0), RETRY_TIMEOUT_MS);
});
