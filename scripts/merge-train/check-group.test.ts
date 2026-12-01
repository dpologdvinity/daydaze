// Tests for check-group.sh against a scratch git repository (a base commit,
// a clean branch and a conflicting branch) with stub `npm` and `pipx` first
// on PATH, so no install or verify really runs. The stubs fail on demand via
// environment variables. Checks the exit status the tick relies on (0 green,
// 1 red, 3 setup failed) and that the temporary worktree is always removed.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

const script = new URL("./check-group.sh", import.meta.url).pathname;
let root = "";
let repo = "";
let main = "";
let clean = "";
let other = "";
let conflict = "";

function git(...args: string[]): string {
  const r = spawnSync("git", args, {
    cwd: repo,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@example.com",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@example.com",
    },
  });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

/** A commit on a new branch off main that writes `content` to `file`. */
function branch(name: string, file: string, content: string): string {
  git("checkout", "-q", "-b", name, main);
  writeFileSync(join(repo, file), content);
  git("add", file);
  git("commit", "-q", "-m", name);
  return git("rev-parse", "HEAD");
}

before(() => {
  root = mkdtempSync(join(tmpdir(), "check-group-test-"));
  repo = join(root, "repo");
  mkdirSync(repo);
  git("init", "-q", "-b", "main");
  writeFileSync(join(repo, "f"), "base\n");
  git("add", "f");
  git("commit", "-q", "-m", "base");
  main = git("rev-parse", "HEAD");
  clean = branch("clean", "a", "a\n");
  other = branch("other", "b", "b\n");
  conflict = branch("conflict", "f", "changed\n");
  git("checkout", "-q", "main");
  // stubs: `npm ci` fails when STUB_FAIL_CI is set, `npm run verify` when
  // STUB_FAIL_VERIFY is set, pipx (ruff) when STUB_FAIL_RUFF is set
  const bin = join(root, "bin");
  mkdirSync(bin);
  const stub = (name: string, body: string): void => {
    writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  stub(
    "npm",
    'if [ "$1" = ci ] && [ -n "${STUB_FAIL_CI:-}" ]; then exit 1; fi\nif [ "$1" = run ] && [ -n "${STUB_FAIL_VERIFY:-}" ]; then exit 1; fi',
  );
  stub("pipx", '[ -z "${STUB_FAIL_RUFF:-}" ]');
});

after(() => rmSync(root, { recursive: true, force: true }));

/** Runs the script in the scratch repo and returns its status and worktree list. */
function run(
  args: string[],
  env: Record<string, string> = {},
): { status: number | null; worktrees: string[] } {
  const r = spawnSync("bash", [script, ...args], {
    cwd: repo,
    encoding: "utf8",
    env: {
      ...process.env,
      ...env,
      PATH: `${join(root, "bin")}:${process.env.PATH}`,
    },
  });
  return {
    status: r.status,
    worktrees: git("worktree", "list").split("\n"),
  };
}

describe("check-group.sh", () => {
  test("check-group: a clean group is green", () => {
    const r = run([main, clean, other]);
    assert.equal(r.status, 0);
    assert.equal(r.worktrees.length, 1, "worktree removed");
  });

  test("check-group: two heads that conflict make a red group", () => {
    // both rewrite f, so the second merge conflicts
    git("checkout", "-q", "-b", "second", main);
    writeFileSync(join(repo, "f"), "second\n");
    git("commit", "-q", "-am", "second");
    const second = git("rev-parse", "HEAD");
    git("checkout", "-q", "main");
    const r = run([main, conflict, second]);
    assert.equal(r.status, 1);
    assert.equal(r.worktrees.length, 1);
  });

  test("check-group: a failing verify or ruff is red", () => {
    for (const env of [{ STUB_FAIL_VERIFY: "1" }, { STUB_FAIL_RUFF: "1" }]) {
      const r = run([main, clean], env);
      assert.equal(r.status, 1, JSON.stringify(env));
      assert.equal(r.worktrees.length, 1);
    }
  });

  test("check-group: a failing npm ci is a setup failure, not red", () => {
    const r = run([main, clean], { STUB_FAIL_CI: "1" });
    assert.equal(r.status, 3);
    assert.equal(r.worktrees.length, 1);
  });

  test("check-group: a head that cannot be fetched is a setup failure", () => {
    const r = run([main, "1".repeat(40)]);
    assert.equal(r.status, 3);
    assert.equal(r.worktrees.length, 1);
  });

  test("check-group: bad arguments exit 2", () => {
    assert.equal(run([main]).status, 2);
  });
});
