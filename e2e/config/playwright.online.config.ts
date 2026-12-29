// Playwright config for the two-player online multiplayer test suite
// (online.spec.ts). Extends the client config but runs one worker with a
// 20 minute test timeout, since the whole suite is a long chain of two-browser
// scenarios (about 7 minutes). Starts two servers: the Worker (built client
// plus a throwaway local D1) and the Vite dev server that proxies to it.
// Environment: PORT (Vite, default 5197), WORKER_PORT (default 8798),
// ONLINE_SHARD and ONLINE_TOTAL_SHARDS (CI: run this shard's slice of the
// tests, balanced by the committed durations in e2e/config/test-durations.json
// instead of Playwright's --shard, which splits by test count).
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { defineConfig } from "@playwright/test";
import {
  computeShardGrep,
  extractTestTitles,
  shardDurations,
} from "../../scripts/shard.ts";
import base from "./playwright.config.ts";

const repoRoot = resolve(import.meta.dirname, "../..");

// Two players against a local Worker: wrangler dev (with a throwaway D1) on
// WORKER_PORT, Vite proxying /api and /ws to it, the client at ?online=1.
const PORT = Number(process.env.PORT ?? 5197);
const WORKER_PORT = Number(process.env.WORKER_PORT ?? 8798);
// fixed, so worker processes that reload this file agree on it; the
// teardown deletes it
/** Directory holding the run's local D1 and Durable Object state. */
export const persist = join(tmpdir(), "daydaze-online-e2e");
/** A wrangler command pinned to the server config and the throwaway state dir. */
const wrangler = (args: string) =>
  `npx wrangler ${args} --config server/wrangler.jsonc --persist-to ${persist}`;

/** This CI shard's title filter, or undefined to run every test (local runs). */
function shardGrep(): RegExp | undefined {
  // unset or empty: a local, unsharded run
  if (!process.env.ONLINE_SHARD) return undefined;
  const shard = Number(process.env.ONLINE_SHARD);
  const total = Number(process.env.ONLINE_TOTAL_SHARDS);
  if (
    !Number.isInteger(shard) ||
    !Number.isInteger(total) ||
    shard < 1 ||
    shard > total
  ) {
    throw new Error(`ONLINE_SHARD ${shard} is not in 1..${total}`);
  }
  return computeShardGrep(
    extractTestTitles("e2e/online.spec.ts"),
    shard,
    total,
    process.env.PW_GREP,
    shardDurations(),
  );
}

const grep = shardGrep();

export default defineConfig({
  ...base,
  testMatch: "online.spec.ts",
  // unsharded runs keep the base config's PW_GREP filter
  ...(grep ? { grep } : {}),
  // deletes `persist` after the run (e2e/online.teardown.ts)
  globalTeardown: "../online.teardown.ts",
  workers: 1,
  timeout: 1_200_000,
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: [
    {
      // the Worker serves dist/, so build first
      command: [
        "npx vite build --logLevel warn",
        // CI=1 keeps wrangler non-interactive
        `CI=1 ${wrangler("d1 migrations apply DB --local")}`,
        wrangler(
          `dev --ip 127.0.0.1 --port ${WORKER_PORT} --inspector-port 0 --var ALLOWED_ORIGINS:http://localhost:${PORT}`,
        ),
      ].join(" && "),
      cwd: repoRoot,
      url: `http://127.0.0.1:${WORKER_PORT}/api/rooms/plaza`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `WORKER_PORT=${WORKER_PORT} npm run dev -- --port ${PORT} --strictPort`,
      cwd: repoRoot,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
