// Both merge entry points must reject pending or failed Sourcery reviews and
// accept a skipped one (its review limit, #1012),
// and automerge.yml must arm with LANDER_TOKEN before GITHUB_TOKEN (#987).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

for (const file of ["../docs/agents/scripts/land.sh"]) {
  test(`review gate in ${file}`, () => {
    const source = readFileSync(new URL(file, import.meta.url), "utf8").replace(
      /^ {10}/gm,
      "",
    );
    const fn = source.match(/reviews_ready\(\) \{[\s\S]*?^\}/m)?.[0];
    assert.ok(fn);
    const done = ["completed:success", "completed:skipped"];
    for (const rabbit of [
      "completed:success",
      "completed:skipped",
      "in_progress:missing",
      "completed:failure",
    ]) {
      for (const sourcery of [
        "completed:success",
        "completed:skipped",
        "completed:failure",
        "completed:cancelled",
        "missing",
        "in_progress:missing",
      ]) {
        const expected = done.includes(rabbit) && done.includes(sourcery);
        const result = execFileSync(
          "bash",
          [
            "-c",
            `${fn}\nif reviews_ready "$1" "$2"; then echo yes; else echo no; fi`,
            "gate",
            rabbit,
            sourcery,
          ],
          { env: { ...process.env, BASH_ENV: "/dev/null" }, encoding: "utf8" },
        ).trim();
        assert.equal(
          result,
          expected ? "yes" : "no",
          `${rabbit} / ${sourcery}`,
        );
      }
    }
    assert.doesNotMatch(source, /enabling anyway/);
  });
}

// GitHub merges as whoever armed auto-merge, and a GITHUB_TOKEN merge starts no
// push runs on main, so LANDER_TOKEN must be tried first. A stub `gh` records
// the token of each call and fails for tokens starting with "bad".
test("automerge.yml arms with LANDER_TOKEN, then GITHUB_TOKEN", () => {
  const source = readFileSync(
    new URL("../.github/workflows/automerge.yml", import.meta.url),
    "utf8",
  ).replace(/^ {10}/gm, "");
  const fn = source.match(/arm_reviewed\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(fn);
  const warning = "::warning::Armed auto-merge for #42 with GITHUB_TOKEN";
  for (const [lander, app, calls, rc, warns] of [
    ["lander", "app", "lander", 0, false],
    ["bad-lander", "app", "bad-lander app", 0, true],
    ["", "app", "app", 0, true],
    ["bad-lander", "bad-app", "bad-lander bad-app", 1, false],
  ] as const) {
    const out: string = execFileSync(
      "bash",
      [
        "-c",
        `${fn}
calls=()
gh() { [[ $* == "pr merge --repo owner/repo --auto --merge --match-head-commit abc 42" ]] || return 2; calls+=("$GH_TOKEN"); [[ $GH_TOKEN != bad* ]]; }
arm_reviewed 42 abc; echo "rc=$? calls=\${calls[*]}"`,
      ],
      {
        env: {
          ...process.env,
          BASH_ENV: "/dev/null",
          GH_TOKEN: app,
          LANDER_TOKEN: lander,
          REPO: "owner/repo",
        },
        encoding: "utf8",
      },
    );
    assert.match(out, new RegExp(`rc=${rc} calls=${calls}\n$`), lander);
    assert.equal(out.includes(warning), warns, lander);
  }
});
