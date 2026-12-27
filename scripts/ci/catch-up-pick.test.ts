// Tests for scripts/ci/catch-up-pick.sh: the delta it hands the catch-up
// selection runs from the tested base to the main the test merge was made with
// (the test-merge commit's first parent, which holds the head's p2 and may be
// newer), so main commits between p2 and that main are cross-checked too.
// Merge edits use the normal selection. A stub `gh` stands in for GitHub
// while real merge commits exercise the local Git comparison.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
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
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const SCRIPT = fileURLToPath(new URL("./catch-up-pick.sh", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));

const scenarios = [
  {
    name: "a clean catch-up computes the delta up to the test merge's first parent",
    resolution: false,
    shallow: false,
    expected: "none",
  },
  {
    name: "a catch-up with an edit made during the merge runs the affected test",
    resolution: true,
    shallow: false,
    expected: "PR test|merge edit test",
  },
  {
    name: "missing merge parents run the full suite",
    resolution: false,
    shallow: true,
    expected: "all",
  },
];

for (const { name, resolution, shallow, expected } of scenarios) {
  test(`catch-up-pick.sh: ${name}`, () => {
    const dir = mkdtempSync(join(tmpdir(), "catch-up-"));
    try {
      const git = (...args: string[]) =>
        execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
      git("init", "-q", "-b", "main");
      git("config", "user.name", "Catch-up Test");
      git("config", "user.email", "catch-up@example.test");
      mkdirSync(join(dir, "src/game"), { recursive: true });
      writeFileSync(join(dir, "src/game/edit.ts"), "base\n");
      writeFileSync(join(dir, "src/game/catch-up-old.ts"), "zoo\n");
      git("add", "src/game");
      git("commit", "--no-gpg-sign", "-qm", "base");
      const mergeBase = git("rev-parse", "HEAD");

      git("switch", "-qc", "pr");
      writeFileSync(join(dir, "src/game/pr.ts"), "PR\n");
      git("add", "src/game/pr.ts");
      git("commit", "--no-gpg-sign", "-qm", "PR changes");
      const p1 = git("rev-parse", "HEAD");

      git("switch", "-q", "main");
      git(
        "commit",
        "--no-gpg-sign",
        "--allow-empty",
        "-qm",
        "main changes elsewhere",
      );
      const p2 = git("rev-parse", "HEAD");
      git("mv", "src/game/catch-up-old.ts", "src/game/catch-up-zoo.ts");
      git("commit", "--no-gpg-sign", "-qm", "main renames the zoo file");
      const testedMain = git("rev-parse", "HEAD");
      git("switch", "-q", "pr");
      git("merge", "--no-ff", "--no-commit", "-q", p2);
      if (resolution) {
        writeFileSync(join(dir, "src/game/edit.ts"), "merge-only edit\n");
        git("add", "src/game/edit.ts");
      }
      git("commit", "--no-gpg-sign", "-qm", "catch up with main");
      const head = git("rev-parse", "HEAD");
      if (shallow) writeFileSync(join(dir, ".git/shallow"), `${head}\n`);

      const gh = join(dir, "gh");
      writeFileSync(
        gh,
        `#!/usr/bin/env bash
echo "$*" >> ${dir}/gh.log
Q=; prev=; for a in "$@"; do [ "$prev" = -q ] && Q=$a; prev=$a; done
case "$*" in
  *"commits/${head}"*) echo "${p1} ${p2}" ;;
  *"commits/test-merge"*) echo "${testedMain}" ;;
  "run list"*) ;;
  *"compare/${p2}...${p1}"*) echo "${mergeBase}" ;;
  *"compare/${mergeBase}...${testedMain}"*) # --paginate runs the filter per page: only the first page has files
    for page in '{"files":[{"filename":"src/game/catch-up-zoo.ts","previous_filename":"src/game/catch-up-old.ts"}]}' '{"files":null}'; do echo "$page" | jq -r "$Q"; done ;;
  *"pulls/7/files"*) echo src/game/pr.ts ;;
  *) echo "unexpected gh $*" >&2; exit 1 ;;
esac
`,
      );
      chmodSync(gh, 0o755);
      // The PR file list can omit a merge edit if main advanced to the same
      // file contents. The combined diff must supply that path to the picker.
      writeFileSync(join(dir, "changed.txt"), "src/game/pr.ts\n");
      const map = join(dir, "map");
      mkdirSync(map);
      writeFileSync(
        join(map, "map.jsonl"),
        [
          { title: "PR test", files: ["src/game/pr.ts"] },
          { title: "merge edit test", files: ["src/game/edit.ts"] },
          {
            title: "zoo test",
            files: ["src/game/catch-up-zoo.ts", "src/game/catch-up-old.ts"],
          },
        ]
          .map((entry) => JSON.stringify(entry))
          .join("\n"),
      );
      const result = spawnSync("bash", [SCRIPT, head, map, "test-merge"], {
        encoding: "utf8",
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH ?? ""}`,
          GIT_DIR: join(dir, ".git"),
          GH_REPO: "owner/repo",
          PR: "7",
          CATCH_UP_TMP: dir,
        },
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout.trim(), expected, result.stderr);
      if (resolution || shallow) return;
      // the base falls back to the merge base (no tested-base artifact), and the
      // delta is asked for up to the tested main, not up to p2
      const log = readFileSync(join(dir, "gh.log"), "utf8");
      assert.match(
        log,
        new RegExp(`compare/${mergeBase}\\.\\.\\.${testedMain}`),
      );
      assert.doesNotMatch(log, new RegExp(`\\.\\.\\.${p2}$`, "m"));
      assert.equal(
        readFileSync(join(dir, "delta.txt"), "utf8"),
        "src/game/catch-up-zoo.ts\nsrc/game/catch-up-old.ts\n",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
