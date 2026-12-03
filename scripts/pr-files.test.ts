// Tests for scripts/pr-files.sh, the CI's list of a pull request's files:
// every file of a PR past gh pr diff's 300-file limit, a "*" marker at the
// pulls API's 3,000-file cap, and a failed listing that fails loudly instead
// of handing the checks a shorter list. A stub `gh` stands in for the API.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const SCRIPT = fileURLToPath(new URL("./pr-files.sh", import.meta.url));

/** Runs pr-files.sh for PR 7 with a `gh` that runs `body` (bash). */
function run(body: string, ...flags: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "pr-files-"));
  try {
    const gh = join(dir, "gh");
    writeFileSync(gh, `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(gh, 0o755);
    const result = spawnSync("bash", [SCRIPT, ...flags, "7"], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH ?? ""}`,
        GH_REPO: "owner/repo",
      },
    });
    return {
      status: result.status,
      lines: result.stdout.split("\n").filter(Boolean),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A `gh` that prints `n` file names, as `gh api --paginate --jq` would. */
const files = (n: number) =>
  `for i in $(seq 1 ${n}); do echo "src/file-$i.ts"; done`;

test("lists every file of a PR past the 300 gh pr diff refuses", () => {
  const { status, lines } = run(files(350));
  assert.equal(status, 0);
  assert.equal(lines.length, 350);
  assert.equal(lines[349], "src/file-350.ts");
  assert.ok(!lines.includes("*"));
});

test("asks the pulls API for this repository's PR, every page", () => {
  const { lines } = run('echo "$*"');
  assert.match(
    lines[0] ?? "",
    /^api --paginate repos\/owner\/repo\/pulls\/7\/files /,
  );
});

test("marks a list cut off at the API's 3,000 files", () => {
  const { status, lines } = run(files(3000));
  assert.equal(status, 0);
  assert.equal(lines.length, 3001);
  assert.equal(lines.at(-1), "*");
});

test("a failed page fails the script and prints no partial list", () => {
  const { status, lines } = run(`${files(120)}\necho "HTTP 502" >&2\nexit 1`);
  assert.notEqual(status, 0);
  assert.deepEqual(lines, []);
});

test("lists both paths of a renamed file", () => {
  const pulls = JSON.stringify([
    {
      filename: "src/new.ts",
      status: "renamed",
      previous_filename: "src/old.ts",
    },
    { filename: "src/other.ts", status: "modified" },
  ]);
  const gh = `while [ $# -gt 0 ]; do [ "$1" = --jq ] && f=$2; shift; done
echo '${pulls}' | jq -r "$f"`;
  const { status, lines } = run(gh);
  assert.equal(status, 0);
  assert.deepEqual(lines, ["src/new.ts", "src/old.ts", "src/other.ts"]);
});

test("--added lists only the files the PR adds", () => {
  // a stub gh that applies the --jq filter it is given, like the real one
  const pulls = JSON.stringify([
    { filename: "src/new.ts", status: "added" },
    { filename: "src/old.ts", status: "modified" },
    { filename: "src/gone.ts", status: "removed" },
    { filename: "src/new2.ts", status: "added" },
  ]);
  const gh = `while [ $# -gt 0 ]; do [ "$1" = --jq ] && f=$2; shift; done
echo '${pulls}' | jq -r "$f"`;
  const { status, lines } = run(gh, "--added");
  assert.equal(status, 0);
  assert.deepEqual(lines, ["src/new.ts", "src/new2.ts"]);
});
