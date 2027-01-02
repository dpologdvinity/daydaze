// Tests for scripts/ci/browser-infra.ts: which changed files let a PR run the
// browser suites without the `run-browser` label.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TOPICS, touches } from "./browser-infra.ts";

test("test infrastructure is recognized", () => {
  for (const file of [
    "e2e/config/playwright.config.ts",
    "e2e/client-helpers.ts",
    "e2e/test-map.ts",
    ".github/workflows/playwright.yml",
    ".github/workflows/online-test.yml",
    ".github/actions/install-chromium/action.yml",
    "scripts/shard.ts",
    "scripts/select-tests.ts",
    "scripts/ci/catch-up-pick.sh",
  ]) {
    assert.equal(touches([file], TOPICS.infra), true, file);
  }
});

test("game code, individual specs, docs and unrelated workflows are not infrastructure", () => {
  for (const file of [
    "e2e/city.spec.ts",
    "e2e/venues.spec.ts",
    "e2e/apartment-civic.spec.ts",
    "src/client/city/Street.tsx",
    "docs/agents/README.md",
    ".github/workflows/ci.yml",
    "scripts/pr-triage.test.ts",
    "package.json",
  ]) {
    assert.equal(touches([file], TOPICS.infra), false, file);
  }
  assert.equal(touches([], TOPICS.infra), false);
  assert.equal(touches(["", "  "], TOPICS.infra), false);
});

test("one infrastructure file among others is enough", () => {
  assert.equal(
    touches(["src/a.ts", " e2e/client-helpers.ts "], TOPICS.infra),
    true,
  );
});

test("online and sw follow their own code paths", () => {
  assert.equal(touches(["src/net/protocol.ts"], TOPICS.online), true);
  assert.equal(touches(["server/src/rooms.ts"], TOPICS.online), true);
  assert.equal(touches(["src/net/protocol.ts"], TOPICS.sw), false);
  assert.equal(touches(["public/sw.js"], TOPICS.sw), true);
  assert.equal(touches(["public/sw.js"], TOPICS.online), false);
  assert.equal(touches(["vite.config.ts"], TOPICS.sw), true);
});

/** The `paths:` entries of a workflow's `push` trigger, . */
function pushPaths(workflow: string): string[] {
  const text = readFileSync(
    new URL(`../../.github/workflows/${workflow}`, import.meta.url),
    "utf8",
  );
  const push = /^ {2}push:\n[\s\S]*?^ {4}paths:\n((?: {6}- .+\n)+)/m.exec(text);
  return (push?.[1] ?? "")
    .split("\n")
    .map((l) => l.replace(/^ {6}- /, "").trim())
    .filter(Boolean);
}

test("online and sw patterns agree with the workflows' push path filters", () => {
  // every file a workflow's filter lists must trigger the topic, and the
  // probes below the filter must not, so the two lists cannot drift apart
  for (const [workflow, topic] of [
    ["online-test.yml", "online"],
    ["sw-test.yml", "sw"],
  ] as const) {
    const globs = pushPaths(workflow);
    assert.ok(globs.length > 0, `${workflow} has push paths`);
    for (const glob of globs) {
      const probe = glob.endsWith("/**") ? `${glob.slice(0, -2)}x.ts` : glob;
      assert.equal(touches([probe], TOPICS[topic]), true, `${topic}: ${probe}`);
    }
  }
});
