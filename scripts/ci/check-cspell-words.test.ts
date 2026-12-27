// Unit tests for validateCspellWords in scripts/ci/check-cspell-words.ts.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { validateCspellWords } from "./check-cspell-words.ts";

test("validateCspellWords passes on sorted unique words with trailing newline", () => {
  const content = "apple\nbanana\ncherry\n";
  const errors = validateCspellWords(content);
  assert.deepEqual(errors, []);
});

test("validateCspellWords ignores empty lines and comments", () => {
  const content = "# comment\napple\n\nbanana\n# another comment\ncherry\n";
  const errors = validateCspellWords(content);
  assert.deepEqual(errors, []);
});

test("validateCspellWords detects duplicates", () => {
  const content = "apple\nbanana\napple\ncherry\n";
  const errors = validateCspellWords(content);
  assert.ok(errors.some((e) => e.includes("Duplicate word 'apple'")));
});

test("validateCspellWords detects case-insensitive duplicates", () => {
  const content = "Apple\napple\n";
  const errors = validateCspellWords(content);
  assert.ok(errors.some((e) => e.toLowerCase().includes("duplicate")));
});

test("validateCspellWords detects unsorted entries", () => {
  const content = "banana\napple\n";
  const errors = validateCspellWords(content);
  assert.ok(
    errors.some(
      (e) =>
        e.includes("Unsorted words") ||
        e.includes("'apple' should appear before 'banana'"),
    ),
  );
});

test("validateCspellWords handles CRLF, whitespace trimming, and ASCII order", () => {
  assert.deepEqual(
    validateCspellWords("  Alpha  \r\n# note\r\nalpha2\r\n"),
    [],
  );
  assert.deepEqual(validateCspellWords("Banana\napple\n"), []);
  assert.deepEqual(validateCspellWords(""), []);
  const dup = validateCspellWords("apple\n  APPLE  \n");
  assert.equal(dup.length, 2);
  assert.match(
    dup[0] ?? "",
    /Duplicate word 'APPLE' at line 2 \(previously seen at line 1\)/,
  );
  assert.match(
    dup[1] ?? "",
    /Unsorted words: 'apple' must appear after 'APPLE'/,
  );
});

const CSPELL_SCRIPT = resolve("scripts/ci/check-cspell-words.ts");

function runCspellCli(args: string[]) {
  return spawnSync(
    process.execPath,
    ["--experimental-strip-types", CSPELL_SCRIPT, ...args],
    { encoding: "utf8" },
  );
}

test("CLI exits 0 for a valid word list file", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-cspell-"));
  try {
    const file = join(dir, "words.txt");
    writeFileSync(file, "# header\nalpha\nbeta\ngamma\n");
    const res = runCspellCli([file]);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /is correctly sorted with no duplicates\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI exits 1 and prints every error for an invalid word list file", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-cspell-"));
  try {
    const file = join(dir, "words.txt");
    writeFileSync(file, "cherry\napple\ncherry\n");
    const res = runCspellCli([file]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /failed validation \(2 error\(s\)\):/);
    assert.match(res.stderr, /Duplicate word 'cherry' at line 3/);
    assert.match(
      res.stderr,
      /Unsorted words: 'cherry' must appear after 'apple'/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
