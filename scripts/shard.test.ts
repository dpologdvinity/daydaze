// Tests for round-robin Playwright browser test sharding (scripts/shard.ts).
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { WALK_INS } from "../src/game/city/walkIns.ts";
import {
  computeShardGrep,
  extractTestTitles,
  readTestDurations,
} from "./shard.ts";

test("extractTestTitles reads test titles in definition order", () => {
  const titles = extractTestTitles("tests/dream-city.spec.ts");
  assert.deepEqual(titles, [
    "real city: facades build across distinct streets",
    "real city: the Velvet Room's room stands inside its storefront",
    "real city: downtown spawn renders within the low-tier budget",
    "real city: Nightlife Row renders within the low-tier budget",
    "real city: beach renders within the low-tier budget",
    "real city: park gate renders within the low-tier budget",
    ...WALK_INS.map(
      ({ venue }) =>
        `real city: ${venue}'s room mounts at its doorway and costs a bounded frame`,
    ),
  ]);
});

/** Runs extractTestTitles over `source` written to a throwaway spec file. */
function titlesOf(source: string): string[] {
  const dir = mkdtempSync(join(tmpdir(), "shard-"));
  const file = join(dir, "case.spec.ts");
  writeFileSync(file, source);
  try {
    return extractTestTitles(file);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("extractTestTitles reads backtick titles without substitutions", () => {
  assert.deepEqual(titlesOf("test(`plain backtick`, () => {});\n"), [
    "plain backtick",
  ]);
});

test("extractTestTitles expands literal for-of loops", () => {
  const source = [
    'for (const r of ["a", "b"] as const) test(`${r} loads`, () => {});',
    'for (const [k, v] of [["x", "1"], ["y", "2"]]) test(`${k}=${v}`, () => {});',
  ].join("\n");
  assert.deepEqual(titlesOf(source), ["a loads", "b loads", "x=1", "y=2"]);
});

test("extractTestTitles throws on a template span it cannot read", () => {
  const source =
    'for (const r of ["a"]) test(`${r.toUpperCase()} loads`, () => {});';
  assert.throws(
    () => titlesOf(source),
    /case\.spec\.ts:1: .*r\.toUpperCase\(\)/,
  );
});

test("extractTestTitles throws on a loop variable it cannot bind", () => {
  const source = "for (const r of ROOMS) test(`${r} loads`, () => {});";
  assert.throws(() => titlesOf(source), /case\.spec\.ts:1: .*\br\b/);
});

test("extractTestTitles throws on a title from a loop it cannot expand", () => {
  const source = 'for (const r of ["a", B]) test(`${r} loads`, () => {});';
  assert.throws(() => titlesOf(source), /case\.spec\.ts:1: .*\br\b/);
});

test("extractTestTitles ignores non-literal loops without test titles", () => {
  const source = [
    'test("checks both", async () => {',
    "  for (const group of [eyes, lips]) await group.click();",
    "});",
  ].join("\n");
  assert.deepEqual(titlesOf(source), ["checks both"]);
});

test("extractTestTitles reads titled test.skip/only/fixme/fail calls", () => {
  const source = [
    'test.skip("skipped", () => {});',
    'test.only("only", async () => {});',
    'test.fixme("fixme", { tag: "@slow" }, async () => {});',
    'for (const r of ["a"]) test.fail(`${r} fails`, () => {});',
    'test("body", async () => { test.skip(isMobile, "not on mobile"); });',
    'test.describe("group", () => {});',
  ].join("\n");
  assert.deepEqual(titlesOf(source), [
    "skipped",
    "only",
    "fixme",
    "a fails",
    "body",
  ]);
});

test("extractTestTitles doesn't let an unexpanded loop variable see an outer one", () => {
  const source = [
    'for (const room of ["a"]) {',
    "  for (const room of ROOMS) test(`${room} x`, () => {});",
    "}",
  ].join("\n");
  assert.throws(() => titlesOf(source), /case\.spec\.ts:2: .*\broom\b/);
});

test("extractTestTitles doesn't let a non-string tuple value see an outer one", () => {
  const source = [
    'for (const room of ["a"]) {',
    "  for (const [room] of [[ROOM]]) test(`${room} x`, () => {});",
    "}",
  ].join("\n");
  assert.throws(() => titlesOf(source), /case\.spec\.ts:2: .*\broom\b/);
});

test("extractTestTitles doesn't let object or nested bindings see an outer one", () => {
  for (const inner of [
    "for (const { room } of ROOMS)",
    'for (const [[room]] of [[["b"]]])',
  ]) {
    const source = [
      'for (const room of ["a"]) {',
      `  ${inner} test(\`\${room} x\`, () => {});`,
      "}",
    ].join("\n");
    assert.throws(
      () => titlesOf(source),
      /case\.spec\.ts:2: .*\broom\b/,
      inner,
    );
  }
});

test("computeShardGrep throws on duplicate titles", () => {
  assert.throws(
    () => computeShardGrep(["same", "other", "same"], 1, 2),
    /same/,
  );
});

test("computeShardGrep throws when one title ends another", () => {
  assert.throws(
    () => computeShardGrep(["door open", "open"], 1, 2),
    /"open".*"door open"/,
  );
});

test("computeShardGrep distributes tests modulo shard index", () => {
  const titles = ["test A", "test B", "test C", "test D", "test E"];
  const r1 = computeShardGrep(titles, 1, 4);
  const r2 = computeShardGrep(titles, 2, 4);
  const r3 = computeShardGrep(titles, 3, 4);
  const r4 = computeShardGrep(titles, 4, 4);

  assert.equal(r1.test("chromium client.spec.ts test A"), true);
  assert.equal(r1.test("chromium client.spec.ts test E"), true);
  assert.equal(r1.test("chromium client.spec.ts test B"), false);

  assert.equal(r2.test("chromium client.spec.ts test B"), true);
  assert.equal(r2.test("chromium client.spec.ts test A"), false);

  assert.equal(r3.test("chromium client.spec.ts test C"), true);
  assert.equal(r4.test("chromium client.spec.ts test D"), true);
});

test("computeShardGrep filters with baseGrep when supplied", () => {
  const titles = ["alpha", "beta", "gamma", "delta"];
  // baseGrep matches only alpha and delta
  const baseGrep = "alpha|delta";
  const r1 = computeShardGrep(titles, 1, 2, baseGrep);
  const r2 = computeShardGrep(titles, 2, 2, baseGrep);

  assert.equal(r1.test("chromium client.spec.ts alpha"), true);
  assert.equal(r1.test("chromium client.spec.ts delta"), false);
  assert.equal(r2.test("chromium client.spec.ts delta"), true);
  assert.equal(r2.test("chromium client.spec.ts alpha"), false);
});

test("computeShardGrep returns non-matching regex when shard has no tests", () => {
  const titles = ["only-one"];
  const r2 = computeShardGrep(titles, 2, 4);
  assert.equal(r2.test("only-one"), false);
  assert.equal(r2.test("anything"), false);
});

test("computeShardGrep escapes special regex characters in titles", () => {
  const titles = ["door (open)? [100%]", "normal"];
  const r1 = computeShardGrep(titles, 1, 1);
  assert.equal(r1.test("chromium client.spec.ts door (open)? [100%]"), true);
  assert.equal(r1.test("chromium client.spec.ts door open 100%"), false);
});

/** Recursively collects spec ids from a `playwright test --list --reporter=json` suite tree. */
function collectSpecIds(suite: unknown, out: string[]): void {
  if (typeof suite !== "object" || suite === null) return;
  const specs: unknown[] =
    "specs" in suite && Array.isArray(suite.specs) ? suite.specs : [];
  for (const spec of specs) {
    if (typeof spec === "object" && spec !== null && "id" in spec) {
      out.push(String(spec.id));
    }
  }
  const suites: unknown[] =
    "suites" in suite && Array.isArray(suite.suites) ? suite.suites : [];
  for (const child of suites) collectSpecIds(child, out);
}

/** Lists the spec ids one shard selects (every test when `shard` is 0), through the real config and Playwright's public CLI. */
async function listShard(
  shard: number,
  total: number,
  testMapDir = "",
): Promise<string[]> {
  const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [cli, "test", "--list", "--reporter=json"],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      // Keep the child's spec imports out of this run's coverage report.
      env: {
        ...process.env,
        SHARD: shard === 0 ? "" : String(shard),
        TOTAL_SHARDS: String(total),
        PW_GREP: "",
        TEST_MAP_DIR: testMapDir,
        NODE_V8_COVERAGE: "",
      },
    },
  );
  const report: unknown = JSON.parse(stdout);
  const ids: string[] = [];
  collectSpecIds(report, ids);
  return ids;
}

