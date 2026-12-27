// Tests for the artifact sweep's planning: which artifacts get archived, how
// they group into releases, and what counts as already archived.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { test } from "node:test";
import { kindOf, plan, toArtifact, type Artifact } from "./archive-sweep.ts";

const NOW = new Date("2026-11-19T12:00:00Z");

function art(over: Partial<Artifact> & { id: number; name: string }): Artifact {
  return {
    expired: false,
    created_at: "2026-11-18T00:00:00Z",
    expires_at: "2026-11-25T00:00:00Z",
    workflow_run: { id: 900, head_branch: "feat/x", head_sha: "abcdef123456" },
    ...over,
  };
}

test("keeps what cannot be rebuilt and skips builds, coverage, shards and maps", () => {
  assert.equal(kindOf("screenshots"), "screenshots");
  assert.equal(kindOf("recording"), "recording");
  assert.equal(kindOf("profile"), "profile");
  assert.equal(kindOf("browser-test-results"), "test-results");
  assert.equal(kindOf("playwright-report-3"), "test-results");
  assert.equal(kindOf("playwright-report-online"), "test-results");
  for (const name of [
    "dist",
    "coverage",
    "shots-2",
    "test-map-1",
    "gitleaks-results.sarif",
  ]) {
    assert.equal(kindOf(name), null, name);
  }
});

test("groups a run's artifacts of one kind into one release, soonest to expire first", () => {
  const batches = plan(
    [
      art({ id: 1, name: "playwright-report-1" }),
      art({ id: 2, name: "playwright-report-2" }),
      art({ id: 3, name: "dist" }),
      art({
        id: 4,
        name: "screenshots",
        expires_at: "2026-11-20T00:00:00Z",
        workflow_run: {
          id: 901,
          head_branch: "main",
          head_sha: "1234567890ab",
        },
      }),
    ],
    [],
    NOW,
  );
  assert.deepEqual(
    batches.map((b) => [b.tag, b.artifacts.map((a) => a.file)]),
    [
      ["screenshots-main-1234567-901-sweep", ["screenshots.zip"]],
      [
        "test-results-feat-x-abcdef1-900-sweep",
        ["playwright-report-1.zip", "playwright-report-2.zip"],
      ],
    ],
  );
});

test("skips runs already archived by the sweep or by archive-run.sh", () => {
  const batches = plan(
    [
      art({ id: 1, name: "screenshots" }),
      art({
        id: 2,
        name: "profile",
        workflow_run: {
          id: 902,
          head_branch: "main",
          head_sha: "f".repeat(40),
        },
      }),
    ],
    ["screenshots-feat-x-abcdef1-900-2", "profile-main-fffffff-902-sweep"],
    NOW,
  );
  assert.deepEqual(batches, []);
});

test("skips expired, run-less and still-settling artifacts", () => {
  const batches = plan(
    [
      art({ id: 1, name: "screenshots", expired: true }),
      art({ id: 2, name: "screenshots", workflow_run: null }),
      art({ id: 3, name: "screenshots", created_at: "2026-11-19T10:00:00Z" }),
    ],
    [],
    NOW,
  );
  assert.deepEqual(batches, []);
});

test("a name repeated across reruns gets the artifact id, and odd branch names are slugged", () => {
  const run = { id: 903, head_branch: "fix/a b", head_sha: "0123456789ab" };
  const batches = plan(
    [
      art({ id: 7, name: "screenshots", workflow_run: run }),
      art({ id: 8, name: "screenshots", workflow_run: run }),
    ],
    [],
    NOW,
  );
  assert.equal(batches.length, 1);
  assert.equal(batches[0]?.tag, "screenshots-fix-a-b-0123456-903-sweep");
  assert.deepEqual(
    batches[0]?.artifacts.map((a) => a.file),
    ["screenshots.zip", "screenshots-8.zip"],
  );
});

const apiLine = {
  id: 7,
  name: "screenshots",
  expired: false,
  created_at: "2026-11-18T00:00:00Z",
  expires_at: "2026-11-25T00:00:00Z",
  workflow_run: { id: 9, head_branch: "feat/x", head_sha: "abc" },
};

