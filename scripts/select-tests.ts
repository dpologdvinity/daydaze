// Picks which browser tests (tests/client.spec.ts, tests/dream-city.spec.ts)
// a pull request runs, from the files it changed and the test map: the source
// modules and public assets each test loaded, recorded by tests/test-map.ts on
// main's full runs. The Tests workflow pipes the PR's changed files in:
//
//   GH_REPO=owner/repo bash scripts/pr-files.sh 12 | node --experimental-strip-types scripts/select-tests.ts <map-dir>
//
// It prints "all", "none", or a regular expression for Playwright's grep
// (PW_GREP in playwright.config.ts). Anything the map can't vouch for runs the
// full suite: no map, a changed file outside src/, public/ and server/, a src/
// or public/ file no recorded test loaded, a file a spec imports itself, and
// test infrastructure (tests/, the Playwright configs and workflow). Two kinds
// of change are exempt: package.json and package-lock.json (the same policy as
// Dependabot PRs) unless a package that runs the tests changed version, and
// server/ files no test loaded. main always runs the full suite, so a test a
// selection misses still fails right after the merge.
//
// With BASE_REV set (the PR's base commit), the CLI reads package.json and
// package-lock.json at that revision to see whether the toolchain moved.
// "--deps-only" instead prints "true" when the change is nothing but a
// dependency bump that leaves the toolchain alone, for the minigames job,
// which has no test map.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { isDocsOnly } from "./docs-only.ts";

/** One recorded test: its title and the repo paths it loaded. */
export interface TestMapEntry {
  title: string;
  files: string[];
}

export type Selection =
  | { kind: "all"; reason: string }
  | { kind: "none" }
  | { kind: "some"; titles: string[] };

/** Past this share of the suite a selection saves little; run everything. */
const MOST = 0.7;

/** Dependency manifests: a bump rarely changes what the browser renders. */
const isDependencyFile = (f: string): boolean =>
  f === "package.json" || f === "package-lock.json";

/** What runs or configures the browser tests: always worth the full suite. */
const isTestInfra = (f: string): boolean =>
  f.startsWith("tests/") ||
  /^playwright[^/]*\.config\.ts$/.test(f) ||
  f === ".github/workflows/playwright.yml";

/** Docs and config the browser can't see, Node unit tests, nothing else. */
function browserRelevant(changed: readonly string[]): string[] {
  return changed
    .map((f) => f.trim())
    .filter(Boolean)
    .filter((f) => !isDocsOnly([f]) && !/\.test\.tsx?$/.test(f));
}

/** Packages that decide how the tests run, not only what the app does. */
const TOOLCHAIN =
  /^(playwright|playwright-core|@playwright\/test|vite|@vitejs\/[^/]+)$/;

function isRecord(v: unknown): v is object {
  return typeof v === "object" && v !== null;
}

/** The toolchain's declared ranges and the scripts that start it
 * (package.json) and its installed versions (package-lock.json), as one
 * comparable string. Vite's inner engines (rolldown, esbuild) are not listed:
 * a lockfile-only bump of one is the accepted Dependabot trade-off. */
function toolchainSignature(pkg: unknown, lock: unknown): string {
  const out: string[] = [];
  for (const field of ["dependencies", "devDependencies"]) {
    const deps: unknown = isRecord(pkg) ? Reflect.get(pkg, field) : undefined;
    if (!isRecord(deps)) continue;
    for (const [name, range] of Object.entries(deps))
      if (TOOLCHAIN.test(name)) out.push(`${name} ${String(range)}`);
  }
  const packages: unknown = isRecord(lock)
    ? Reflect.get(lock, "packages")
    : undefined;
  if (isRecord(packages)) {
    for (const [path, entry] of Object.entries(packages)) {
      const name = /node_modules\/((?:@[^/]+\/)?[^/]+)$/.exec(path)?.[1];
      if (name === undefined || !TOOLCHAIN.test(name)) continue;
      const version: unknown = isRecord(entry)
        ? Reflect.get(entry, "version")
        : undefined;
      out.push(`${path} ${String(version)}`);
    }
  }
  // the web servers run `npm run dev`, and the sw suite `vite build`
  if (isRecord(pkg)) {
    const scripts: unknown = Reflect.get(pkg, "scripts");
    for (const name of ["dev", "build", "preview"])
      out.push(
        `script ${name} ${isRecord(scripts) ? String(Reflect.get(scripts, name)) : ""}`,
      );
    for (const field of ["type", "engines"])
      out.push(`${field} ${JSON.stringify(Reflect.get(pkg, field))}`);
  }
  return JSON.stringify(out.sort());
}

/** True when the PR moves Playwright, Vite or a Vite plugin, or changes how
 * package.json starts them. */
export function toolchainChanged(
  base: { pkg: unknown; lock: unknown },
  head: { pkg: unknown; lock: unknown },
): boolean {
  return (
    toolchainSignature(base.pkg, base.lock) !==
    toolchainSignature(head.pkg, head.lock)
  );
}

/** True when the change is nothing but a dependency bump that leaves the
 * toolchain alone: the browser suites that have no test map can skip it. */
export function isDependencyOnly(
  changed: readonly string[],
  toolchainMoved: boolean,
): boolean {
  const relevant = browserRelevant(changed);
  return (
    relevant.length > 0 && relevant.every(isDependencyFile) && !toolchainMoved
  );
}

/** The tests a change needs, given the map and the files the specs import.
 * toolchainMoved: package.json or the lockfile moves Playwright or Vite. */
