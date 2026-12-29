// Test-selection map recorder, and the retry-timeout cap every client spec
// shares. Specs call `recordTestMap(test)` at the top of the file.
//
// The map: for each browser test, the source modules and public assets it
// loaded. scripts/select-tests.ts reads it on pull requests to run only the
// tests whose loaded files the PR changed (see e2e/README.md). The Vite dev
// server serves every module as its own request and rooms load lazily, so the
// requests a test makes are the code it exercises. Recording only runs with
// RECORD_TEST_MAP=1 (the Tests workflow sets it on main); each worker appends
// one JSON line per test ({ title, files, durationMs }) to
// test-map/<shard>-<worker>.jsonl, where SHARD is the CI shard number
// (default "0"). The durations also feed shard balancing (scripts/shard.ts).
// The retry cap (scripts/retry-timeout.ts) applies whether or not the map is
// being recorded.

import { appendFileSync, mkdirSync } from "node:fs";
import { retryTimeout } from "../scripts/retry-timeout.ts";
import type { Browser, BrowserContext, test as base } from "@playwright/test";

/** The repo path a dev-server URL serves, or null for anything else. */
export function repoPath(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return null;
  const path = decodeURIComponent(u.pathname);
  // server/ modules the client imports (chatFilter.ts) are served from the root too
  if (path.startsWith("/src/") || path.startsWith("/server/"))
    return path.slice(1);
  // Vite internals and pre-bundled dependencies (package.json covers those)
  if (/^\/(@|node_modules\/|__)/.test(path)) return null;
  // anything else with a file extension is served from public/
  return /\.[a-z0-9]+$/i.test(path) ? `public${path}` : null;
}

/**
 * Files the current test has loaded; reset before each test. Module-level
 * because each Playwright worker is its own process and runs one test at a
 * time, so there is never more than one active test per copy of this state.
 */
let loaded = new Set<string>();
/** Contexts already listening, so a context is never double-counted. */
const watched = new WeakSet<BrowserContext>();
/** Browsers whose newContext has been wrapped (done once per worker browser). */
const patched = new WeakSet<Browser>();

/** Adds every repo file the context requests to `loaded`. */
function watch(context: BrowserContext) {
  if (watched.has(context)) return;
  watched.add(context);
  context.on("request", (r) => {
    const p = repoPath(r.url());
    if (p) loaded.add(p);
  });
}

/**
 * Caps every retry's timeout (see scripts/retry-timeout.ts). Specs call
 * test.setTimeout inside the test body, after beforeEach, so the cap applies
 * to the timeout already active and wraps later calls.
 */
export function capRetryTimeout(test: typeof base) {
  test.beforeEach(() => {
    const info = test.info();
    if (info.retry === 0) return;
    const set = info.setTimeout.bind(info);
    set(retryTimeout(info.timeout));
    info.setTimeout = (ms) => set(retryTimeout(ms));
  });
}

/**
 * Call once at the top of every spec file: `recordTestMap(test)`. Always caps
 * retry budgets; when RECORD_TEST_MAP=1 it also records, per test, the repo
 * files requested by the test's own context and by any context the test opens
 * with `browser.newContext` (the online and walkthrough tests do).
 */
export function recordTestMap(test: typeof base) {
  capRetryTimeout(test);
  if (process.env.RECORD_TEST_MAP !== "1") return;
  test.beforeEach(({ context, browser }) => {
    loaded = new Set();
    watch(context);
    // tests that open a context of their own (the walkthrough) count too
    if (!patched.has(browser)) {
      patched.add(browser);
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (...args) => {
        const c = await newContext(...args);
        watch(c);
        return c;
      };
    }
  });
  test.afterEach(() => {
    const info = test.info();
    mkdirSync("test-map", { recursive: true });
    const line = JSON.stringify({
      title: info.title,
      files: [...loaded].sort(),
      durationMs: Math.round(info.duration),
    });
    appendFileSync(
      `test-map/${process.env.SHARD ?? "0"}-${info.workerIndex}.jsonl`,
      `${line}\n`,
    );
  });
}
