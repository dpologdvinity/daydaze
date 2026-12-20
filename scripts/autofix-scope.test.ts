// Exercise the workflow's scope detector with changed and deleted config paths.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const workflow = readFileSync(
  new URL("../.github/workflows/autofix.yml", import.meta.url),
  "utf8",
);
const script = workflow
  .split("        run: |\n")[1]
  ?.split("      - uses:")[0]
  ?.replace(/^ {10}/gm, "");
assert.ok(script);
for (const [path, outputs] of [
  ["src/example.jsx", ["js=true", "prettier=true"]],
  ["art/README.md", ["md=true"]],
  ["eslint.config.mjs", ["js_all=true"]],
  ["src/.prettierrc.json", ["prettier_all=true"]],
  ["package.json", ["prettier_all=true"]],
  ["pyproject.toml", ["py=true"]],
] as const) {
  test(`autofix scope includes ${path}`, () => {
    const dir = mkdtempSync(join(tmpdir(), "autofix-scope-"));
    try {
      // Deleted paths must participate in detection; fail if diff excludes them.
      writeFileSync(
        join(dir, "git"),
        '#!/bin/bash\nif [[ $1 == diff ]]; then\n  [[ "$*" != *--diff-filter* && "$*" == *--no-renames* ]] || exit 1\n  printf "%s\\0" "$SCOPE_PATH"\nfi\n',
        { mode: 0o755 },
      );
      const output = join(dir, "output");
      writeFileSync(output, "");
      execFileSync("bash", ["-euo", "pipefail", "-c", script], {
        env: {
          ...process.env,
          BASH_ENV: "/dev/null",
          PATH: `${dir}:${process.env.PATH}`,
          SCOPE_PATH: path,
          GITHUB_OUTPUT: output,
        },
      });
      const result = readFileSync(output, "utf8").split("\n");
      for (const expected of outputs)
        assert.ok(result.includes(expected), `${path}: missing ${expected}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