test("toArtifact keeps a well-formed API line", () => {
  assert.deepEqual(toArtifact(apiLine), apiLine);
});

test("toArtifact allows a null branch and a missing workflow run", () => {
  const noBranch = toArtifact({
    ...apiLine,
    workflow_run: { id: 9, head_sha: "abc", head_branch: 5 },
  });
  assert.equal(noBranch?.workflow_run?.head_branch, null);
  assert.equal(
    toArtifact({ ...apiLine, workflow_run: null })?.workflow_run,
    null,
  );
});

test("toArtifact rejects lines that do not fit", () => {
  assert.equal(toArtifact(null), null);
  assert.equal(toArtifact("x"), null);
  assert.equal(toArtifact({ ...apiLine, id: "7" }), null);
  assert.equal(toArtifact({ ...apiLine, name: 1 }), null);
  assert.equal(toArtifact({ ...apiLine, expired: "no" }), null);
  assert.equal(toArtifact({ ...apiLine, created_at: 1 }), null);
  assert.equal(toArtifact({ ...apiLine, expires_at: undefined }), null);
  assert.equal(
    toArtifact({ ...apiLine, workflow_run: { id: "9", head_sha: "a" } }),
    null,
  );
  assert.equal(
    toArtifact({ ...apiLine, workflow_run: { id: 9, head_sha: 3 } }),
    null,
  );
  assert.equal(
    toArtifact({ ...apiLine, workflow_run: "not-an-object" })?.workflow_run,
    null,
  );
});

test("plan uses unknown branch when head_branch is null and keeps earliest expiresAt", () => {
  const run = { id: 904, head_branch: null, head_sha: "abcdef123456" };
  const batches = plan(
    [
      art({
        id: 1,
        name: "playwright-report-1",
        expires_at: "2026-11-26T00:00:00Z",
        workflow_run: run,
      }),
      art({
        id: 2,
        name: "playwright-report-2",
        expires_at: "2026-11-22T00:00:00Z",
        workflow_run: run,
      }),
    ],
    [],
    NOW,
  );
  assert.equal(batches.length, 1);
  assert.equal(batches[0]?.branch, "unknown");
  assert.equal(batches[0]?.tag, "test-results-unknown-abcdef1-904-sweep");
  assert.equal(batches[0]?.expiresAt, "2026-11-22T00:00:00Z");
});

test("plan includes artifacts at the exact 6-hour settle boundary and splits kinds", () => {
  const settledAt = new Date(NOW.getTime() - 6 * 60 * 60 * 1000).toISOString();
  const stillSettlingAt = new Date(
    NOW.getTime() - 6 * 60 * 60 * 1000 + 1,
  ).toISOString();
  const batches = plan(
    [
      art({ id: 1, name: "screenshots", created_at: settledAt }),
      art({ id: 2, name: "profile", created_at: settledAt }),
      art({ id: 3, name: "recording", created_at: stillSettlingAt }),
    ],
    ["profile-feat-x-abcdef1-9001-sweep"],
    NOW,
  );
  assert.deepEqual(batches.map((b) => b.kind).sort(), [
    "profile",
    "screenshots",
  ]);
});

const SWEEP_SCRIPT = resolve("scripts/ci/archive-sweep.ts");

function makeFakeBin(dir: string, ghBody: string, logPath?: string): void {
  writeFileSync(join(dir, "gh"), `#!/usr/bin/env node\n${ghBody}\n`);
  chmodSync(join(dir, "gh"), 0o755);
  const sleepBody = logPath
    ? `const fs = require("node:fs");\nfs.appendFileSync(${JSON.stringify(logPath)}, JSON.stringify(["sleep", ...process.argv.slice(2)]) + "\\n");`
    : "";
  writeFileSync(join(dir, "sleep"), `#!/usr/bin/env node\n${sleepBody}\n`);
  chmodSync(join(dir, "sleep"), 0o755);
}

