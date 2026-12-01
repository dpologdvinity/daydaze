// Tests for scripts/catch-up-pick.sh: the delta it hands the catch-up
// selection runs from the tested base to the main the test merge was made with
// (the test-merge commit's first parent, which holds the head's p2 and may be
// newer), so main commits between p2 and that main are cross-checked too.
// A stub `gh` stands in for GitHub and logs every call.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const SCRIPT = fileURLToPath(new URL("./catch-up-pick.sh", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const sha = (c: string) => c.repeat(40);

test("catch-up-pick.sh: the delta ends at the test merge's first parent", () => {
  const dir = mkdtempSync(join(tmpdir(), "catch-up-"));
  try {
    const [p1, p2, mergeBase, testedMain] = [
      sha("1"),
      sha("2"),
      sha("3"),
      sha("4"),
    ];
    const gh = join(dir, "gh");
    writeFileSync(
      gh,
      `#!/usr/bin/env bash
echo "$*" >> ${dir}/gh.log
Q=; prev=; for a in "$@"; do [ "$prev" = -q ] && Q=$a; prev=$a; done
case "$*" in
  *"commits/head-sha"*) echo "${p1} ${p2}" ;;
  *"commits/test-merge"*) echo "${testedMain}" ;;
  "run list"*) ;;
  *"compare/${p2}...${p1}"*) echo "${mergeBase}" ;;
  *"compare/${mergeBase}...${testedMain}"*) # --paginate runs the filter per page: only the first page has files
    for page in '{"files":[{"filename":"src/game/zoo.ts","previous_filename":"src/game/old.ts"}]}' '{"files":null}'; do echo "$page" | jq -r "$Q"; done ;;
  *"pulls/7/files"*) echo src/game/zoo.ts ;;
  *) echo "unexpected gh $*" >&2; exit 1 ;;
esac
`,
    );
    chmodSync(gh, 0o755);
    writeFileSync(join(dir, "changed.txt"), "src/game/zoo.ts\n");
    const result = spawnSync(
      "bash",
      [SCRIPT, "head-sha", join(dir, "no-map"), "test-merge"],
      {
        encoding: "utf8",
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH ?? ""}`,
          GH_REPO: "owner/repo",
          PR: "7",
          CATCH_UP_TMP: dir,
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    // the base falls back to the merge base (no tested-base artifact), and the
    // delta is asked for up to the tested main, not up to p2
    const log = readFileSync(join(dir, "gh.log"), "utf8");
    assert.match(log, new RegExp(`compare/${mergeBase}\\.\\.\\.${testedMain}`));
    assert.doesNotMatch(log, new RegExp(`\\.\\.\\.${p2}$`, "m"));
    assert.equal(
      readFileSync(join(dir, "delta.txt"), "utf8"),
      "src/game/zoo.ts\nsrc/game/old.ts\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
