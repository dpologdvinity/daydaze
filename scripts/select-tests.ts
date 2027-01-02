// Picks which browser tests (CLIENT_SPECS in scripts/client-specs.ts)
// a pull request runs, from the files it changed and the test map: the source
// modules and public assets each test loaded, recorded by e2e/test-map.ts on
// main's full runs. The Tests workflow pipes the PR's changed files in:
//
//   GH_REPO=owner/repo bash scripts/pr-files.sh 12 | node --experimental-strip-types scripts/select-tests.ts <map-dir>
//
// It prints "all", "none", or a regular expression for Playwright's grep
// (PW_GREP in e2e/config/playwright.config.ts). Anything the map can't vouch for runs the
// full suite: no map, a changed file outside src/, public/ and server/, a
// public/ file no recorded test loaded (except unmapped avatar assets when
// smoke is on), a src/ file none loaded and no importer vouches for, a file a
// spec outside the selection imports, and test infrastructure (e2e/, the
// Playwright configs and workflow). Four things narrow it: a new src/ module
// runs the tests of the modules that import it; an edited client or real-city
// spec runs its own tests; a file the app mounts for every test but few
// exercise (the SMOKE_AREAS: city, avatar, net, audio) runs a smoke set of the
// tests that load most of that area; and unmapped public/models/doll/,
// public/doll/, public/closet/ and public/audio/ assets run a small avatar or
// audio smoke set. Smoke selection is on only for the browser workflow's own run
// (the merge train and catch-up footprints keep every test a change could touch).
// These are exempt from forcing the full suite: package.json and package-lock.json (the same policy as Dependabot
// PRs) unless a package that runs the tests changed version, and server/ files
// no test loaded. (art/ and .py files are already excluded by docs-only.ts.)
// main always runs the full suite, so a test a selection misses still fails
// right after the merge.
//
// With BASE_REV set (the PR's base commit), the CLI reads package.json and
// package-lock.json at that revision to see whether the toolchain moved. It
// also drops, before anything above runs, every changed code file whose
// behavior fingerprint (scripts/ci/behavior-fingerprint.ts: TypeScript output
// with comments and types removed) equals the base revision's: a comment,
// whitespace or type-only edit cannot change a test, even under e2e/. Added,
// deleted, renamed, non-code and unreadable files are never dropped, so when
// every file drops the answer is "none" and otherwise the rules above see
// only the files that changed behavior.
// "--deps-only" instead prints "true" when the change is nothing but a
// dependency bump that leaves the toolchain alone, for the minigames job,
// which has no test map.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { isClientSpec } from "./client-specs.ts";
import { isDocsOnly } from "./ci/docs-only.ts";

/** One recorded test: its title and the repo paths it loaded. */
export interface TestMapEntry {
  title: string;
  files: string[];
}

/** The outcome: run the whole suite (with the reason), nothing, or the listed test titles. */
export type Selection =
  | { kind: "all"; reason: string }
  | { kind: "none" }
  | { kind: "some"; titles: string[] };

/** Past this share of the suite a selection saves little; run everything. */
const MOST = 0.7;

/** A broad area of code every test loads, with how to pick a bounded smoke set for it. */
interface SmokeArea {
  /** Human-readable name for logs. */
  name: string;
  /** Playwright tag (e.g. "@avatar") preferred over reach ranking when present. */
  tag: string;
  /** Changed file prefixes (ending in "/") or exact paths in this area. */
  match: readonly string[];
  /** Loaded file prefixes or paths used to rank tests by reach into it. */
  rank: readonly string[];
  /** Maximum number of smoke tests selected for this area. */
  limit: number;
}

/** Directories of shipped doll/garment/hair assets and closet thumbnails;
 * unmapped ones run the avatar smoke set instead of forcing the entire suite. */
const AVATAR_ASSET_DIRS: readonly string[] = [
  "public/models/doll/",
  "public/doll/",
  "public/closet/",
];

/** Source directory whose presence makes a test eligible for avatar smoke. */
const AVATAR_SMOKE_DIR = "src/client/avatar/";

/** How many avatar smoke tests run for unmapped doll/closet assets. */
const AVATAR_SMOKE_SIZE = 10;

/** Directories of shipped audio clips; unmapped ones run the audio smoke set
 * instead of forcing the entire suite. */
const AUDIO_ASSET_DIRS: readonly string[] = ["public/audio/"];

/** Source directory whose presence makes a test eligible for audio smoke. */
const AUDIO_SMOKE_DIR = "src/audio/";

