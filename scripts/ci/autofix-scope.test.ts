// Exercise actual Git path selection and Markdown tool arguments in autofix.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const workflow = readFileSync(
  new URL("../../.github/workflows/autofix.yml", import.meta.url),
  "utf8",
);
const script = workflow
  .split("        run: |\n")[1]
  ?.split("      - uses:")[0]
  ?.replace(/^ {10}/gm, "");
const markdown = workflow
  .split("      - name: Markdownlint fixes\n")[1]
  ?.split("        run: |\n")[1]
  ?.split("      # Python")[0]
  ?.replace(/^ {10}/gm, "");
assert.ok(script);
assert.ok(markdown);

for (const [path, change, outputs] of [
  ["src/example.jsx", "edit", ["js=true", "prettier=true"]],
  ["art/README.md", "edit", ["md=true"]],
  ["eslint.config.mjs", "delete", ["js_all=true"]],
  ["src/.prettierrc.json", "delete", ["prettier_all=true"]],
  ["package.json", "delete", ["prettier_all=true"]],
  ["pyproject.toml", "delete", ["py=true"]],
  ["eslint.config.mjs", "rename", ["js_all=true"]],
] as const) {
  test(`autofix scope: ${change} ${path}`, () => {
    const dir = mkdtempSync(join(tmpdir(), "autofix-scope-"));
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
        cwd: dir,
        stdio: "pipe",
      });
    try {
      git("init", "-b", "main");
      git("config", "user.name", "Test");
      git("config", "user.email", "test@example.com");
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), "original\n");
      git("add", ".");
      git("commit", "-m", "baseline");
      if (change === "delete") rmSync(join(dir, path));
      else if (change === "rename")
        renameSync(join(dir, path), join(dir, "ordinary-file.txt"));
      else writeFileSync(join(dir, path), "updated\n");
      git("add", "-A");
      git("commit", "-m", "change");
      const output = join(dir, "output");
      writeFileSync(output, "");
      const env = {
        ...process.env,
        BASH_ENV: "/dev/null",
        GITHUB_OUTPUT: output,
      };
      execFileSync("bash", ["-euo", "pipefail", "-c", script], {
        cwd: dir,
        env,
      });
      const result = readFileSync(output, "utf8").split("\n");
      for (const expected of outputs)
        assert.ok(result.includes(expected), `${path}: missing ${expected}`);
      if (path === "art/README.md") {
        const bin = join(dir, "bin");
        mkdirSync(bin);
        const args = join(dir, "tool-args");
        writeFileSync(
          join(bin, "npx"),
          '#!/bin/sh\nprintf "%s\\0" "$@" >> "$MOCK_ARGS"\n',
          { mode: 0o755 },
        );
        execFileSync("bash", ["-euo", "pipefail", "-c", markdown], {
          cwd: dir,
          env: {
            ...env,
            PATH: `${bin}:${process.env.PATH}`,
            MD_ALL: "false",
            MOCK_ARGS: args,
          },
        });
        assert.ok(
          readFileSync(args, "utf8").split("\0").includes("art/README.md"),
          "Markdown outside docs/ must reach markdownlint",
        );
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
