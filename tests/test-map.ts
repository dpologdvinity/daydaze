// Records the test map scripts/select-tests.ts reads: for each browser test,
// the source modules and public assets it loaded. The Vite dev server serves
// every module as its own request and rooms load lazily, so the requests a
// test makes are the code it exercises. Only runs with RECORD_TEST_MAP=1 (the
// Tests workflow sets it on main); each worker appends JSON lines to
// test-map/<shard>-<worker>.jsonl.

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

/** Files the current test has loaded; reset before each test. */
let loaded = new Set<string>();
const watched = new WeakSet<BrowserContext>();
const patched = new WeakSet<Browser>();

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

/** Hooks the recorder into a spec's tests when RECORD_TEST_MAP=1, and caps retry budgets. */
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
