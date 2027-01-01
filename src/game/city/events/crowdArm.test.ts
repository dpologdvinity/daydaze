// Which side of a crowd figure each arm index sits on: the convention is
// decided once in crowdArm.ts, and these tests pin it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ARM_SPREAD, armOutward } from "./crowdArm.ts";

test("arm 0 is the figure's left: +x for a figure facing +z (yaw 0)", () => {
  // facing +z with +y up, the figure's left hand is on the +x side
  assert.equal(armOutward(0), 1);
  assert.ok(armOutward(0) * ARM_SPREAD > 0);
});

test("arm 1 is the figure's right: -x", () => {
  assert.equal(armOutward(1), -1);
});

test("the two arms mirror each other", () => {
  assert.equal(armOutward(0), -armOutward(1));
});
