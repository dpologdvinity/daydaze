// Jump timer and Space claim guard: standing Space jumps cancel on walk,
// moving jumps play through until JUMP_SECONDS elapse, and minigame claims
// block world jumps until released (idempotently).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  claimSpace,
  endJump,
  JUMP_SECONDS,
  jumping,
  spaceClaimed,
  startJump,
} from "./jump.ts";

test("standing jumps cancel on walk, moving jumps play through", () => {
  startJump(1000, true);
  assert.equal(jumping(1500), true);
  endJump(true);
  assert.equal(jumping(1500), false);

  startJump(2000, false);
  assert.equal(jumping(2500), true);
  endJump(true);
  assert.equal(jumping(2500), true);
  assert.equal(jumping(2000 + JUMP_SECONDS * 1000), false);

  startJump(3000, false);
  endJump();
  assert.equal(jumping(3100), false);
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
