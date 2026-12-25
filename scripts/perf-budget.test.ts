// Tests for scripts/perf-budget.ts: initial script extraction and bundle budget checks.
import assert from "node:assert/strict";
import { test } from "node:test";
import { initialScripts, oversized } from "./perf-budget.ts";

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