function sweepEnv(
  binDir: string,
  extra: Record<string, string | undefined>,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${binDir}${delimiter}${process.env.PATH ?? ""}`,
    ARTIFACTS_TOKEN: "test-token",
    GITHUB_REPOSITORY: "owner/src-repo",
    ARTIFACTS_REPO: "owner/dst-repo",
    GITHUB_SERVER_URL: "https://example.test",
    PACE_SECONDS: "2",
    ...extra,
  };
  for (const [k, v] of Object.entries(extra)) {
    if (v === undefined) delete env[k];
  }
  return env;
}

test("CLI fails immediately when ARTIFACTS_TOKEN is not set", () => {
  const dir = mkdtempSync(join(tmpdir(), "archive-sweep-"));
  try {
    const res = spawnSync(
      process.execPath,
      ["--experimental-strip-types", SWEEP_SCRIPT],
      {
        encoding: "utf8",
        env: sweepEnv(dir, { ARTIFACTS_TOKEN: undefined }),
      },
    );
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /ARTIFACTS_TOKEN is not set/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI downloads zips, creates releases with notes, and paces requests via fake gh", () => {
  const dir = mkdtempSync(join(tmpdir(), "archive-sweep-"));
  try {
    const log = join(dir, "calls.log");
    const artifactLine = JSON.stringify({
      id: 42,
      name: "screenshots",
      expired: false,
      created_at: "2020-01-01T00:00:00Z",
      expires_at: "2030-01-01T00:00:00Z",
      workflow_run: { id: 777, head_branch: "feat/ok", head_sha: "1234567890" },
    });
    const skippedLine = JSON.stringify({
      id: 43,
      name: "profile",
      expired: false,
      created_at: "2020-01-01T00:00:00Z",
      expires_at: "2030-01-02T00:00:00Z",
      workflow_run: { id: 778, head_branch: "main", head_sha: "abcdef1234" },
    });
    makeFakeBin(
      dir,
      `const fs = require("node:fs");
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(["gh", ...args]) + "\\n");
if (args[0] === "api" && args[1].includes("/actions/artifacts?")) {
  process.stdout.write(${JSON.stringify(`${artifactLine}\n${skippedLine}\n`)});
} else if (args[0] === "release" && args[1] === "list") {
  process.stdout.write("profile-main-abcdef1-778-sweep\\n");
} else if (args[0] === "api" && args[1].endsWith("/zip")) {
  process.stdout.write("fake-zip-bytes");
}`,
      log,
    );
    const res = spawnSync(
      process.execPath,
      ["--experimental-strip-types", SWEEP_SCRIPT],
      { encoding: "utf8", env: sweepEnv(dir, {}) },
    );
    assert.equal(res.status, 0);
    assert.match(res.stdout, /2 live artifacts, 1 releases to create/);
    assert.match(res.stdout, /\[1\/1\] screenshots-feat-ok-1234567-777-sweep/);
    const calls = readFileSync(log, "utf8")
      .trim()
      .split("\n")
      .map((line): unknown => JSON.parse(line));
    const releaseCall = calls.find(
      (c): c is string[] =>
        Array.isArray(c) &&
        c[0] === "gh" &&
        c[1] === "release" &&
        c[2] === "create",
    );
    assert.ok(releaseCall);
    assert.ok(releaseCall.includes("screenshots-feat-ok-1234567-777-sweep"));
    assert.ok(releaseCall.includes("owner/dst-repo"));
    const notesIdx = releaseCall.indexOf("--notes");
    assert.ok(notesIdx !== -1 && notesIdx + 1 < releaseCall.length);
    const notes = releaseCall[notesIdx + 1];
    const runLine = notes.split("\n").find((line) => line.startsWith("Run: "));
    assert.ok(runLine);
    const runUrl = new URL(runLine.slice("Run: ".length));
    assert.equal(runUrl.origin, "https://example.test");
    assert.equal(runUrl.pathname, "/owner/src-repo/actions/runs/777");
    assert.equal(runUrl.search, "");
    assert.equal(runUrl.hash, "");
    assert.ok(
      calls.some(
        (c): c is string[] =>
          Array.isArray(c) &&
          c[0] === "gh" &&
          c[1] === "api" &&
          c[2] === "repos/owner/src-repo/actions/artifacts/42/zip",
      ),
    );
    assert.ok(
      !calls.some(
        (c): c is string[] =>
          Array.isArray(c) &&
          c[0] === "gh" &&
          c[1] === "api" &&
          c[2] === "repos/owner/src-repo/actions/artifacts/43/zip",
      ),
    );
    const sleepCall = calls.find(
      (c): c is string[] => Array.isArray(c) && c[0] === "sleep",
    );
    assert.deepEqual(sleepCall, ["sleep", "4"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI logs an error annotation and exits 1 when downloading an artifact fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "archive-sweep-"));
  try {
    const artifactLine = JSON.stringify({
      id: 99,
      name: "screenshots",
      expired: false,
      created_at: "2020-01-01T00:00:00Z",
      expires_at: "2030-01-01T00:00:00Z",
      workflow_run: { id: 888, head_branch: "main", head_sha: "deadbeef00" },
    });
    makeFakeBin(
      dir,
      `const args = process.argv.slice(2);
