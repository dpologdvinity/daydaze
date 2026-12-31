// Tests for scripts/merge-train/trusted-runs.ts: which workflow runs may vouch for a PR head.
import assert from "node:assert/strict";
import { test } from "node:test";
import { trustedRuns } from "./trusted-runs.ts";

const WORKFLOW = ".github/workflows/playwright.yml";
const apiRun = (over: Record<string, unknown> = {}) => ({
  id: 42,
  path: WORKFLOW,
  head_sha: "p1",
  head_repository: { full_name: "owner/repo" },
  pull_requests: [{ number: 7 }],
  ...over,
});
const runsJson = (...runs: object[]) => JSON.stringify({ workflow_runs: runs });

test("trustedRuns: only this repo's runs of the workflow at p1 for this PR", () => {
  const json = runsJson(
    apiRun({ id: 1 }),
    apiRun({ id: 2, head_sha: "older" }),
    apiRun({ id: 3, head_repository: { full_name: "evil/repo" } }),
    apiRun({ id: 4, path: ".github/workflows/other.yml" }),
    apiRun({ id: 5, pull_requests: [{ number: 8 }] }),
    apiRun({ id: 6, pull_requests: [] }),
    apiRun({ id: 7, head_repository: null }),
    apiRun({ id: 9, path: `${WORKFLOW}@refs/pull/7/merge` }),
    { id: "8" },
  );
  assert.deepEqual(
    trustedRuns(json, "owner/repo", "p1", 7, WORKFLOW),
    [1, 6, 9],
  );
  assert.deepEqual(trustedRuns("garbage", "owner/repo", "p1", 7, WORKFLOW), []);
  assert.deepEqual(trustedRuns("{}", "owner/repo", "p1", 7, WORKFLOW), []);
});
