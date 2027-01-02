// A child Node test run exercises the production TSX hook and native coverage
// reporter end to end. This verifies source line mapping for actual rendered
// JSX and genuinely missed code, rather than counting transformed JS lines.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import pkg from "../../package.json" with { type: "json" };

const FIXTURE = "scripts/ci/fixtures/tsx-coverage.tsx";
const PLAIN_FIXTURE = "scripts/ci/fixtures/tsx-coverage-plain.tsx";
const LOADER = "scripts/register-tsx.mjs";

test("the coverage command enables native source-map remapping", () => {
  assert.ok(
    pkg.scripts["test:coverage"].split(/\s+/).includes("--enable-source-maps"),
  );
});

test("native TSX coverage identifies rendered JSX and missed branches at their source lines", (t) => {
  // Collect the fixture's intentionally partial coverage in its own report,
  // separate from the parent suite's coverage of production modules.
  const coverageDir = mkdtempSync(join(tmpdir(), "tsx-coverage-"));
  t.after(() => rmSync(coverageDir, { recursive: true, force: true }));
  const { NODE_TEST_CONTEXT: _ctx, ...env } = process.env;
  const child = spawnSync(
    process.execPath,
    [
      "--enable-source-maps",
      "--experimental-strip-types",
      "--import",
      resolve(LOADER),
      "--test",
      "--experimental-test-isolation=none",
      "--experimental-test-coverage",
      `--test-coverage-include=${FIXTURE}`,
      `--test-coverage-include=${PLAIN_FIXTURE}`,
      "--test-reporter=lcov",
      resolve(FIXTURE),
    ],
    {
      encoding: "utf8",
      env: { ...env, NODE_V8_COVERAGE: coverageDir },
      timeout: 30_000,
    },
  );
  assert.equal(
    child.status,
    0,
    `${child.error?.message ?? ""}\n${child.stderr}\n${child.stdout}`,
  );
  const source = readFileSync(FIXTURE, "utf8").split("\n");
  function sourceLine(fragment: string): number {
    const index = source.findIndex((line) => line.includes(fragment));
    assert.ok(index >= 0, `fixture has a line containing ${fragment}`);
    return index + 1;
  }
  const records = child.stdout.split(/^end_of_record$/m);
  const recordFor = (path: string) => {
    const record = records.find((part) =>
      part.split("\n").includes(`SF:${path}`),
    );
    assert.ok(record, `no coverage record for ${path}`);
    return record;
  };
  const report = recordFor(FIXTURE);
  // A TSX module without JSX also passes through the hook, and its normal
  // non-synthetic source map still points to the executed return statement.
  const plain = recordFor(PLAIN_FIXTURE);
  assert.match(plain, /^DA:4,[1-9]\d*$/m);
  // The comment belongs to an erased type-only import. The map must not
  // mistake this module prologue for unexecuted JSX.
  const header = sourceLine("// Deliberately partly covered React fixture");
  assert.doesNotMatch(report, new RegExp(`^DA:${header},0$`, "m"));
  const lineCount = (fragment: string): number => {
    const line = sourceLine(fragment);
    const record = new RegExp(`^DA:${line},(\\d+)$`, "m").exec(report);
    assert.ok(record, `no coverage record for ${fragment} at line ${line}`);
    return Number(record[1]);
  };
  assert.ok(
    lineCount("<span>Late rendered JSX</span>") > 0,
    "rendered late JSX is covered",
  );
  assert.equal(
    lineCount("<p>Unrendered alternative</p>"),
    0,
    "unrendered branch is uncovered",
  );
  assert.equal(
    lineCount("const message ="),
    0,
    "uncalled callback is uncovered",
  );
  assert.match(
    report,
    new RegExp(`^BRDA:${sourceLine("if (alternative)")},\\d+,\\d+,0$`, "m"),
  );
  assert.match(report, /^FNDA:0,onClick$/m);
});
