// Tests for the repo paths the browser test map records (tests/test-map.ts).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Browser, BrowserContext, test as base } from "@playwright/test";
import { capRetryTimeout, recordTestMap, repoPath } from "../tests/test-map.ts";

test("repoPath maps dev-server URLs to repo files", () => {
  const url = (p: string) => `http://localhost:5173${p}`;
  assert.equal(
    repoPath(url("/src/game/venues/outdoors/zoo.ts?t=1")),
    "src/game/venues/outdoors/zoo.ts",
  );
  // the client imports server/src/chatFilter.ts, so select-tests can match it
  assert.equal(
    repoPath(url("/server/src/chatFilter.ts")),
    "server/src/chatFilter.ts",
  );
  assert.equal(repoPath(url("/models/bowl.glb")), "public/models/bowl.glb");
  assert.equal(repoPath(url("/node_modules/.vite/deps/three.js")), null);
  assert.equal(repoPath("https://example.com/src/a.ts"), null);
});

test("repoPath rejects unparseable URLs and paths without an extension", () => {
  assert.equal(repoPath("not a url"), null);
  assert.equal(repoPath("http://127.0.0.1:5173/@vite/client"), null);
  assert.equal(repoPath("http://localhost:5173/api/health"), null);
});

/** Test doubles implement only the members the recorder touches, so Playwright's
 * full types are asserted through a guard that always passes. */
function double<T>(value: unknown): T {
  const accept = (v: unknown): v is T => v !== undefined;
  if (!accept(value)) throw new Error("test double is undefined");
  return value;
}

type Hook = () => void;
type Listener = (r: { url(): string }) => void;

/** A stand-in for Playwright's `test` that captures the registered hooks. */
function fakeTest(info: Record<string, unknown>) {
  const before: ((fx: unknown) => void)[] = [];
  const after: Hook[] = [];
  const t = {
    beforeEach: (fn: (fx: unknown) => void) => before.push(fn),
    afterEach: (fn: Hook) => after.push(fn),
    info: () => info,
  };
  return { t: double<typeof base>(t), before, after };
}

/** A context that records its request listener. */
function fakeContext() {
  const listeners: Listener[] = [];
  const context = double<BrowserContext>({
    on: (_: string, fn: Listener) => listeners.push(fn),
  });
  return {
    context,
    request: (url: string) => listeners.forEach((l) => l({ url: () => url })),
  };
}

test("capRetryTimeout leaves the first attempt alone and caps retries", () => {
  const set: number[] = [];
  const noop = () => {};
  const first = { retry: 0, timeout: 600_000, setTimeout: noop };
  const a = fakeTest(first);
  capRetryTimeout(a.t);
  a.before[0]?.(undefined);
  assert.equal(first.setTimeout, noop);

  const retry = {
    retry: 1,
    timeout: 600_000,
    setTimeout: (ms: number) => void set.push(ms),
  };
  const b = fakeTest(retry);
  capRetryTimeout(b.t);
  b.before[0]?.(undefined);
  assert.deepEqual(set, [180_000]);
  retry.setTimeout(50_000); // the wrapper caps later calls too
  retry.setTimeout(0);
  assert.deepEqual(set, [180_000, 50_000, 180_000]);
});

test("recordTestMap does nothing but cap retries unless RECORD_TEST_MAP=1", () => {
  const saved = process.env.RECORD_TEST_MAP;
  delete process.env.RECORD_TEST_MAP;
  try {
    const f = fakeTest({ retry: 0 });
    recordTestMap(f.t);
    assert.equal(f.before.length, 1);
    assert.equal(f.after.length, 0);
  } finally {
    if (saved !== undefined) process.env.RECORD_TEST_MAP = saved;
  }
});

test("recordTestMap writes the files a test loaded, across contexts it opens", async () => {
  const dir = mkdtempSync(join(tmpdir(), "test-map-"));
  const cwd = process.cwd();
  const saved = { ...process.env };
  process.env.RECORD_TEST_MAP = "1";
  process.env.SHARD = "3";
  process.chdir(dir);
  try {
    const info = { retry: 0, title: "t one", duration: 12.6, workerIndex: 2 };
    const f = fakeTest(info);
    recordTestMap(f.t);
    const first = fakeContext();
    const second = fakeContext();
    const browser = double<Browser>({
      newContext: async () => second.context,
    });
    const hook = f.before[1];
    assert.ok(hook);
    hook({ context: first.context, browser });
    // a second beforeEach on the same browser must not patch it twice
    const patchedFn = browser.newContext;
    hook({ context: first.context, browser });
    assert.equal(browser.newContext, patchedFn);
    first.request("http://localhost:5173/src/b.ts");
    first.request("http://localhost:5173/src/a.ts");
    first.request("https://cdn.example/src/x.ts"); // not ours: ignored
    const opened = await browser.newContext();
    assert.equal(opened, second.context);
    second.request("http://localhost:5173/models/x.glb");
    f.after[0]?.();
    const line: unknown = JSON.parse(
      readFileSync("test-map/3-2.jsonl", "utf8").trim(),
    );
    assert.deepEqual(line, {
      title: "t one",
      files: ["public/models/x.glb", "src/a.ts", "src/b.ts"],
      durationMs: 13,
    });
  } finally {
    process.chdir(cwd);
    process.env = saved;
    rmSync(dir, { recursive: true, force: true });
  }
});
