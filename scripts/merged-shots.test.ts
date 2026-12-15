// Tests for the merged-PR screenshot gallery: ISO week ids, slugs, the three
// README renderers and the directory scan that feeds them.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  prDir,
  renderPrReadme,
  renderRootReadme,
  renderWeekReadme,
  scanShots,
  writeIndexes,
  slugify,
  weekId,
  type MergedPr,
  type ShotPr,
} from "./merged-shots.ts";

const pr = (over: Partial<MergedPr> = {}): MergedPr => ({
  number: 808,
  title: "fix(city): draw cars' full bodies",
  url: "https://github.com/o/r/pull/808",
  mergeSha: "5a5fcf96eda135d016e75e20ebfab7a0f159983d",
  mergedAt: "2026-12-15T04:29:56Z",
  ...over,
});

/** A scanned PR: the metadata plus where it lives and what it holds. */
const entry = (over: Partial<MergedPr>, images: string[]): ShotPr => {
  const p = pr(over);
  return {
    ...p,
    week: weekId(new Date(p.mergedAt)),
    dir: `pr-${p.number}-${slugify(p.title)}`,
    images,
  };
};

test("weekId follows ISO 8601 (Monday start, week 1 holds the first Thursday)", () => {
  const cases: Array<[string, string]> = [
    ["2026-12-15T04:29:56Z", "2026-W51"],
    ["2026-01-01T00:00:00Z", "2026-W01"],
    ["2026-12-31T23:59:59Z", "2026-W53"],
    ["2027-01-01T00:00:00Z", "2026-W53"],
    ["2027-01-04T00:00:00Z", "2027-W01"],
    ["2024-12-30T12:00:00Z", "2025-W01"],
    ["2021-01-03T12:00:00Z", "2020-W53"],
    ["2026-12-14T00:00:00Z", "2026-W51"],
    ["2026-12-13T23:59:59Z", "2026-W50"],
  ];
  for (const [iso, week] of cases)
    assert.equal(weekId(new Date(iso)), week, iso);
});

test("slugify makes short kebab-case and never ends on a dash", () => {
  assert.equal(
    slugify("Fix(city): Draw cars' bodies!"),
    "fix-city-draw-cars-bodies",
  );
  const long = slugify("a".repeat(30) + " " + "b".repeat(30));
  assert.equal(long.length <= 40, true);
  assert.equal(long.endsWith("-"), false);
  assert.equal(slugify("***"), "pr");
});

test("prDir is shots/<week>/pr-<n>-<slug>", () => {
  assert.equal(
    prDir(pr()),
    "shots/2026-W51/pr-808-fix-city-draw-cars-full-bodies",
  );
});

test("the PR README links the PR, names the merge and captions every image", () => {
  const md = renderPrReadme(pr({ title: "feat: [wip] <b>" }), [
    "a.jpg",
    "b.jpg",
  ]);
  assert.match(
    md,
    /^# \[#808 feat: \\\[wip\\\] \\<b\\>\]\(https:\/\/github.com\/o\/r\/pull\/808\)/,
  );
  assert.match(md, /5a5fcf9/);
  assert.match(md, /2026-12-15 04:29 UTC/);
  assert.match(md, /!\[a\]\(a\.jpg\)\n\n\*a\*/);
  assert.match(md, /!\[b\]\(b\.jpg\)\n\n\*b\*/);
});

test("the week README lists PRs newest first with a 320 px first image", () => {
  const old = entry({ number: 1, title: "old" }, ["x.jpg"]);
  const newer = entry(
    { number: 2, title: "new", mergedAt: "2026-12-16T00:00:00Z" },
    ["y.jpg", "z.jpg"],
  );
  const md = renderWeekReadme("2026-W51", [old, newer]);
  assert.ok(md.indexOf("#2 new") < md.indexOf("#1 old"));
  assert.match(md, /<img src="pr-2-new\/y\.jpg" width="320"/);
  assert.match(md, /<img src="pr-1-old\/x\.jpg" width="320"/);
  assert.doesNotMatch(md, /z\.jpg/);
  assert.match(md, /\[2 screenshots\]/);
  assert.match(md, /\[1 screenshot\]/);
});