export function selectTests(
  changed: readonly string[],
  map: readonly TestMapEntry[],
  specImports: ReadonlySet<string>,
  toolchainMoved: boolean,
): Selection {
  const titles = new Set<string>();
  for (const f of browserRelevant(changed)) {
    if (isDependencyFile(f)) {
      if (toolchainMoved)
        return { kind: "all", reason: `${f} moves the test toolchain` };
      continue; // like a Dependabot PR: main's full run catches a break
    }
    if (isTestInfra(f))
      return { kind: "all", reason: `${f} is test infrastructure` };
    if (map.length === 0) return { kind: "all", reason: "no test map" };
    if (specImports.has(f))
      return { kind: "all", reason: `${f} is imported by a spec` };
    const users = map.filter((t) => t.files.includes(f));
    // the Worker is not served to the browser: unless a test loaded the file
    // (the client imports server/src/chatFilter.ts), it cannot change a test
    const isServer = f.startsWith("server/");
    if (!isServer && !f.startsWith("src/") && !f.startsWith("public/"))
      return { kind: "all", reason: `${f} is not game code` };
    if (users.length === 0 && !isServer)
      return { kind: "all", reason: `no recorded test loaded ${f}` };
    for (const t of users) titles.add(t.title);
  }
  if (titles.size === 0) return { kind: "none" };
  if (titles.size > map.length * MOST)
    return {
      kind: "all",
      reason: `${titles.size} of ${map.length} tests use it`,
    };
  return { kind: "some", titles: [...titles].sort() };
}

/** A grep pattern matching each title literally. Not anchored: Playwright may
 * append tags to the title it matches, and a longer title that contains a
 * selected one only adds a test. */
export function grepFor(titles: readonly string[]): string {
  return titles.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
}

/** Every repo file the entry files import, following relative imports. */
export function specImportClosure(
  entries: readonly string[],
  read: (path: string) => string | undefined,
): Set<string> {
  const seen = new Set<string>();
  const queue = [...entries];
  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    if (seen.has(file)) continue;
    const text = read(file);
    if (text === undefined) continue;
    seen.add(file);
    for (const m of text.matchAll(
      /(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g,
    )) {
      queue.push(normalize(join(dirname(file), m[1])));
    }
  }
  return seen;
}

/** True for a parsed line of the map's JSONL. */
function isEntry(v: unknown): v is TestMapEntry {
  if (typeof v !== "object" || v === null) return false;
  const title: unknown = Reflect.get(v, "title");
  const files: unknown = Reflect.get(v, "files");
  return (
    typeof title === "string" &&
    Array.isArray(files) &&
    files.every((f) => typeof f === "string")
  );
}

/** Reads every *.jsonl under dir; the same title from two shards merges. */
export function readMap(dir: string): TestMapEntry[] {
  if (!existsSync(dir)) return [];
  const byTitle = new Map<string, Set<string>>();
  for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (!name.endsWith(".jsonl")) continue;
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const parsed: unknown = JSON.parse(line);
      if (!isEntry(parsed)) continue;
      const files = byTitle.get(parsed.title) ?? new Set<string>();
      for (const f of parsed.files) files.add(f);
      byTitle.set(parsed.title, files);
    }
  }
  return [...byTitle].map(([title, files]) => ({ title, files: [...files] }));
}

/** Parsed JSON of a repo file at a git revision, or undefined if unreadable. */
function jsonAt(rev: string | undefined, path: string): unknown {
  try {
    const text =
      rev === undefined
        ? readFileSync(path, "utf8")
        : execFileSync("git", ["show", `${rev}:${path}`], {
            encoding: "utf8",
            maxBuffer: 1 << 28,
            stdio: ["ignore", "pipe", "ignore"], // a bad rev is "moved", not noise
          });
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return undefined;
  }
}

/** The two manifests at a revision (undefined: the working tree). */
type Reader = (rev: string | undefined) => { pkg: unknown; lock: unknown };

const readManifests: Reader = (rev) => ({
  pkg: jsonAt(rev, "package.json"),
  lock: jsonAt(rev, "package-lock.json"),
});

/** Whether the PR moves the test toolchain. Anything that can't be compared
 * (no base revision, an unreadable file) counts as moved: the full suite runs. */
export function toolchainMovedSince(
  changed: readonly string[],
  rev: string | undefined,
  read: Reader = readManifests,
): boolean {
  if (!changed.some((f) => isDependencyFile(f.trim()))) return false;
  if (!rev) return true;
  const base = read(rev);
  const head = read(undefined);
  if ([base.pkg, base.lock, head.pkg, head.lock].includes(undefined))
    return true;
  return toolchainChanged(base, head);
}

if (import.meta.main) {
  const changed = readFileSync(0, "utf8").split("\n");
  if (process.argv[2] === "--deps-only") {
    console.log(
      String(
        isDependencyOnly(
          changed,
          toolchainMovedSince(changed, process.env.BASE_REV),
        ),
      ),
    );
    process.exit(0);
  }
  const specs = readdirSync("tests")
    .filter((f) => f.endsWith(".spec.ts"))
    .map((f) => `tests/${f}`);
  const read = (p: string) =>
    existsSync(p) ? readFileSync(p, "utf8") : undefined;
  const pick = selectTests(
    changed,
    readMap(process.argv[2] ?? "test-map"),
    specImportClosure(specs, read),
    toolchainMovedSince(changed, process.env.BASE_REV),
  );
  if (pick.kind === "all")
    console.error(`select-tests: full suite (${pick.reason})`);
  if (pick.kind === "some")
    console.error(
      `select-tests: ${pick.titles.length} tests\n  ${pick.titles.join("\n  ")}`,
    );
  console.log(pick.kind === "some" ? grepFor(pick.titles) : pick.kind);
}
