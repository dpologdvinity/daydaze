// Integration test for the behavior-fingerprint pre-check in the
// select-tests CLI: a throwaway git repo with a fake test map, BASE_REV set to
// its first commit, and the changed files piped on stdin.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { behaviorChangedSince } from "./select-tests.ts";

const CLI = resolve(import.meta.dirname, "select-tests.ts");
const CODE = "export const speed = 5;\n";
let repo = "";

/** Runs git in the throwaway repo. */
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: repo, stdio: "ignore" });

/** Runs the CLI in the repo with `files` on stdin; returns stdout and stderr. */
function run(
  files: string[],
  env: Record<string, string> = { BASE_REV: "HEAD" },
) {
  const r = spawnSync(
    process.execPath,
    ["--experimental-strip-types", CLI, "map"],
    {
      cwd: repo,
      input: files.join("\n"),
      encoding: "utf8",
      env: { ...process.env, ...env },
    },
  );
  return { out: r.stdout.trim(), err: r.stderr };
}

describe("select-tests behavior fingerprint", () => {
  before(() => {
    repo = mkdtempSync(join(tmpdir(), "fingerprint-"));
    for (const d of ["src/game", "e2e", "map"])
      mkdirSync(join(repo, d), { recursive: true });
    writeFileSync(join(repo, "src/game/speed.ts"), CODE);
    writeFileSync(join(repo, "e2e/helper.ts"), CODE);
    writeFileSync(
      join(repo, "map/a.jsonl"),
      `${JSON.stringify({ title: "walks fast", files: ["src/game/speed.ts"] })}\n` +
        `${JSON.stringify({ title: "other test one", files: ["src/other.ts"] })}\n` +
        `${JSON.stringify({ title: "other test two", files: ["src/other.ts"] })}\n`,
    );
    git("init", "-q");
    git("add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base");
  });
  after(() => rmSync(repo, { recursive: true, force: true }));

  test("a comment-only change selects nothing, even under e2e/", () => {
    writeFileSync(join(repo, "src/game/speed.ts"), `// note\n${CODE}`);
    writeFileSync(join(repo, "e2e/helper.ts"), `${CODE}/* more */\n`);
    const r = run(["src/game/speed.ts", "e2e/helper.ts"]);
    assert.equal(r.out, "none");
    assert.match(
      r.err,
      /behavior unchanged, ignored: src\/game\/speed.ts, e2e\/helper.ts/,
    );
  });

  test("a code change still selects its tests", () => {
    writeFileSync(join(repo, "src/game/speed.ts"), CODE.replace("5", "6"));
    assert.equal(run(["src/game/speed.ts"]).out, "walks fast");
  });

  test("a real e2e change still forces the full suite", () => {
    writeFileSync(join(repo, "e2e/helper.ts"), CODE.replace("5", "9"));
    assert.equal(run(["e2e/helper.ts"]).out, "all");
  });

  test("without BASE_REV nothing is dropped", () => {
    writeFileSync(join(repo, "src/game/speed.ts"), `// note\n${CODE}`);
    assert.equal(
      run(["src/game/speed.ts"], { BASE_REV: "" }).out,
      "walks fast",
    );
  });

  test("behaviorChangedSince reads base from git and head from disk", async () => {
    const cwd = process.cwd();
    process.chdir(repo);
    try {
      writeFileSync(join(repo, "src/game/speed.ts"), `// note\n${CODE}`);
      assert.deepEqual(
        await behaviorChangedSince(
          ["src/game/speed.ts", "src/game/new.ts"],
          "HEAD",
        ),
        ["src/game/new.ts"], // not in HEAD, not on disk: unreadable, kept
      );
      assert.deepEqual(await behaviorChangedSince(["src/x.ts"], undefined), [
        "src/x.ts",
      ]);
    } finally {
      process.chdir(cwd);
    }
  });

  test("an unreadable base revision keeps every file", async () => {
    assert.deepEqual(
      await behaviorChangedSince(["a.ts", " ", "b.ts "], "no-such-rev"),
      ["a.ts", "b.ts"],
    );
  });
});