test("the root README counts PRs per week and shows the latest 10 with thumbnails", () => {
  const many = Array.from({ length: 12 }, (_, i) =>
    entry(
      {
        number: i + 1,
        title: `t${i + 1}`,
        mergedAt: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`,
      },
      ["s.jpg"],
    ),
  );
  const md = renderRootReadme(many);
  assert.match(md, /\[2026-W50\]\(shots\/2026-W50\/\) \| 6/); // Dec 7-12
  assert.match(md, /\[2026-W49\]\(shots\/2026-W49\/\) \| 6/); // Dec 1-6
  assert.ok(md.indexOf("2026-W50") < md.indexOf("2026-W49"));
  assert.equal((md.match(/<img /g) ?? []).length, 10);
  assert.ok(md.indexOf("#12 t12") < md.indexOf("#3 t3"));
  assert.doesNotMatch(md, /#2 t2/);
  assert.match(md, /daydaze-artifacts/);
});

test("scanShots reads shots/<week>/pr-*/pr.json and sorted jpgs, skipping junk", () => {
  const root = mkdtempSync(join(tmpdir(), "merged-shots-"));
  try {
    const dir = join(root, prDir(pr()));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "pr.json"), JSON.stringify(pr()));
    for (const f of ["b.jpg", "a.jpg", "README.md"])
      writeFileSync(join(dir, f), "x");
    const bad = join(root, "shots/2026-W51/pr-9-bad");
    mkdirSync(bad, { recursive: true });
    writeFileSync(join(bad, "pr.json"), "{not json");
    mkdirSync(join(root, "shots/notes"), { recursive: true });
    const found = scanShots(root);
    assert.equal(found.length, 1);
    assert.equal(found[0]?.number, 808);
    assert.deepEqual(found[0]?.images, ["a.jpg", "b.jpg"]);
    assert.equal(found[0]?.week, "2026-W51");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/** A throwaway gallery repo holding PR 808 with two images and one bad folder. */
function withRepo(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "merged-shots-"));
  try {
    const dir = join(root, prDir(pr()));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "pr.json"), JSON.stringify(pr()));
    for (const f of ["a.jpg", "b.jpg"]) writeFileSync(join(dir, f), "x");
    const wrong = join(root, "shots/2026-W51/pr-7-wrong");
    mkdirSync(wrong, { recursive: true });
    writeFileSync(join(wrong, "pr.json"), JSON.stringify({ number: "7" }));
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("writeIndexes writes the PR, week and root READMEs and skips a wrong pr.json", () => {
  withRepo((root) => {
    writeIndexes(root);
    const read = (path: string): string =>
      readFileSync(join(root, path), "utf8");
    assert.match(read(`${prDir(pr())}/README.md`), /!\[a\]\(a\.jpg\)/);
    assert.match(read("shots/2026-W51/README.md"), /#808/);
    assert.doesNotMatch(read("shots/2026-W51/README.md"), /#7 /);
    assert.match(
      read("README.md"),
      /\| \[2026-W51\]\(shots\/2026-W51\/\) \| 1 \|/,
    );
  });
});

test("the command line prints a PR's folder, builds the indexes and rejects bad input", () => {
  const script = new URL("./merged-shots.ts", import.meta.url).pathname;
  const run = (...args: string[]): string =>
    execFileSync(
      process.execPath,
      ["--experimental-strip-types", script, ...args],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  withRepo((root) => {
    const meta = join(root, "pr.json");
    writeFileSync(meta, JSON.stringify(pr()));
    assert.equal(run("path", meta).trim(), prDir(pr()));
    run("index", root);
    assert.match(readFileSync(join(root, "README.md"), "utf8"), /#808/);
    writeFileSync(meta, "{}");
    assert.throws(() => run("path", meta), /not a merged PR/);
    assert.throws(() => run("nonsense"), /usage/);
  });
});
