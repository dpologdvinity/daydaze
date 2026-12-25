// Runs the account sign-in/sign-up/logout suite in its own Node process. The
// suite needs `?online=1` before ONLINE is read at module load, which the shared
// unit-test process (no isolation) has usually already fixed to offline.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("the account flow suite passes in an online process", () => {
  const run = spawnSync(
    process.execPath,
    [
      "--experimental-strip-types",
      "--test",
      new URL("./accountFlow.suite.ts", import.meta.url).pathname,
    ],
    { encoding: "utf8" },
  );
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
});
