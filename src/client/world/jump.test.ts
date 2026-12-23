// Jump timer, gating, clip selection, and Space claim guard: standing Space
// jumps cancel on walk, moving jumps pick the running/sprinting clip and play
// through, blocked states prevent jumping, and minigame claims block world
// jumps until released.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clipOf } from "../../game/dance/clips.ts";
import {
  canTriggerJump,
  claimSpace,
  endJump,
  isJumpClip,
  JUMP_SECONDS,
  jumpClipFor,
  jumping,
  spaceClaimed,
  startJump,
  type JumpGateInput,
} from "./jump.ts";

const ready: JumpGateInput = {
  isJumpKey: true,
  repeat: false,
  modified: false,
  spaceClaimed: false,
  inVehicle: false,
  targetIgnored: false,
  seatedOrRiding: false,
  afloat: false,
  alreadyJumping: false,
};

test("canTriggerJump allows unclaimed on-foot Space and blocks vehicles, seats, minigames, and repeats", () => {
  assert.equal(canTriggerJump(ready), true);
  assert.equal(canTriggerJump({ ...ready, isJumpKey: false }), false);
  assert.equal(canTriggerJump({ ...ready, repeat: true }), false);
  assert.equal(canTriggerJump({ ...ready, modified: true }), false);
  assert.equal(canTriggerJump({ ...ready, spaceClaimed: true }), false);
  assert.equal(canTriggerJump({ ...ready, inVehicle: true }), false);
  assert.equal(canTriggerJump({ ...ready, targetIgnored: true }), false);
  assert.equal(canTriggerJump({ ...ready, seatedOrRiding: true }), false);
  assert.equal(canTriggerJump({ ...ready, afloat: true }), false);
  assert.equal(canTriggerJump({ ...ready, alreadyJumping: true }), false);
});

test("standing jumps cancel on walk, moving jumps play through", () => {
  startJump(1000, true, "jump");
  assert.equal(jumping(1500), true);
  endJump(true);
  assert.equal(jumping(1500), false);

  startJump(2000, false, "jump-run");
  const runPeriod = clipOf("jump-run")?.period ?? 1;
  assert.equal(jumping(2000 + runPeriod * 500), true);
  endJump(true);
  assert.equal(jumping(2000 + runPeriod * 500), true);
  assert.equal(jumping(2000 + runPeriod * 1000), false);

  startJump(3000, false, "jump-sprint");
  endJump();
  assert.equal(jumping(3100), false);
  assert.ok(JUMP_SECONDS > 2);
});

test("jumpClipFor and isJumpClip match movement mode", () => {
  assert.equal(jumpClipFor(false, "walk"), "jump");
  assert.equal(jumpClipFor(false, "sprint"), "jump");
  assert.equal(jumpClipFor(true, "walk"), "jump-run");
  assert.equal(jumpClipFor(true, "run"), "jump-run");
  assert.equal(jumpClipFor(true, "sprint"), "jump-sprint");
  assert.equal(isJumpClip("jump"), true);
  assert.equal(isJumpClip("jump-run"), true);
  assert.equal(isJumpClip("jump-sprint"), true);
  assert.equal(isJumpClip("run"), false);
  assert.equal(isJumpClip(undefined), false);
});

test("claimSpace tracks overlapping minigame claims idempotently", () => {
  assert.equal(spaceClaimed(), false);
  const releaseA = claimSpace();
  const releaseB = claimSpace();
  assert.equal(spaceClaimed(), true);
  releaseA();
  releaseA();
  assert.equal(spaceClaimed(), true);
  releaseB();
  assert.equal(spaceClaimed(), false);
});