test("every Playwright test is selected by exactly one shard", async () => {
  const total = 4;
  const titles = [
    ...extractTestTitles("tests/client.spec.ts"),
    ...extractTestTitles("tests/dream-city.spec.ts"),
  ];
  // Shard 0 is the unfiltered listing: the extractor-independent truth.
  const [everyTest = [], ...shards] = await Promise.all(
    Array.from({ length: total + 1 }, (_, i) => listShard(i, total)),
  );
  assert.equal(everyTest.length, titles.length, "extractor missed a test");

  shards.forEach((ids, i) => {
    const expected =
      Math.floor(titles.length / total) + (i < titles.length % total ? 1 : 0);
    assert.equal(ids.length, expected, `shard ${i + 1} test count`);
  });
  const all = shards.flat();
  assert.equal(new Set(all).size, all.length, "a test ran in two shards");
  assert.deepEqual(all.sort(), everyTest.sort(), "a test ran in no shard");
});

test("readTestDurations reads max positive durationMs per title", () => {
  const dir = mkdtempSync(join(tmpdir(), "shard-map-"));
  try {
    writeFileSync(
      join(dir, "1-0.jsonl"),
      [
        JSON.stringify({ title: "alpha", files: [], durationMs: 1200 }),
        JSON.stringify({ title: "alpha", files: [], durationMs: 3500 }),
        JSON.stringify({ title: "beta", files: [] }),
        JSON.stringify({ title: "gamma", files: [], durationMs: 0 }),
        JSON.stringify({ title: "delta", files: [], durationMs: -5 }),
        "not json",
      ].join("\n"),
    );
    const durations = readTestDurations(dir);
    assert.equal(durations.get("alpha"), 3500);
    assert.equal(durations.has("beta"), false);
    assert.equal(durations.has("gamma"), false);
    assert.equal(durations.has("delta"), false);
    assert.equal(readTestDurations(join(dir, "missing")).size, 0);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("computeShardGrep bin-packs heavy tests across shards when durations are given", () => {
  // Round-robin would put both 100s tests ("heavy 1", "heavy 2") on shard 1.
  const titles = ["heavy 1", "light 1", "heavy 2", "light 2"];
  const durations = new Map([
    ["heavy 1", 100_000],
    ["light 1", 10_000],
    ["heavy 2", 100_000],
    ["light 2", 10_000],
  ]);
  const r1 = computeShardGrep(titles, 1, 2, undefined, durations);
  const r2 = computeShardGrep(titles, 2, 2, undefined, durations);

  assert.equal(r1.test("chromium client.spec.ts heavy 1"), true);
  assert.equal(r1.test("chromium client.spec.ts heavy 2"), false);
  assert.equal(r2.test("chromium client.spec.ts heavy 2"), true);
  assert.equal(r2.test("chromium client.spec.ts heavy 1"), false);
});

test("computeShardGrep spreads unknown tests using median duration", () => {
  const titles = ["known 1", "known 2", "known 3", "new 1", "new 2"];
  const durations = new Map([
    ["known 1", 20_000],
    ["known 2", 20_000],
    ["known 3", 20_000],
  ]);
  const r1 = computeShardGrep(titles, 1, 2, undefined, durations);
  const r2 = computeShardGrep(titles, 2, 2, undefined, durations);
  const shard1 = titles.filter((t) => r1.test(`chromium client.spec.ts ${t}`));
  const shard2 = titles.filter((t) => r2.test(`chromium client.spec.ts ${t}`));
  assert.equal(
    shard1.some((t) => t.startsWith("new")),
    true,
  );
  assert.equal(
    shard2.some((t) => t.startsWith("new")),
    true,
  );
});

test("every Playwright test is selected by exactly one shard with TEST_MAP_DIR", async () => {
  const total = 4;
  const titles = [
    ...extractTestTitles("tests/client.spec.ts"),
    ...extractTestTitles("tests/dream-city.spec.ts"),
  ];
  const dir = mkdtempSync(join(tmpdir(), "shard-pw-map-"));
  try {
    const lines = titles.map((title, i) =>
      JSON.stringify({ title, files: [], durationMs: ((i % 7) + 1) * 10_000 }),
    );
    writeFileSync(join(dir, "1-0.jsonl"), `${lines.join("\n")}\n`);
    const [everyTest = [], ...shards] = await Promise.all([
      listShard(0, total, dir),
      ...Array.from({ length: total }, (_, i) => listShard(i + 1, total, dir)),
    ]);
    const all = shards.flat();
    assert.equal(new Set(all).size, all.length, "a test ran in two shards");
    assert.deepEqual(all.sort(), everyTest.sort(), "a test ran in no shard");
  } finally {
    rmSync(dir, { recursive: true });
  }
});
