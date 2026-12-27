// Unit tests for shared driving input state: pedal/steer flags, opposing
// steering inputs, and clearing all held controls.
import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { driving, releaseControls, setControl } from "./driving.ts";

describe("driving controls", () => {
  beforeEach(() => {
    releaseControls();
  });

  test("throttle and brake set binary input values and clear on release", () => {
    setControl("throttle", true);
    setControl("brake", true);
    assert.deepEqual(driving.input, { throttle: 1, brake: 1, steer: 0 });

    setControl("throttle", false);
    assert.deepEqual(driving.input, { throttle: 0, brake: 1, steer: 0 });

    setControl("brake", false);
    assert.deepEqual(driving.input, { throttle: 0, brake: 0, steer: 0 });
  });

  test("left steers positive, right steers negative, and both cancel out", () => {
    setControl("left", true);
    assert.equal(driving.input.steer, 1);

    setControl("right", true);
    assert.equal(driving.input.steer, 0);

    setControl("left", false);
    assert.equal(driving.input.steer, -1);
  });

  test("releaseControls clears every held control", () => {
    setControl("throttle", true);
    setControl("brake", true);
    setControl("left", true);
    releaseControls();
    assert.deepEqual(driving.input, { throttle: 0, brake: 0, steer: 0 });
  });
});