if (args[0] === "api" && args[1].includes("/actions/artifacts?")) {
  process.stdout.write(${JSON.stringify(`${artifactLine}\n`)});
} else if (args[0] === "release" && args[1] === "list") {
  process.stdout.write("");
} else if (args[0] === "api" && args[1].endsWith("/zip")) {
  process.stderr.write("download boom\\n");
  process.exit(1);
}`,
    );
    const res = spawnSync(
      process.execPath,
      ["--experimental-strip-types", SWEEP_SCRIPT],
      { encoding: "utf8", env: sweepEnv(dir, { PACE_SECONDS: "0" }) },
    );
    assert.equal(res.status, 1);
    assert.match(res.stdout, /::error::screenshots-main-deadbee-888-sweep:/);
    assert.match(res.stdout, /::error::1 of 1 releases failed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI logs an error annotation and exits 1 when release creation fails after download succeeds", () => {
  const dir = mkdtempSync(join(tmpdir(), "archive-sweep-"));
  try {
    const log = join(dir, "calls.log");
    const artifactLine = JSON.stringify({
      id: 100,
      name: "screenshots",
      expired: false,
      created_at: "2020-01-01T00:00:00Z",
      expires_at: "2030-01-01T00:00:00Z",
      workflow_run: { id: 889, head_branch: "main", head_sha: "cafebabe00" },
    });
    makeFakeBin(
      dir,
      `const fs = require("node:fs");
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(["gh", ...args]) + "\\n");
if (args[0] === "api" && args[1].includes("/actions/artifacts?")) {
  process.stdout.write(${JSON.stringify(`${artifactLine}\n`)});
} else if (args[0] === "release" && args[1] === "list") {
  process.stdout.write("");
} else if (args[0] === "api" && args[1].endsWith("/zip")) {
  process.stdout.write("fake-zip-bytes");
} else if (args[0] === "release" && args[1] === "create") {
  process.stderr.write("release create boom\\n");
  process.exit(1);
}`,
      log,
    );
    const res = spawnSync(
      process.execPath,
      ["--experimental-strip-types", SWEEP_SCRIPT],
      { encoding: "utf8", env: sweepEnv(dir, { PACE_SECONDS: "0" }) },
    );
    assert.equal(res.status, 1);
    assert.match(
      res.stdout,
      /::error::screenshots-main-cafebab-889-sweep: Command failed: gh release create/,
    );
    assert.match(res.stdout, /release create boom/);
    assert.match(res.stdout, /::error::1 of 1 releases failed/);
    const calls = readFileSync(log, "utf8")
      .trim()
      .split("\n")
      .map((line): unknown => JSON.parse(line));
    const zipIdx = calls.findIndex(
      (c): c is string[] =>
        Array.isArray(c) &&
        c[0] === "gh" &&
        c[1] === "api" &&
        c[2] === "repos/owner/src-repo/actions/artifacts/100/zip",
    );
    const createIdx = calls.findIndex(
      (c): c is string[] =>
        Array.isArray(c) &&
        c[0] === "gh" &&
        c[1] === "release" &&
        c[2] === "create",
    );
    assert.ok(zipIdx !== -1 && createIdx > zipIdx);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
