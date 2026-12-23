// Jump timer: standing Space jumps cancel on walk, while Q, / and moving jumps
// play through until JUMP_SECONDS elapse.
import assert from "node:assert/strict";
import { test } from "node:test";
import { endJump, JUMP_SECONDS, jumping, startJump } from "./jump.ts";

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
