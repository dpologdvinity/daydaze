// Tests for scripts/perf-budget.ts: initial script extraction and bundle budget checks.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assetClass, files, initialScripts, kb } from "./perf-budget.ts";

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
