// Unit tests for pottery wheel geometry constants.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  WHEEL_HEAD_HEIGHT,
  WHEEL_HEAD_TOP,
  WHEEL_HEAD_Y,
} from "./PotteryProps.tsx";

describe("PotteryProps", () => {
  it("computes WHEEL_HEAD_TOP at the top face of the wheel head cylinder", () => {
    assert.ok(Math.abs(WHEEL_HEAD_TOP - 0.79) < 1e-9);
    assert.equal(WHEEL_HEAD_TOP, WHEEL_HEAD_Y + WHEEL_HEAD_HEIGHT / 2);
  });
});
