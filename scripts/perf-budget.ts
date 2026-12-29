// Checks the production build in dist/ against the performance budget, and
// fails (exit 1) when it's over: CI runs it after `npm run build`.
//
// - Initial JS: the entry script plus every module it preloads, gzipped, must
//   stay under INITIAL_JS_BUDGET (below). That's what a first visit downloads
//   before anything else can run.
// - No single file may reach Cloudflare Workers' 25 MiB static asset limit.
// - dist/ by asset class (JS, CSS, models, textures, sky maps, ...) is
//   printed every run, so growth shows in the CI log even under budget.
//
// The Downtown cold transfer needs a browser, so it is measured by hand
// (art/textures/.cache/bytes.mjs), not here.
//
//   npm run perf:budget

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

/**
 * Initial JS, gzipped, in bytes. The ceiling sits about 10% above the build
 * (620 KiB on 2026-12-28), so normal growth and gzip variance between Node
 * versions don't fail unrelated PRs, while an accidental eager import of a
 * large chunk (three.js add-ons, a minigame, a model loader) still does. When
 * you raise it, change only this number: the header, the log line and the
 * failure message are all derived from it.
 */
export const INITIAL_JS_BUDGET = 690 * 1024;

/** The same-origin scripts index.html loads up front, relative to dist/. */
export function initialScripts(html: string): string[] {
  const tags = html.match(
    /<script[^>]*\ssrc="\.?\/[^"]+"|<link[^>]*rel="modulepreload"[^>]*href="\.?\/[^"]+"/g,
  );
  return (tags ?? []).map(
    (tag) => (/(?:src|href)="\.?\/([^"]+)"/.exec(tag) ?? [])[1] ?? "",
  );
}

/** True when index.html has a same-origin `<script src>`, the entry module. */
export function hasEntryScript(html: string): boolean {
  return /<script[^>]*\ssrc="\.?\//.test(html);
}

/** Cloudflare Workers rejects any static asset of 25 MiB or more. */
export const MAX_ASSET_BYTES = 25 * 1024 * 1024;

/** Files under `dir` at or over the Workers per-asset limit. */
export function oversized(dir: string): string[] {
  return files(dir)
    .filter((f) => f.size >= MAX_ASSET_BYTES)
    .map((f) => f.path);
}

/** Every file under `dir`, recursively, with its size in bytes. */
export function files(dir: string): { path: string; size: number }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory()
      ? files(path)
      : [{ path, size: statSync(path).size }];
  });
}

/** The class a dist/ file counts under: its top folder, or its extension in assets/. */
export function assetClass(path: string): string {
  const [top, ...rest] = path.split("/");
  if (!rest.length) return "root";
  if (top !== "assets") return top ?? "root";
  return path.slice(path.lastIndexOf(".") + 1);
}

/** Bytes as whole kilobytes for logs. */
export const kb = (bytes: number) => `${(bytes / 1024).toFixed(0)} KB`;

/** The failure message for an initial JS size past the budget. */
export const overBudgetMessage = (budget: number) =>
  `Over budget: the initial JS grew past ${kb(budget)} gzipped.`;

if (import.meta.main) {
  const dist = "dist";
  const html = readFileSync(join(dist, "index.html"), "utf8");
  const scripts = initialScripts(html);
  // An empty list would sum to 0 and pass any bundle size, and preloads alone do
  // not prove the entry script was found: require a real <script src> as well.
  if (!scripts.length || !hasEntryScript(html)) {
    console.error("No initial scripts found in dist/index.html.");
    process.exit(1);
  }
  const initial = scripts.reduce(
    (sum, s) => sum + gzipSync(readFileSync(join(dist, s))).length,
    0,
  );
  const tooBig = oversized(dist);
  if (tooBig.length) {
    console.error(`Over the 25 MiB Workers asset limit: ${tooBig.join(", ")}`);
    process.exit(1);
  }
  const classes = new Map<string, number>();
  for (const f of files(dist)) {
    const c = assetClass(f.path.slice(dist.length + 1));
    classes.set(c, (classes.get(c) ?? 0) + f.size);
  }
  console.log("dist/ by asset class:");
  for (const [c, size] of [...classes].sort((a, b) => b[1] - a[1]))
    console.log(`  ${c.padEnd(10)} ${kb(size)}`);
  console.log(
    `Initial JS (${scripts.length} files, gzip): ${kb(initial)} of ${kb(INITIAL_JS_BUDGET)}`,
  );
  if (initial > INITIAL_JS_BUDGET) {
    console.error(overBudgetMessage(INITIAL_JS_BUDGET));
    process.exit(1);
  }
}
