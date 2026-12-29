// Tests for scripts/perf-budget.ts: initial script extraction and bundle budget checks.
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  INITIAL_JS_BUDGET,
  MAX_ASSET_BYTES,
  assetClass,
  files,
  hasEntryScript,
  initialScripts,
  kb,
  overBudgetMessage,
  oversized,
} from "./perf-budget.ts";

test("the initial JS is the entry script and everything it preloads", () => {
  const html = `<script type="module" crossorigin src="/assets/index-A.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/three-B.js">
    <link rel="stylesheet" crossorigin href="/assets/index-C.css">
    <script src="https://elsewhere.example/x.js"></script>`;
  assert.deepEqual(initialScripts(html), [
    "assets/index-A.js",
    "assets/three-B.js",
  ]);
});

test("no public/ asset reaches the 25 MiB Cloudflare Workers limit", () => {
  assert.deepEqual(oversized("public"), []);
});

test("oversized lists assets at the limit and skips smaller ones, and the budget script fails on them", () => {
  const root = mkdtempSync(join(tmpdir(), "perf-budget-"));
  try {
    const dist = join(root, "dist");
    mkdirSync(join(dist, "assets"), { recursive: true });
    writeFileSync(
      join(dist, "index.html"),
      '<script type="module" src="/assets/i.js"></script>',
    );
    writeFileSync(join(dist, "assets", "i.js"), "");
    writeFileSync(join(dist, "small.glb"), "x");
    assert.deepEqual(oversized(dist), []);
    const run = () =>
      spawnSync(process.execPath, [resolve("scripts/perf-budget.ts")], {
        cwd: root,
        encoding: "utf8",
      });
    assert.equal(run().status, 0);
    // incompressible entry script past the initial JS budget
    // (derived from the budget, so raising it never needs this test edited)
    writeFileSync(
      join(dist, "assets", "i.js"),
      randomBytes(INITIAL_JS_BUDGET + 64 * 1024),
    );
    const heavy = run();
    assert.equal(heavy.status, 1);
    assert.match(heavy.stderr, /initial JS grew/);
    assert.ok(heavy.stderr.includes(overBudgetMessage(INITIAL_JS_BUDGET)));
    writeFileSync(join(dist, "assets", "i.js"), "");
    const big = join(dist, "big.glb");
    writeFileSync(big, "");
    truncateSync(big, MAX_ASSET_BYTES); // sparse file, exactly at the limit
    assert.deepEqual(oversized(dist), [big]);
    const failed = run();
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /25 MiB Workers asset limit/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the over-budget message names the budget that is enforced", () => {
  assert.equal(
    overBudgetMessage(INITIAL_JS_BUDGET),
    `Over budget: the initial JS grew past ${INITIAL_JS_BUDGET / 1024} KB gzipped.`,
  );
});

test("initialScripts is empty for a page with no scripts", () => {
  assert.deepEqual(initialScripts("<html></html>"), []);
});

test("files walks directories recursively with sizes", () => {
  const root = mkdtempSync(join(tmpdir(), "perf-"));
  try {
    mkdirSync(join(root, "assets/deep"), { recursive: true });
    writeFileSync(join(root, "index.html"), "abc");
    writeFileSync(join(root, "assets/deep/a.js"), "12345");
    const found = files(root)
      .map((f) => [f.path.slice(root.length + 1), f.size])
      .sort();
    assert.deepEqual(found, [
      ["assets/deep/a.js", 5],
      ["index.html", 3],
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("assetClass groups by top folder, or extension inside assets/", () => {
  assert.equal(assetClass("index.html"), "root");
  assert.equal(assetClass("models/a.glb"), "models");
  assert.equal(assetClass("assets/index-A.js"), "js");
  assert.equal(assetClass("assets/x/y.css"), "css");
});

test("kb rounds bytes to whole kilobytes", () => {
  assert.equal(kb(1536), "2 KB");
  assert.equal(kb(0), "0 KB");
});

test("the budget script fails when index.html has no initial scripts, and parses ./ paths", () => {
  assert.deepEqual(
    initialScripts('<script type="module" src="./assets/i.js"></script>'),
    ["assets/i.js"],
  );
  const root = mkdtempSync(join(tmpdir(), "perf-none-"));
  try {
    mkdirSync(join(root, "dist"));
    // an absolute-URL script is cross-origin, so nothing counts toward the budget
    writeFileSync(
      join(root, "dist", "index.html"),
      '<script type="module" src="https://x.example/i.js"></script>',
    );
    const run = spawnSync(
      process.execPath,
      [resolve("scripts/perf-budget.ts")],
      {
        cwd: root,
        encoding: "utf8",
      },
    );
    assert.equal(run.status, 1);
    assert.match(run.stderr, /No initial scripts/);
    // modulepreloads alone are not an entry script
    writeFileSync(
      join(root, "dist", "index.html"),
      '<link rel="modulepreload" href="/assets/three.js">',
    );
    mkdirSync(join(root, "dist", "assets"));
    writeFileSync(join(root, "dist", "assets", "three.js"), "");
    const preloadOnly = spawnSync(
      process.execPath,
      [resolve("scripts/perf-budget.ts")],
      { cwd: root, encoding: "utf8" },
    );
    assert.equal(preloadOnly.status, 1);
    assert.match(preloadOnly.stderr, /No initial scripts/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("hasEntryScript needs a same-origin script tag, not just preloads", () => {
  assert.equal(
    hasEntryScript('<script type="module" src="/a.js"></script>'),
    true,
  );
  assert.equal(hasEntryScript('<script src="./a.js"></script>'), true);
  assert.equal(
    hasEntryScript('<link rel="modulepreload" href="/a.js">'),
    false,
  );
  assert.equal(
    hasEntryScript('<script src="https://x.example/a.js"></script>'),
    false,
  );
});
