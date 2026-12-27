// Unit tests for the pure header detector in check-headers.ts.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { hasHeader, trackedCodeFiles } from "./check-headers.ts";

test("hasHeader accepts line and block comments", () => {
  assert.ok(hasHeader("// what this is\nconst a = 1;"));
  assert.ok(hasHeader("/* what this is */\nconst a = 1;"));
  assert.ok(hasHeader("/** doc */\nexport {};"));
});

test("hasHeader skips a shebang and BOM", () => {
  assert.ok(hasHeader("#!/usr/bin/env node\n// header\n"));
  assert.ok(hasHeader("﻿// header\n"));
});

test("hasHeader rejects code first and empty files", () => {
  assert.ok(!hasHeader("import x from 'y';\n// late comment"));
  assert.ok(!hasHeader("#!/usr/bin/env node\nconst a = 1;"));
  assert.ok(!hasHeader(""));
});

test("trackedCodeFiles includes top-level and nested files across watched directories", () => {
  const files = trackedCodeFiles();
  assert.ok(files.includes("scripts/ci/check-headers.ts"));
  assert.ok(files.includes("server/src/authLimits.ts"));
  assert.ok(files.includes("tests/city.spec.ts"));
});

test("hasHeader allows leading whitespace before a comment and rejects bare shebang", () => {
  assert.ok(hasHeader("  \n  // indented header\nconst x = 1;"));
  assert.ok(!hasHeader("#!/usr/bin/env node"));
  assert.ok(!hasHeader("   \n\t"));
});

const HEADERS_SCRIPT = resolve("scripts/ci/check-headers.ts");

function makeGitRepoWithFiles(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "check-headers-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  for (const [rel, body] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(join(abs, ".."), { recursive: true });
    writeFileSync(abs, body);
  }
  execFileSync("git", ["add", "."], { cwd: dir });
  return dir;
}

test("CLI exits 0 when all tracked code files have headers and skips .d.ts files", () => {
  const dir = makeGitRepoWithFiles({
    "src/ok.ts": "// ok header\nexport const x = 1;\n",
    "server/worker-configuration.d.ts": "declare const NO_HEADER: number;\n",
    "src/types.d.ts": "export type Foo = string;\n",
  });
  try {
    const res = spawnSync(
      process.execPath,
      ["--experimental-strip-types", HEADERS_SCRIPT],
      { cwd: dir, encoding: "utf8" },
    );
    assert.equal(res.status, 0);
    assert.match(res.stdout, /All code files have a header comment\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI exits 1 and lists tracked files missing a header comment", () => {
  const dir = makeGitRepoWithFiles({
    "src/ok.ts": "// ok header\nexport const x = 1;\n",
    "src/missing.ts": "export const y = 2;\n",
  });
  try {
    const res = spawnSync(
      process.execPath,
      ["--experimental-strip-types", HEADERS_SCRIPT],
      { cwd: dir, encoding: "utf8" },
    );
    assert.equal(res.status, 1);
    assert.match(res.stderr, /Missing header comment in 1 file\(s\):/);
    assert.match(res.stderr, /src\/missing\.ts/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