/** How many audio smoke tests run for unmapped audio assets. */
const AUDIO_SMOKE_SIZE = 10;

/** Areas whose code every test loads (the app mounts them eagerly) but few
 * exercise. A change confined to them runs bounded smoke sets, not the full suite. */
const SMOKE_AREAS: readonly SmokeArea[] = [
  {
    name: "city",
    tag: "@city",
    match: ["src/client/city/", "src/game/city/"],
    rank: ["src/client/city/", "src/game/city/"],
    limit: 25,
  },
  {
    name: "avatar",
    tag: "@avatar",
    match: ["src/client/avatar/", "src/game/avatar/look.ts"],
    rank: [
      ...AVATAR_ASSET_DIRS,
      "src/client/ui/wardrobe/MirrorPanel.tsx",
      "src/client/ui/wardrobe/Dressing.tsx",
      "src/client/ui/wardrobe/SavedLooks.tsx",
    ],
    limit: 15,
  },
  {
    name: "net",
    tag: "@net",
    match: ["src/net/"],
    rank: ["src/net/", "src/client/net/", "server/src/"],
    limit: 10,
  },
  {
    name: "audio",
    tag: "@audio",
    match: ["src/audio/", "src/game/core/credits.ts"],
    rank: [...AUDIO_ASSET_DIRS, AUDIO_SMOKE_DIR],
    limit: AUDIO_SMOKE_SIZE,
  },
];

/** Matches a file against a SmokeArea entry (prefix for dirs, exact for files). */
const matchesPath = (file: string, pattern: string): boolean =>
  pattern.endsWith("/") ? file.startsWith(pattern) : file === pattern;

/** Returns the smoke area owning `file`, if any. */
const smokeAreaFor = (file: string): SmokeArea | undefined =>
  SMOKE_AREAS.find((a) => a.match.some((m) => matchesPath(file, m)));

/** Returns up to `limit` candidates ranked by loaded-file count under `dirs`. */
function topByReach(
  candidates: readonly TestMapEntry[],
  dirs: readonly string[],
  limit: number,
): TestMapEntry[] {
  const reach = (t: TestMapEntry) =>
    t.files.filter((f) => dirs.some((d) => f.startsWith(d))).length;
  return [...candidates]
    .sort((a, b) => reach(b) - reach(a) || a.title.localeCompare(b.title))
    .slice(0, limit);
}

/** Dependency manifests: a bump rarely changes what the browser renders. */
const isDependencyFile = (f: string): boolean =>
  f === "package.json" || f === "package-lock.json";

/** What runs or configures the browser tests: always worth the full suite. */
const isTestInfra = (f: string): boolean =>
  f.startsWith("e2e/") || f === ".github/workflows/playwright.yml";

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

/** Narrows to a non-null object so fields can be read with Reflect.get. */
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

/** What the map can't say, read from the PR's tree. Both are optional: without
 * them a file the map has never seen, or an edited spec, runs the full suite. */
export interface RepoContext {
  /** Called with one line per changed file saying which tests it reaches. */
  log?: (line: string) => void;
  /** Allow smoke sets for broad city files and unmapped doll/closet assets.
   * Only the browser workflow's selection asks for it: the merge train and
   * catch-up footprints must keep every test a change could interact with. */
  smoke?: boolean;
  /** The src/ and server/ modules that import `file`. */
  importers?: (file: string) => readonly string[];
  /** The specs whose own imports reach `file` (a spec can call into game
   * code directly, which no browser request records). */
  specsImporting?: (file: string) => readonly string[];
  /** Grep fragments covering every test a browser spec declares; undefined
   * when its titles can't be read statically. */
  specTitles?: (file: string) => readonly string[] | undefined;
}

/** src/ and server/ modules: what the importer lookup can see. */
const inGameCode = (f: string): boolean =>
  f.startsWith("src/") || f.startsWith("server/");

/** Tests that load a file no recorded test loaded (a new module, or one added
 * since main's map): those of the modules that import it, found through the
 * import graph. Undefined when it can't be vouched for: an asset (referenced by
 * string, not import), no way to list importers, or an importer a spec or
 * non-game file imports. An unimported file is loaded by nothing: empty. An
 * importer most tests load is returned in `broad`, not expanded to titles. */
