// Tests for scripts/ci/check-coverage.ts: lcov parsing, per-directory totals and
// the minimum check, using small hand-written lcov reports.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
  checkMinimums,
  parseLcov,
  percent,
  totalsFor,
} from "./check-coverage.ts";

const LCOV = `TN:
SF:src/game/a.ts
FNF:4
FNH:3
LF:10
LH:9
BRF:6
BRH:3
end_of_record
SF:src/game/b.ts
FNF:2
FNH:2
LF:10
LH:10
BRF:0
BRH:0
end_of_record
SF:src/net/c.ts
FNF:1
FNH:0
LF:4
LH:2
BRF:2
BRH:2
end_of_record
`;

test("parseLcov reads the hit and found counts for each file", () => {
  const files = parseLcov(LCOV);
  assert.deepEqual(
    [...files.keys()],
    ["src/game/a.ts", "src/game/b.ts", "src/net/c.ts"],
  );
  assert.deepEqual(files.get("src/game/a.ts"), {
    lines: { hit: 9, found: 10 },
    branches: { hit: 3, found: 6 },
    functions: { hit: 3, found: 4 },
  });
});

test("totalsFor sums only the files under the directory prefix", () => {
  const total = totalsFor(parseLcov(LCOV), "src/game/");
  assert.deepEqual(total, {
    lines: { hit: 19, found: 20 },
    branches: { hit: 3, found: 6 },
    functions: { hit: 5, found: 6 },
  });
  assert.equal(totalsFor(parseLcov(LCOV), "src/missing/"), undefined);
});

test("percent treats an empty metric as fully covered", () => {
  assert.equal(percent(0, 0), 100);
  assert.equal(percent(1, 4), 25);
});

test("checkMinimums passes when every directory meets its floors", () => {
  const files = parseLcov(LCOV);
  assert.deepEqual(
    checkMinimums(files, {
      "src/game/": { lines: 95, branches: 50, functions: 80 },
      "src/net/": { lines: 50, branches: 100, functions: 0 },
    }),
    [],
  );
});

test("checkMinimums reports a directory that falls below a floor", () => {
  const failures = checkMinimums(parseLcov(LCOV), {
    "src/game/": { lines: 96, branches: 51, functions: 80 },
  });
  assert.deepEqual(failures, [
    "src/game/ lines 95.00% is below the 96% minimum",
    "src/game/ branches 50.00% is below the 51% minimum",
  ]);
});

test("checkMinimums fails a directory with no files in the report", () => {
  assert.deepEqual(
    checkMinimums(parseLcov(LCOV), {
      "src/gone/": { lines: 0, branches: 0, functions: 0 },
    }),
    ["src/gone/: no files in the coverage report"],
  );
});

test("parseLcov ignores records before SF and unrecognized lines, and trims paths", () => {
  const files = parseLcov(
    [
      "LF:99",
      "SF:  src/game/trimmed.ts  ",
      "DA:1,1",
      "BRDA:1,0,0,1",
      "FN:1,fn",
      "LF:5",
      "LH:5",
      "end_of_record",
    ].join("\n"),
  );
  assert.deepEqual([...files.keys()], ["src/game/trimmed.ts"]);
  assert.deepEqual(files.get("src/game/trimmed.ts"), {
    lines: { hit: 5, found: 5 },
    branches: { hit: 0, found: 0 },
    functions: { hit: 0, found: 0 },
  });
});

test("checkMinimums accepts totals exactly at the floor", () => {
  const files = parseLcov(LCOV);
  assert.deepEqual(
    checkMinimums(files, {
      "src/game/": { lines: 95, branches: 50, functions: percent(5, 6) },
    }),
    [],
  );
});

const COVERAGE_SCRIPT = resolve("scripts/ci/check-coverage.ts");

function runCoverageCli(args: string[]) {
  return spawnSync(
    process.execPath,
    ["--experimental-strip-types", COVERAGE_SCRIPT, ...args],
    { encoding: "utf8" },
  );
}

test("CLI passes when lcov meets MINIMUMS for src/game/ and src/net/", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-coverage-"));
  try {
    const lcov = join(dir, "lcov.info");
    writeFileSync(
      lcov,
      [
        "SF:src/game/a.ts",
        "LF:100",
        "LH:100",
        "BRF:100",
        "BRH:96",
        "FNF:100",
        "FNH:99",
        "end_of_record",
        "SF:src/net/b.ts",
        "LF:100",
        "LH:98",
        "BRF:100",
        "BRH:94",
        "FNF:100",
        "FNH:91",
        "end_of_record",
      ].join("\n"),
    );
    const res = runCoverageCli([lcov]);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /src\/game\/ lines 100\.00%/);
    assert.match(res.stdout, /src\/net\/ lines 98\.00%/);
    assert.match(res.stdout, /Coverage meets the per-directory minimums\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI fails when a directory falls below a floor or is missing from lcov", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-coverage-"));
  try {
    const lcov = join(dir, "lcov.info");
    writeFileSync(
      lcov,
      [
        "SF:src/game/a.ts",
        "LF:100",
        "LH:90",
        "BRF:10",
        "BRH:10",
        "FNF:10",
        "FNH:10",
        "end_of_record",
      ].join("\n"),
    );
    const res = runCoverageCli([lcov]);
    assert.equal(res.status, 1);
    assert.match(res.stdout, /src\/game\/ lines 90\.00%/);
    assert.doesNotMatch(res.stdout, /src\/net\//);
    assert.match(res.stderr, /Coverage below the minimums:/);
    assert.match(res.stderr, /src\/game\/ lines 90\.00% is below the 99%/);
    assert.match(res.stderr, /src\/net\/: no files in the coverage report/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI fails with a readable error when the lcov file cannot be read", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-coverage-"));
  try {
    const missing = join(dir, "missing.info");
    const res = runCoverageCli([missing]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /Cannot read .*missing\.info/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
