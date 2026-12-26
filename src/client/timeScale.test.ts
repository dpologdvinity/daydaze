// Tests for timeScale getters, dev overrides, and listener subscriptions.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TIME_SCALE,
  getTimeScale,
  setDevTimeScale,
  subscribeTimeScale,
} from "./timeScale.ts";

test("getTimeScale defaults to TIME_SCALE and setDevTimeScale is a safe no-op outside DEV", () => {
  assert.equal(getTimeScale(), TIME_SCALE);
  let called = 0;
  const unsubscribe = subscribeTimeScale(() => {
    called++;
  });
  setDevTimeScale(2);
  assert.equal(getTimeScale(), TIME_SCALE);
  assert.equal(called, 0);
  unsubscribe();
  setDevTimeScale(null);
  assert.equal(getTimeScale(), TIME_SCALE);
});
