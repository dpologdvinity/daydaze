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
import { MAX_ASSET_BYTES, initialScripts, oversized } from "./perf-budget.ts";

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
    writeFileSync(join(dist, "assets", "i.js"), randomBytes(700 * 1024));
    const heavy = run();
    assert.equal(heavy.status, 1);
    assert.match(heavy.stderr, /initial JS grew/);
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
