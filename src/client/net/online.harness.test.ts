// Test helper for the online client modules. `net/session.ts` decides once,
// at import, whether play is online (from `location`), and the shared test
// process has usually imported it offline by then. A suite that needs an
// online session therefore re-runs its own file in a child process whose
// `location` says `?online=1`; the child writes V8 coverage like any other.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

/** True inside the child process that runs the real assertions. */
export const IN_ONLINE_CHILD = process.env.DD_ONLINE_CHILD === "1";

/** In the parent, registers one test that runs `file` online in a child. */
export function runOnlineChild(file: string): void {
  if (IN_ONLINE_CHILD) return;
  test(`runs online in a child process: ${file.split("/").pop()}`, () => {
    const { NODE_TEST_CONTEXT: _ctx, ...env } = process.env;
    const run = spawnSync(
      process.execPath,
      [
        "--experimental-strip-types",
        // lets a suite import .tsx modules, as the main test run does
        "--import",
        new URL("../../../scripts/register-tsx.mjs", import.meta.url).href,
        fileURLToPath(file),
      ],
      {
        env: { ...env, DD_ONLINE_CHILD: "1" },
        encoding: "utf8",
        // a suite that leaves a timer or socket open must fail, not hang the runner
        timeout: 60_000,
      },
    );
    assert.equal(
      run.status,
      0,
      `${run.error?.message ?? ""}\n${run.stdout}\n${run.stderr}`,
    );
  });
}

/** Makes the page look like `?online=1` (call before importing session.ts). */
export function pretendOnline(): void {
  Object.defineProperty(globalThis, "location", {
    value: { search: "?online=1", origin: "http://localhost:5173" },
    configurable: true,
  });
}
