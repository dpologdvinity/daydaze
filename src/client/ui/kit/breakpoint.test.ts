// Tests for the phone-layout decision.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isPhoneLayout, PHONE_MAX_WIDTH } from "./breakpoint.ts";

test("720 px and narrower is the phone layout", () => {
  assert.equal(isPhoneLayout(PHONE_MAX_WIDTH, false), true);
  assert.equal(isPhoneLayout(390, false), true);
});

test("wider than 720 px with a mouse is the desktop layout", () => {
  assert.equal(isPhoneLayout(PHONE_MAX_WIDTH + 1, false), false);
  assert.equal(isPhoneLayout(1920, false), false);
});

test("a coarse pointer is the phone layout at any width", () => {
  assert.equal(isPhoneLayout(1920, true), true);
});
