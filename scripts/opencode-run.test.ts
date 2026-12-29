// Tests that docs/agents/investigations/opencode/run.sh stops when its working
// directory is missing, instead of running its relative `rm -rf` in whatever
// directory the script was started from.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = new URL(
  "../docs/agents/investigations/opencode/run.sh",
  import.meta.url,
).pathname;

test("run.sh exits non-zero and deletes nothing when the bench directory is missing", () => {
  const cwd = mkdtempSync(join(tmpdir(), "oc-run-"));
  try {
    // the first run directory the loop would `rm -rf`
    const victim = join(cwd, "runs", "glm-5.3-flash-free", "code");
    mkdirSync(victim, { recursive: true });
    writeFileSync(join(victim, "keep.txt"), "mine");
    const r = spawnSync("bash", [script], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, OC_BENCH_DIR: join(cwd, "no-such-dir") },
    });
    assert.notEqual(r.status, 0);
    assert.ok(existsSync(join(victim, "keep.txt")), "the file survived");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
