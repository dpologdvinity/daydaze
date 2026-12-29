// Playwright config for the main client browser test suite (the specs listed
// in CLIENT_SPECS, scripts/client-specs.ts). The other configs in this folder
// extend or mirror it. Environment: PORT (dev server, default 5195), PW_GREP
// (title regex), SHARD and TOTAL_SHARDS (CI sharding), TEST_MAP_DIR (recorded
// durations used to balance shards).
import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";
import {
  CLIENT_SPECS,
  computeShardGrep,
  extractAllClientTestTitles,
  readTestDurations,
} from "../../scripts/shard.ts";

const repoRoot = resolve(import.meta.dirname, "../..");

// PORT overrides the default when another server already holds 5195.
const PORT = Number(process.env.PORT ?? 5195);

/**
 * The title filter for this run. With SHARD set (CI) it is this shard's slice
 * of every client test title, optionally narrowed by PW_GREP; otherwise it is
 * PW_GREP alone, or undefined to run everything.
 */
function resolveGrep(): RegExp | undefined {
  const shard = Number(process.env.SHARD);
  const total = Number(process.env.TOTAL_SHARDS ?? 4);
  if (
    Number.isInteger(shard) &&
    shard >= 1 &&
    Number.isInteger(total) &&
    total >= 1
  ) {
    const titles = extractAllClientTestTitles();
    const mapDir = process.env.TEST_MAP_DIR;
    const durations = mapDir ? readTestDurations(mapDir) : undefined;
    return computeShardGrep(
      titles,
      shard,
      total,
      process.env.PW_GREP,
      durations,
    );
  }
  return process.env.PW_GREP ? new RegExp(process.env.PW_GREP) : undefined;
}

const grep = resolveGrep();

// Headless WebGL is SwiftShader on the CPU: a frame can take seconds, so
// timeouts are generous and only two browsers run at once.
export default defineConfig({
  testDir: "..",
  testMatch: [...CLIENT_SPECS],
  // a pull request runs only the tests its changes reach (scripts/select-tests.ts)
  // or distributes tests modulo runner shard in CI
  ...(grep ? { grep } : {}),
  // tests are independent pages, so CI's shards can split the one file
  // (parallel inside a file, not just across files)
  fullyParallel: true,
  workers: 2,
  // CI retries a failed test once; a pass on the retry is reported as flaky, not green
  retries: process.env.CI ? 1 : 0,
  // per-test budget; a retry is capped to the same 180 s by capRetryTimeout
  timeout: 180_000,
  // per-assertion budget, long because the first frame can take many seconds
  expect: { timeout: 60_000 },
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // desktop layout (specs that need a phone size set their own viewport)
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      // software GL so headless runs without a GPU
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ],
    },
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    cwd: repoRoot,
    url: `http://localhost:${PORT}`,
    // always a fresh server so a stale build never answers
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
