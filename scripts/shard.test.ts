// Tests for Playwright browser test sharding (scripts/shard.ts): title
// extraction, round-robin and duration-balanced splits, and the committed
// duration table (e2e/config/test-durations.json).
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import {
  computeShardGrep,
  extractAllClientTestTitles,
  extractTestTitles,
  parseDurationTable,
  readCommittedDurations,
  readTestDurations,
  shardDurations,
} from "./shard.ts";

test("extractTestTitles reads the real spec's titles, non-empty and unique", () => {
  const titles = extractTestTitles("e2e/real-city.spec.ts");
  assert.ok(titles.length > 0);
  assert.equal(new Set(titles).size, titles.length);
});

test("the seasonal decor rollover browser scenario belongs to the sharded suite", () => {
  assert.ok(
    extractAllClientTestTitles().includes(
      "festival decor follows dev preview and rolls over on low tier",
    ),
  );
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

test("extractTestTitles reads titles in definition order", () => {
  assert.deepEqual(titlesOf('test("b", () => {});\ntest("a", () => {});\n'), [
    "b",
    "a",
  ]);
});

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
  config = "e2e/config/playwright.config.ts",
  shardEnv: Record<string, string> = {
    SHARD: shard === 0 ? "" : String(shard),
    TOTAL_SHARDS: String(total),
  },
): Promise<string[]> {
  const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [cli, "test", "-c", config, "--list", "--reporter=json"],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      // Keep the child's spec imports out of this run's coverage report.
      env: {
        ...process.env,
        ...shardEnv,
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
  const titles = extractAllClientTestTitles();
  // Shard 0 is the unfiltered listing: the extractor-independent truth.
  const [everyTest = [], ...shards] = await Promise.all(
    Array.from({ length: total + 1 }, (_, i) => listShard(i, total)),
  );
  assert.equal(everyTest.length, titles.length, "extractor missed a test");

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
  const titles = extractAllClientTestTitles();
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

test("the committed duration table parses and covers every current test", () => {
  const committed = readCommittedDurations();
  const titles = [
    ...extractAllClientTestTitles(),
    ...extractTestTitles("e2e/online.spec.ts"),
  ];
  const missing = titles.filter((t) => !committed.has(t));
  assert.deepEqual(
    missing,
    [],
    "rerun `node --experimental-strip-types scripts/ci/shard-durations.ts`",
  );
});

test("parseDurationTable keeps positive numbers and rejects a malformed table", () => {
  const table = parseDurationTable(
    JSON.stringify({ durations: { a: 5, b: 0, c: -1, d: "x", e: 7.5 } }),
  );
  assert.deepEqual(
    [...table],
    [
      ["a", 5],
      ["e", 7.5],
    ],
  );
  assert.throws(() => parseDurationTable("{}"), /no `durations`/);
  assert.throws(
    () => parseDurationTable('{"durations": []}'),
    /no `durations`/,
  );
  assert.throws(() => parseDurationTable("not json"));
});

test("readCommittedDurations treats a missing file as an empty table", () => {
  assert.equal(readCommittedDurations("/nonexistent/durations.json").size, 0);
});

test("shardDurations lets the committed table win and live data fill the gaps", () => {
  const dir = mkdtempSync(join(tmpdir(), "shard-live-"));
  try {
    writeFileSync(
      join(dir, "1-0.jsonl"),
      '{"title":"old","durationMs":999}\n{"title":"new","durationMs":42}\n',
    );
    const merged = shardDurations(dir, new Map([["old", 10]]));
    assert.equal(merged.get("old"), 10);
    assert.equal(merged.get("new"), 42);
    assert.equal(shardDurations(undefined, new Map([["x", 1]])).get("x"), 1);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

/** The summed committed duration of each shard of a split, in ms. */
function shardLoads(titles: readonly string[], total: number): number[] {
  const durations = readCommittedDurations();
  return Array.from({ length: total }, (_, i) => {
    const re = computeShardGrep(titles, i + 1, total, undefined, durations);
    return titles
      .filter((t) => re.test(`chromium spec.ts ${t}`))
      .reduce((sum, t) => sum + (durations.get(t) ?? 0), 0);
  });
}

test("the committed durations split the client suite into four near-equal shards", () => {
  const loads = shardLoads(extractAllClientTestTitles(), 4);
  assert.ok(
    Math.max(...loads) / Math.min(...loads) < 1.02,
    `unbalanced client shards: ${loads.join(", ")}`,
  );
});

test("the committed durations split the online suite into two near-equal shards", () => {
  const loads = shardLoads(extractTestTitles("e2e/online.spec.ts"), 2);
  assert.ok(
    Math.max(...loads) / Math.min(...loads) < 1.1,
    `unbalanced online shards: ${loads.join(", ")}`,
  );
});

test("every online test is selected by exactly one of the two online shards", async () => {
  const online = "e2e/config/playwright.online.config.ts";
  const env = (shard: number) => ({
    ONLINE_SHARD: shard === 0 ? "" : String(shard),
    ONLINE_TOTAL_SHARDS: "2",
  });
  const [everyTest = [], one = [], two = []] = await Promise.all(
    [0, 1, 2].map((i) => listShard(i, 2, "", online, env(i))),
  );
  assert.equal(
    everyTest.length,
    extractTestTitles("e2e/online.spec.ts").length,
    "extractor missed a test",
  );
  assert.ok(one.length > 0 && two.length > 0, "a shard has no tests");
  assert.deepEqual([...one, ...two].sort(), everyTest.sort());
});
