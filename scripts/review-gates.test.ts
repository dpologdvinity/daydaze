// Both merge entry points must reject pending or unsuccessful Sourcery reviews.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

for (const file of [
  "../.github/workflows/automerge.yml",
  "../docs/agents/scripts/land.sh",
]) {
  test(`review gate in ${file}`, () => {
    const source = readFileSync(new URL(file, import.meta.url), "utf8").replace(
      /^ {10}/gm,
      "",
    );
    const fn = source.match(/reviews_ready\(\) \{[\s\S]*?^\}/m)?.[0];
    assert.ok(fn);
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
        const expected =
          ["completed:success", "completed:skipped"].includes(rabbit) &&
          sourcery === "completed:success";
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
