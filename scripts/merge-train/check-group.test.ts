// Tests for check-group.sh against a scratch git repository (a base commit,
// a clean branch and a conflicting branch) with stub `npm` and `pipx` first
// on PATH, so no install or check really runs. The stubs fail on demand via
// environment variables. Checks the exit status the tick relies on (0 green,
// 1 red, 3 infrastructure: setup failed or a check could not run), that the
// temporary worktree is always removed, and that the script runs every
// blocking command the required `ci` jobs run (a drift guard on ci.yml).

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

/** The npm scripts the group check runs one by one, for the stubs to fail. */
const SCRIPTS = [
  "lint",
  "lint:md",
  "lint:dead",
  "lint:headers",
  "lint:deps",
  "format:check",
  "typecheck",
  "test:coverage",
  "build",
  "perf:budget",
];

/** Every blocking `run: npm ...` / `run: pipx ...` command of ci.yml's lint,
 * test and build jobs, except `npm ci` (the script does that itself) and
 * advisory steps marked `continue-on-error: true`. */
function ciCommands(): string[] {
  const out: string[] = [];
  let job = "";
  let stepCmd = "";
  let stepAdvisory = false;
  const flushStep = (): void => {
    if (
      stepCmd &&
      ["lint", "test", "build"].includes(job) &&
      stepCmd !== "npm ci" &&
      !stepAdvisory
    )
      out.push(stepCmd);
    stepCmd = "";
    stepAdvisory = false;
  };
  const yml = new URL("../../.github/workflows/ci.yml", import.meta.url);
  for (const line of readFileSync(yml, "utf8").split("\n")) {
    const j = /^ {2}(\w+):\s*$/.exec(line);
    if (j?.[1]) {
      flushStep();
      job = j[1];
      continue;
    }
    if (/^ {6}- /.test(line)) flushStep();
    if (/^\s+continue-on-error:\s*true\s*$/.test(line)) stepAdvisory = true;
    const c = /^\s+(?:- )?run: ((?:npm|pipx) .*\S)\s*$/.exec(line);
    if (c?.[1]) stepCmd = c[1];
  }
  flushStep();
  return out;
}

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
  // stubs: `npm ci` fails when STUB_FAIL_CI is set, `npm run <script>` when
  // STUB_FAIL_SCRIPT names the script, pipx (ruff) when STUB_FAIL_RUFF is
  // set; STUB_EXIT is the status they fail with (default 1) and every call is
  // logged to STUB_LOG
  const bin = join(root, "bin");
  mkdirSync(bin);
  const stub = (name: string, body: string): void => {
    writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  stub(
    "npm",
    'echo "npm $*" >> "${STUB_LOG:-/dev/null}"\nif [ "$1" = ci ] && [ -n "${STUB_FAIL_CI:-}" ]; then exit "${STUB_EXIT:-1}"; fi\nif [ "$1" = audit ] && [ -n "${STUB_FAIL_AUDIT:-}" ]; then\n  [ -z "${STUB_MSG:-}" ] || echo "$STUB_MSG" >&2\n  exit "${STUB_EXIT:-1}"\nfi\nif [ "$1" = run ] && [ "$2" = "${STUB_FAIL_SCRIPT:-}" ]; then\n  if [ "${STUB_EXIT:-1}" = kill ]; then kill -9 $$; fi\n  exit "${STUB_EXIT:-1}"\nfi',
  );
  stub(
    "pipx",
    'echo "pipx $*" >> "${STUB_LOG:-/dev/null}"\n[ -z "${STUB_FAIL_RUFF:-}" ] || {\n  [ -z "${STUB_MSG:-}" ] || echo "$STUB_MSG" >&2\n  if [ "${STUB_EXIT:-1}" = kill ]; then kill -9 $$; fi\n  exit "${STUB_EXIT:-1}"\n}',
  );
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

  test("check-group: any failing check, exit 1, is red", () => {
    for (const env of [
      ...SCRIPTS.map((s) => ({ STUB_FAIL_SCRIPT: s })),
      { STUB_FAIL_RUFF: "1" },
      { STUB_FAIL_AUDIT: "1" },
    ]) {
      const r = run([main, clean], env);
      assert.equal(r.status, 1, JSON.stringify(env));
      assert.equal(r.worktrees.length, 1);
    }
  });

  test("check-group: any exit from 1 to 125 is red (tsc exits 2, the dependency check counts)", () => {
    for (const code of ["2", "5", "125"]) {
      for (const env of [
        { STUB_FAIL_SCRIPT: "typecheck" },
        { STUB_FAIL_SCRIPT: "lint:deps" },
        { STUB_FAIL_RUFF: "1" },
      ]) {
        const r = run([main, clean], { ...env, STUB_EXIT: code });
        assert.equal(r.status, 1, `${JSON.stringify(env)} exit ${code}`);
        assert.equal(r.worktrees.length, 1);
      }
    }
  });

  test("check-group: a check that cannot run is infrastructure, not red", () => {
    // 127 command missing, 126 not executable, 137 reported killed, kill the
    // check really killed by a signal (the stub kills itself with SIGKILL)
    for (const code of ["127", "126", "137", "kill"]) {
      for (const env of [
        { STUB_FAIL_SCRIPT: "test:coverage" },
        { STUB_FAIL_SCRIPT: "lint" },
        { STUB_FAIL_RUFF: "1" },
      ]) {
        const r = run([main, clean], { ...env, STUB_EXIT: code });
        assert.equal(r.status, 3, `${JSON.stringify(env)} exit ${code}`);
        assert.equal(r.worktrees.length, 1);
      }
    }
  });

  test("check-group: npm audit or pipx failing to reach the network is infrastructure, not red", () => {
    for (const msg of [
      "npm error audit endpoint returned an error",
      "npm error code ENOTFOUND",
      "WARNING: Retrying: Failed to establish a new connection",
      "ERROR: No matching distribution found for ruff==0.17.2",
    ]) {
      for (const env of [{ STUB_FAIL_AUDIT: "1" }, { STUB_FAIL_RUFF: "1" }]) {
        const r = run([main, clean], { ...env, STUB_MSG: msg });
        assert.equal(r.status, 3, `${JSON.stringify(env)} ${msg}`);
        assert.equal(r.worktrees.length, 1);
      }
    }
    // a lint diagnostic that merely mentions a network word is still a verdict
    const diagnostic = run([main, clean], {
      STUB_FAIL_RUFF: "1",
      STUB_MSG: "scripts/ECONNRESET.py:1:1: E501 line too long",
    });
    assert.equal(diagnostic.status, 1);
    // a real audit finding (no network message) is still a verdict
    const found = run([main, clean], {
      STUB_FAIL_AUDIT: "1",
      STUB_MSG: "3 high severity vulnerabilities",
    });
    assert.equal(found.status, 1);
  });

  test("check-group: runs main alone when no head is given", () => {
    const log = join(root, "main-alone.log");
    assert.equal(run([main], { STUB_LOG: log }).status, 0);
    assert.match(readFileSync(log, "utf8"), /npm run test:coverage/);
    assert.equal(run([main], { STUB_FAIL_SCRIPT: "build" }).status, 1);
  });

  test("check-group: a temporary directory that cannot be made is a setup failure", () => {
    const r = run([main, clean], { TMPDIR: join(root, "no-such-dir") });
    assert.equal(r.status, 3);
  });

  test("check-group: runs what the required ci jobs run", () => {
    const wanted = ciCommands();
    // the three jobs the train stands in for, minus setup (`npm ci`) and
    // advisory (`continue-on-error: true`) steps
    assert.ok(wanted.includes("npm run lint"), "found the lint job");
    assert.ok(wanted.includes("npm run test:coverage"), "found the test job");
    assert.ok(wanted.includes("npm run perf:budget"), "found the build job");
    assert.ok(
      !wanted.includes("npm run lint:spelling"),
      "skipped advisory spelling step",
    );
    const steps = readFileSync(script, "utf8")
      .split("\n")
      .filter((l) => /^(net)?step /.test(l))
      .map((l) => l.replace(/^(net)?step /, ""));
    for (const cmd of wanted) assert.ok(steps.includes(cmd), `missing: ${cmd}`);
    const log = join(root, "ran.log");
    assert.equal(run([main, clean], { STUB_LOG: log }).status, 0);
    const ran = readFileSync(log, "utf8");
    for (const cmd of wanted)
      assert.ok(
        ran.includes(cmd.replace(/\s*>\s*\/dev\/null$/, "")),
        `not run: ${cmd}`,
      );
    assert.doesNotMatch(ran, /lint:spelling/);
    assert.doesNotMatch(ran, /run verify/);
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
    assert.equal(run([]).status, 2);
  });
});
