// The Claude PreToolUse hook docs/agents/scripts/gh-watch-guard.sh must block
// `gh pr checks --watch` and `gh run watch` unless they poll at most once a
// minute: their defaults (10 s and 3 s) drain the shared 5000-an-hour API limit.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const guard = fileURLToPath(
  new URL("../../docs/agents/scripts/gh-watch-guard.sh", import.meta.url),
);

/** Runs the hook on a Bash tool call and returns its exit status. */
function status(command: string | undefined): number | null {
  const input = JSON.stringify({
    tool_name: "Bash",
    tool_input: command === undefined ? {} : { command },
  });
  return spawnSync("bash", [guard], { input, encoding: "utf8" }).status;
}

const cases: [string | undefined, number][] = [
  ["echo hi", 0],
  [undefined, 0],
  ["gh pr checks 5", 0],
  ["gh pr checks 5 --json name", 0],
  ["gh pr checks 5 --watch", 2],
  ["gh pr checks 5 --watch --fail-fast", 2],
  ["gh pr checks 5 --watch --interval 10", 2],
  ["gh pr checks 5 --watch --interval 60", 0],
  ["gh pr checks 5 --watch -i 180", 0],
  ["timeout 600 gh pr checks 5 --watch --interval=120", 0],
  ["gh run watch 123", 2],
  ["gh run watch 123 --interval 59 --exit-status", 2],
  ["gh run watch 123 --interval=90 --exit-status", 0],
  ["ls && gh run watch 1 -i 5; echo done", 2],
  ["gh pr checks 5 --watch -i 60 && gh run watch 1", 2],
  ["nice -n 19 gh pr checks 5 --watch", 2],
  ["id=$(gh run watch 1)", 2],
  ["GH_REPO=o/r gh run watch 1", 2],
  ["gh -R o/r pr checks 5 --watch", 2],
  ["gh --repo o/r run watch 1 -i 90", 0],
  ["gh pr checks 5 --watch -i60", 0],
  ["gh pr checks 5 --watch \\\n  --interval 120", 0],
  // Mentions in text are not commands.
  ['git commit -m "docs: stop using gh run watch in land"', 0],
  ['grep -rn "gh pr checks 5 --watch " docs', 0],
  ["cat <<'EOF' > /tmp/body.md\nSee the gh run watch notes.\nEOF", 0],
];

for (const [command, expected] of cases) {
  test(`gh-watch-guard: ${command ?? "(no command)"}`, () => {
    assert.equal(status(command), expected);
  });
}
