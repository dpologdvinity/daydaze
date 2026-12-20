// Exercise cleanup safety against real temporary Git repositories and mocked PRs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const script = fileURLToPath(
  new URL("../docs/agents/scripts/prune-worktrees.sh", import.meta.url),
);
for (const scenario of [
  "closed",
  "newer-tip",
  "fork",
  "ignored",
  "dirty-race",
  "lookup-failure",
  "open",
]) {
  test(`cleanup preserves work for ${scenario}`, () => {
    const dir = mkdtempSync(join(tmpdir(), "prune-test-"));
    const git = (...args: string[]) =>
      execFileSync(
        "git",
        ["-C", dir, "-c", "core.hooksPath=/dev/null", ...args],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      ).trim();
    try {
      git("init", "-b", "main");
      git("config", "user.name", "Test");
      git("config", "user.email", "test@example.com");
      writeFileSync(join(dir, ".gitignore"), ".env\n");
      git("add", ".");
      git("commit", "-m", "initial");
      git("remote", "add", "origin", dir);
      const wt = join(dir, ".worktrees", "example");
      git("worktree", "add", "-b", "feat/example", wt);
      execFileSync(
        "git",
        [
          "-C",
          wt,
          "-c",
          "core.hooksPath=/dev/null",
          "commit",
          "--allow-empty",
          "-m",
          "feature",
        ],
        { stdio: "pipe" },
      );
      const tip = git("rev-parse", "feat/example");
      if (scenario === "newer-tip")
        execFileSync(
          "git",
          [
            "-C",
            wt,
            "-c",
            "core.hooksPath=/dev/null",
            "commit",
            "--allow-empty",
            "-m",
            "new work",
          ],
          { stdio: "pipe" },
        );
      if (scenario === "ignored") writeFileSync(join(wt, ".env"), "local data");
      const bin = join(dir, "bin");
      mkdirSync(bin);
      const prs = [
        [
          {
            state: scenario === "open" ? "open" : "closed",
            head: {
              ref: "feat/example",
              sha: tip,
              repo: {
                full_name: scenario === "fork" ? "other/fork" : "test/repo",
              },
            },
          },
        ],
      ];
      writeFileSync(
        join(bin, "gh"),
        '#!/bin/bash\nif [[ $MOCK_SCENARIO == lookup-failure ]]; then exit 1; fi\nif [[ $MOCK_SCENARIO == dirty-race ]]; then touch "$MOCK_WT/new-work"; fi\nprintf "%s" "$MOCK_PRS"\n',
        { mode: 0o755 },
      );
      let failed = false;
      try {
        execFileSync("bash", [script, "--apply"], {
          env: {
            ...process.env,
            BASH_ENV: "/dev/null",
            PATH: `${bin}:${process.env.PATH}`,
            DAYDAZE_MAIN: dir,
            GH_REPO: "test/repo",
            MOCK_SCENARIO: scenario,
            MOCK_WT: wt,
            MOCK_PRS: JSON.stringify(prs),
          },
          stdio: "pipe",
        });
      } catch {
        failed = true;
      }
      assert.equal(failed, scenario === "lookup-failure");
      assert.equal(existsSync(wt), scenario !== "closed");
      if (scenario !== "closed") assert.ok(git("rev-parse", "feat/example"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
