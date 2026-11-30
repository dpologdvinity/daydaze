// Tests for round-robin Playwright browser test sharding (scripts/shard.ts).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { computeShardGrep, extractTestTitles } from "./shard.ts";

test("extractTestTitles reads test titles in definition order", () => {
  const titles = extractTestTitles("tests/dream-city.spec.ts");
  assert.deepEqual(titles.slice(0, 3), [
    "dream city: architecture loads across distinct streets and keeps venue doors",
    "dream city: Realistic loads scanned occlusion and daytime glass reflections",
    "dream city: renders when the daytime reflection asset fails",
  ]);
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

interface DiscoveredPWTest {
  title: string;
  grepTitle: string;
}

function isDiscoveredPWTest(v: unknown): v is DiscoveredPWTest {
  return (
    typeof v === "object" &&
    v !== null &&
    "title" in v &&
    typeof v.title === "string" &&
    "grepTitle" in v &&
    typeof v.grepTitle === "string"
  );
}

test("Playwright test discovery verifies each shard selects its tests and all tests run once", () => {
  // Discovers tests in a child process so spec execution imports do not leak into unit test coverage.
  const discoveryScript = `
    const subpath = ["playwright", "lib", "common"].join("/");
    const { configLoader, testLoader } = require(subpath);
    async function run() {
      const config = await configLoader.loadConfigFromFile("playwright.config.ts");
      const s1 = await testLoader.loadTestFile("tests/client.spec.ts", config);
      const s2 = await testLoader.loadTestFile("tests/dream-city.spec.ts", config);
      const tests = [...s1.allTests(), ...s2.allTests()];
      const discovered = tests.map(t => ({
        title: t.title,
        grepTitle: "chromium " + t._grepTitleWithTags()
      }));
      process.stdout.write(JSON.stringify(discovered));
    }
    run();
  `;

  const output = execFileSync(process.execPath, ["-e", discoveryScript], {
    encoding: "utf8",
    env: { ...process.env, NODE_V8_COVERAGE: "" },
  });
  const parsed: unknown = JSON.parse(output);
  assert.ok(Array.isArray(parsed));
  const pwTests = parsed.filter(isDiscoveredPWTest);
  assert.equal(pwTests.length, parsed.length);

  const allTitles = [
    ...extractTestTitles("tests/client.spec.ts"),
    ...extractTestTitles("tests/dream-city.spec.ts"),
  ];

  assert.equal(pwTests.length, allTitles.length);

  const testMatchCount = new Map<string, number>();
  const totalShards = 4;

  for (let shard = 1; shard <= totalShards; shard++) {
    const grep = computeShardGrep(allTitles, shard, totalShards);
    let matched = 0;
    for (const pwTest of pwTests) {
      if (grep.test(pwTest.grepTitle)) {
        matched++;
        testMatchCount.set(
          pwTest.title,
          (testMatchCount.get(pwTest.title) ?? 0) + 1,
        );
      }
    }
    assert.ok(matched > 0, `Shard ${shard} should select its assigned tests`);
    const expectedCount =
      Math.floor(allTitles.length / totalShards) +
      (shard <= allTitles.length % totalShards ? 1 : 0);
    assert.equal(matched, expectedCount);
  }

  for (const pwTest of pwTests) {
    assert.equal(
      testMatchCount.get(pwTest.title),
      1,
      `Test "${pwTest.title}" must be selected exactly once across shards`,
    );
  }
});