function viaImporters(
  file: string,
  map: readonly TestMapEntry[],
  specImports: ReadonlySet<string>,
  importers: RepoContext["importers"],
): { titles: Set<string>; broad: string[] } | undefined {
  if (!importers || !inGameCode(file)) return undefined;
  const titles = new Set<string>();
  const broad: string[] = [];
  const seen = new Set([file]);
  const queue = [file];
  for (let f = queue.pop(); f !== undefined; f = queue.pop()) {
    for (const g of importers(f)) {
      if (seen.has(g) || /\.test\.tsx?$/.test(g)) continue;
      seen.add(g);
      if (specImports.has(g) || !inGameCode(g)) return undefined;
      const users = map.filter((t) => t.files.includes(g));
      if (users.length > map.length * MOST) broad.push(g);
      else for (const t of users) titles.add(t.title);
      if (users.length === 0) queue.push(g); // new too: look one level up
    }
  }
  return { titles, broad };
}

/** The tests a change needs, given the map and the files the specs import.
 * toolchainMoved: package.json or the lockfile moves Playwright or Vite. */
export function selectTests(
  changed: readonly string[],
  map: readonly TestMapEntry[],
  specImports: ReadonlySet<string>,
  toolchainMoved: boolean,
  ctx: RepoContext = {},
): Selection {
  const titles = new Set<string>();
  const broad: string[] = []; // files so many tests load that the map can't narrow them
  const unmappedDoll: string[] = []; // changed doll/closet assets no recorded test loaded (smoke only)
  const unmappedAudio: string[] = [];
  for (const f of browserRelevant(changed)) {
    if (isDependencyFile(f)) {
      if (toolchainMoved)
        return { kind: "all", reason: `${f} moves the test toolchain` };
      continue; // like a Dependabot PR: main's full run catches a break
    }
    if (isClientSpec(f)) {
      // an edited spec runs all of its own tests, new titles included
      const own = ctx.specTitles?.(f);
      if (own === undefined)
        return {
          kind: "all",
          reason: `${f} declares tests the map can't list`,
        };
      for (const t of own) titles.add(t);
      ctx.log?.(`${f}: edited spec, runs its ${own.length} test titles`);
      continue;
    }
    if (isTestInfra(f)) {
      if (
        ctx.smoke &&
        f === ".github/workflows/playwright.yml" &&
        map.length > 0
      ) {
        const smoke = topByReach(map, ["src/"], AVATAR_SMOKE_SIZE);
        for (const t of smoke) titles.add(t.title);
        ctx.log?.(`${f}: workflow edit; smoke set of ${smoke.length} tests`);
        continue;
      }
      return { kind: "all", reason: `${f} is test infrastructure` };
    }
    if (map.length === 0) return { kind: "all", reason: "no test map" };
    if (specImports.has(f)) {
      // the spec runs it in Node: every test of the specs that import it, and
      // below, the tests whose pages load it
      const owners = ctx.specsImporting?.(f) ?? [];
      const own = owners.map((o) => ctx.specTitles?.(o));
      if (
        owners.length === 0 ||
        !owners.every((o) => isClientSpec(o)) ||
        own.includes(undefined)
      )
        return { kind: "all", reason: `${f} is imported by a spec` };
      // a smoke-area file every test loads: a spec bigger than a smoke set is
      // represented by the smoke set, not run whole
      const area =
        map.filter((t) => t.files.includes(f)).length > map.length * MOST
          ? smokeAreaFor(f)
          : undefined;
      for (const list of own)
        if (list && !(area && list.length > area.limit))
          for (const t of list) titles.add(t);
    }
    const users = map.filter((t) => t.files.includes(f));
    // the Worker is not served to the browser: unless a test loaded the file
    // (the client imports server/src/chatFilter.ts), it cannot change a test
    const isServer = f.startsWith("server/");
    if (!isServer && !f.startsWith("src/") && !f.startsWith("public/"))
      return { kind: "all", reason: `${f} is not game code` };
    if (users.length === 0) {
      // the map has never seen it (a new module): follow its importers. A
      // server/ file nothing browser-side imports can't change a test.
      const via = viaImporters(f, map, specImports, ctx.importers);
      if (via === undefined) {
        if (isServer) {
          ctx.log?.(`${f}: no browser test loads it`);
          continue;
        }
        if (ctx.smoke && AVATAR_ASSET_DIRS.some((d) => f.startsWith(d))) {
          unmappedDoll.push(f);
          continue;
        }
        if (ctx.smoke && AUDIO_ASSET_DIRS.some((d) => f.startsWith(d))) {
          unmappedAudio.push(f);
          continue;
        }
        return { kind: "all", reason: `no recorded test loaded ${f}` };
      }
      for (const t of via.titles) titles.add(t);
      broad.push(...via.broad);
      ctx.log?.(
        `${f}: not in the map; its importers reach ${via.titles.size} tests` +
          (via.broad.length > 0 ? ` and ${via.broad.join(", ")}` : ""),
      );
      continue;
    }
    if (users.length > map.length * MOST) broad.push(f);
    else for (const t of users) titles.add(t.title);
    ctx.log?.(`${f}: loaded by ${users.length} of ${map.length} tests`);
  }
  // Unmapped assets: pick a bounded smoke set instead of the full suite.
  if (unmappedDoll.length > 0) {
    // Eligible tests must mount the avatar; rank by doll/closet asset count so
    // wardrobe-heavy tests win instead of tying on static HumanDoll imports.
    const eligible = map.filter((t) =>
      t.files.some((f) => f.startsWith(AVATAR_SMOKE_DIR)),
    );
    const smoke = topByReach(eligible, AVATAR_ASSET_DIRS, AVATAR_SMOKE_SIZE);
    if (smoke.length === 0)
      return {
        kind: "all",
        reason: `no recorded test loaded ${unmappedDoll[0]} or ${AVATAR_SMOKE_DIR}`,
      };
    for (const t of smoke) titles.add(t.title);
    ctx.log?.(
      `${unmappedDoll.join(", ")}: not in the map; avatar smoke set of ${smoke.length} tests`,
    );
  }
  if (unmappedAudio.length > 0) {
    // Eligible tests must load audio code; rank by audio asset and module count.
    const eligible = map.filter((t) =>
      t.files.some((f) => f.startsWith(AUDIO_SMOKE_DIR)),
    );
    const smoke = topByReach(
      eligible,
      [...AUDIO_ASSET_DIRS, AUDIO_SMOKE_DIR],
      AUDIO_SMOKE_SIZE,
    );
    if (smoke.length === 0)
      return {
        kind: "all",
        reason: `no recorded test loaded ${unmappedAudio[0]} or ${AUDIO_SMOKE_DIR}`,
      };
    for (const t of smoke) titles.add(t.title);
    ctx.log?.(
      `${unmappedAudio.join(", ")}: not in the map; audio smoke set of ${smoke.length} tests`,
    );
  }
  // Files most tests load: only a smoke area can narrow them (see SMOKE_AREAS).
  if (broad.length > 0) {
    if (!ctx.smoke) {
      return {
        kind: "all",
        reason: `most tests load ${broad[0]}, outside a smoke area`,
      };
    }
    const byArea = new Map<SmokeArea, string[]>();
    for (const f of broad) {
      const area = smokeAreaFor(f);
      if (!area) {
        return {
          kind: "all",
          reason: `most tests load ${f}, outside a smoke area`,
        };
      }
      byArea.set(area, [...(byArea.get(area) ?? []), f]);
    }
    for (const [area, files] of byArea) {
      const matched = map.filter((t) => files.some((f) => t.files.includes(f)));
      const nonBudget = matched.filter(
        (t) =>
          !t.title.endsWith("renders within the low-tier draw call budget"),
      );
      // the draw-call budget tests load everything, so they say nothing about this area
      const candidates = nonBudget.length > 0 ? nonBudget : matched;
      const tagged = candidates.filter((t) => t.title.includes(area.tag));
      const smoke =
        tagged.length > 0
          ? tagged.slice(0, area.limit)
          : topByReach(candidates, area.rank, area.limit);
      for (const t of smoke) titles.add(t.title);
      ctx.log?.(
        tagged.length > 0
          ? `${files.join(", ")}: loaded by most tests; ${area.name} tag (${area.tag}) set of ${smoke.length} tests`
          : `${files.join(", ")}: loaded by most tests; ${area.name} smoke set of ${smoke.length} tests`,
      );
    }
  }
  // Past MOST of the suite, a selection saves little: run everything.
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

/** Grep fragments for the tests a spec declares: each literal title, and for a
 * template title its longest fixed part (it over-selects, never misses).
 * Undefined when a test call has a title that can't be read or is too short
 * to name it. */
export function specTitlesOf(source: string): string[] | undefined {
  const calls = [
    ...source.matchAll(/(?<![.\w])test(?:\.(?:only|fixme|skip|fail))?\s*\(/g),
  ].length;
  const titled = [
    ...source.matchAll(
      /(?<![.\w])test(?:\.(?:only|fixme|skip|fail))?\s*\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|`((?:\\.|[^`\\])*)`)/g,
    ),
  ];
  if (calls === 0 || titled.length !== calls) return undefined;
  const out = new Set<string>();
  for (const m of titled) {
    const raw = m[1] ?? m[2] ?? m[3] ?? "";
    // an escape would not match the runtime title as written
    if (raw.includes("\\")) return undefined;
    const parts = raw.split(/\$\{[^}]*\}/);
    const part = parts.reduce((a, b) => (b.length > a.length ? b : a), "");
    if (part.length < 8) return undefined;
    out.add(part);
  }
  return [...out];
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

/** The non-test .ts/.tsx modules under the given directories. */
export function moduleFiles(dirs: readonly string[]): string[] {
  return dirs.filter(existsSync).flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((n) => /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n))
      .filter((n) => !n.split("/").includes("node_modules"))
      .map((n) => join(dir, n)),
  );
}

/** `importers` for a set of modules: who imports a file by a relative path.
 * Built on first use. */
export function importersIn(
  files: () => readonly string[],
  read: (path: string) => string | undefined,
): (file: string) => string[] {
  let graph: Map<string, string[]> | undefined;
  return (file) => {
    if (!graph) {
      graph = new Map();
      for (const path of files()) {
        for (const m of (read(path) ?? "").matchAll(
          /(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g,
        )) {
          const target = normalize(join(dirname(path), m[1].split("?")[0]));
          graph.set(target, [...(graph.get(target) ?? []), path]);
        }
      }
    }
    return graph.get(file) ?? [];
  };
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

/** Reads package.json and the lockfile from git at `rev`, or from disk when `rev` is undefined. */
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

/** `changed` minus the files whose behavior is identical at `rev` and in the
 * working tree. Without a revision nothing is dropped. A file git cannot show
 * at `rev` (new, or a bad revision) reads as null, which keeps it.
 *
 * Dynamically imports `./ci/behavior-fingerprint.ts` (which imports
 * `typescript`) so importers that never run fingerprinting, such as the
 * merge-train workflow jobs, work without installing `node_modules`. */
export async function behaviorChangedSince(
  changed: readonly string[],
  rev: string | undefined,
): Promise<string[]> {
  const files = changed.map((f) => f.trim()).filter(Boolean);
  if (!rev) return files;
  const { behaviorChangedFiles } = await import("./ci/behavior-fingerprint.ts");
  return behaviorChangedFiles(
    files,
    (path) => {
      try {
        return execFileSync("git", ["show", `${rev}:${path}`], {
          encoding: "utf8",
          maxBuffer: 1 << 28,
          stdio: ["ignore", "pipe", "ignore"],
        });
      } catch {
        return null;
      }
    },
    (path) => (existsSync(path) ? readFileSync(path, "utf8") : null),
  );
}

// CLI: changed files on stdin; argv[2] is the test-map dir (default `test-map`) or `--deps-only`.
// Diagnostics go to stderr; stdout carries only the `all`, `none` or grep answer.
if (import.meta.main) {
  const listed = readFileSync(0, "utf8").split("\n");
  if (process.argv[2] === "--deps-only") {
    const changed = listed;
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
  const changed = await behaviorChangedSince(listed, process.env.BASE_REV);
  const dropped = listed.filter((f) => f.trim() && !changed.includes(f.trim()));
  if (dropped.length > 0)
    console.error(
      `select-tests: behavior unchanged, ignored: ${dropped.join(", ")}`,
    );
  const specs = readdirSync("e2e")
    .filter((f) => f.endsWith(".spec.ts"))
    .map((f) => `e2e/${f}`);
  const read = (p: string) =>
    existsSync(p) ? readFileSync(p, "utf8") : undefined;
  const specClosures = new Map(
    specs.map((spec) => [spec, specImportClosure([spec], read)]),
  );
  const pick = selectTests(
    changed,
    readMap(process.argv[2] ?? "test-map"),
    specImportClosure(specs, read),
    toolchainMovedSince(changed, process.env.BASE_REV),
    {
      specsImporting: (f) =>
        specs.filter((spec) => specClosures.get(spec)?.has(f)),
      smoke: true,
      log: (line) => console.error(`select-tests: ${line}`),
      importers: importersIn(() => moduleFiles(["src", "server"]), read),
      specTitles: (f) => {
        const text = read(f);
        return text === undefined ? undefined : specTitlesOf(text);
      },
    },
  );
  if (pick.kind === "all")
    console.error(`select-tests: full suite (${pick.reason})`);
  if (pick.kind === "some")
    console.error(
      `select-tests: ${pick.titles.length} tests\n  ${pick.titles.join("\n  ")}`,
    );
  console.log(pick.kind === "some" ? grepFor(pick.titles) : pick.kind);
}
