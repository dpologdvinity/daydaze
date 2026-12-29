// Tests that docs/agents/scripts/land.sh takes the same cleanup lock as
// prune-worktrees.sh even when DAYDAZE_MAIN is a symlink: both hash the real
// path of the worktree, which is what `git worktree list` reports.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = new URL("../docs/agents/scripts/land.sh", import.meta.url)
  .pathname;

test("land.sh locks the canonical worktree path when DAYDAZE_MAIN is a symlink", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "land-lock-")));
  try {
    const real = join(root, "real");
    mkdirSync(real);
    execFileSync("git", ["-C", real, "init", "-q", "-b", "main"]);
    const link = join(root, "link");
    symlinkSync(real, link);
    // A branch that does not exist: land.sh takes the lock, then stops at the
    // failed `git worktree add`, which is all this test needs.
    spawnSync("bash", [script, "no-such-branch", "w", "msg"], {
      encoding: "utf8",
      env: { ...process.env, DAYDAZE_MAIN: link },
    });
    // prune-worktrees.sh hashes the path from `git worktree list`
    const key = createHash("sha256")
      .update(join(real, ".worktrees", "w"))
      .digest("hex")
      .slice(0, 16);
    const locks = readdirSync(join(real, ".git")).filter((f) =>
      f.startsWith("daydaze-cleanup-"),
    );
    assert.deepEqual(locks, [`daydaze-cleanup-${key}.lock`]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("land.sh locks the resolved path when .worktrees itself is a symlink", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "land-lock-")));
  try {
    const repo = join(root, "repo");
    const elsewhere = join(root, "elsewhere");
    mkdirSync(repo);
    mkdirSync(elsewhere);
    execFileSync("git", ["-C", repo, "init", "-q", "-b", "main"]);
    symlinkSync(elsewhere, join(repo, ".worktrees"));
    spawnSync("bash", [script, "no-such-branch", "w", "msg"], {
      encoding: "utf8",
      env: { ...process.env, DAYDAZE_MAIN: repo },
    });
    const key = createHash("sha256")
      .update(join(elsewhere, "w"))
      .digest("hex")
      .slice(0, 16);
    const locks = readdirSync(join(repo, ".git")).filter((f) =>
      f.startsWith("daydaze-cleanup-"),
    );
    assert.deepEqual(locks, [`daydaze-cleanup-${key}.lock`]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
