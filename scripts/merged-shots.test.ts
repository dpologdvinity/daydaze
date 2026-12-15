// Tests for the merged-PR screenshot gallery: ISO week ids, slugs, the three
// README renderers and the directory scan that feeds them.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  classifyFiles,
  describe,
  linkedIssues,
  prDir,
  prepare,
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
  mergedAt: "2026-12-15T04:29:56Z",
  mergeCommit: "5a5fcf96eda135d016e75e20ebfab7a0f159983d",
  headSha: "edabbd0f061428b88b4a0dd8a7c0d0f3f293fa66",
  ...over,
});

/** A scanned PR: the metadata plus where it lives and what it holds. */
const entry = (
  over: Partial<MergedPr>,
  images: string[],
  description = "",
  extra: Partial<ShotPr> = {},
): ShotPr => {
  const p = pr(over);
  return {
    ...p,
    week: weekId(new Date(p.mergedAt)),
    dir: `pr-${p.number}-${slugify(p.title)}`,
    images,
    before: [],
    videos: [],
    description,
    ...extra,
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

test("the PR README links the PR twice, names the merge and captions every image", () => {
  const md = renderPrReadme(
    entry({ title: "feat: [wip] <b>" }, ["a.jpg", "b.jpg"], "It did things."),
  );
  assert.match(
    md,
    /^# \[#808 feat: \\\[wip\\\] \\<b\\>\]\(https:\/\/github.com\/o\/r\/pull\/808\)\n\nhttps:\/\/github.com\/o\/r\/pull\/808\n/,
  );
  assert.match(md, /5a5fcf9/);
  assert.match(md, /2026-12-15 04:29 UTC/);
  assert.match(md, /## What this PR did\n\nIt did things\.\n/);
  assert.match(md, /!\[a\]\(a\.jpg\)\n\n\*a\*/);
  assert.match(md, /!\[b\]\(b\.jpg\)\n\n\*b\*/);
  assert.doesNotMatch(md, /Previous|Next/);
  assert.doesNotMatch(renderPrReadme(entry({}, ["a.jpg"])), /What this PR did/);
});

test("the PR README links the previous and next PR's gallery", () => {
  const prev = entry(
    { number: 7, title: "older [x]", mergedAt: "2026-12-08T00:00:00Z" },
    ["a.jpg"],
  );
  const next = entry(
    { number: 9, title: "newer", mergedAt: "2026-12-22T00:00:00Z" },
    ["a.jpg"],
  );
  const md = renderPrReadme(entry({}, ["a.jpg"]), prev, next);
  assert.match(
    md,
    /Previous: \[#7 older \\\[x\\\]\]\(\.\.\/\.\.\/2026-W50\/pr-7-older-x\/README\.md\) \| Next: \[#9 newer\]\(\.\.\/\.\.\/2026-W52\/pr-9-newer\/README\.md\)/,
  );
  assert.match(renderPrReadme(entry({}, ["a.jpg"]), prev), /Previous: .*\n/);
  assert.doesNotMatch(renderPrReadme(entry({}, ["a.jpg"]), prev), /Next/);
});

test("describe keeps the What and why section, strips comments and checklists, links issue numbers", () => {
  const repo = "https://github.com/o/r";
  const body = [
    "## What and why",
    "",
    "<!-- What this changes. -->",
    "Fixes the cars, see #12 and (#13).",
    "",
    "## Overview",
    "Heading inside",
    "",
    "## How it was checked",
    "",
    "- [x] `npm run verify` is green",
    "- [ ] more",
  ].join("\n");
  assert.equal(
    describe(body, repo),
    "Fixes the cars, see [#12](https://github.com/o/r/issues/12) and (#13).",
  );
});

test("describe without the template keeps the body, demotes headings, protects code and links", () => {
  const repo = "https://github.com/o/r";
  const body = [
    "# Title",
    "Closes #5, not [#6](http://x/6) or a/b#7 or `#8`.",
    "",
    "",
    "",
    "```sh",
    "# not a heading, #9",
    "```",
    "- [ ] todo",
    "- item",
  ].join("\r\n");
  assert.equal(
    describe(body, repo),
    [
      "### Title",
      "Closes [#5](https://github.com/o/r/issues/5), not [#6](http://x/6) or a/b#7 or `#8`.",
      "",
      "```sh",
      "# not a heading, #9",
      "```",
      "- item",
    ].join("\n"),
  );
  assert.equal(describe("<!-- only a comment -->", repo), "");
  // comments that rebuild each other, and one that never closes
  assert.equal(describe("a <!<!-- x -->-- b", repo), "a &lt;!-- b");
  assert.equal(
    describe("keep\n<!-- never closed\nhidden?", repo),
    "keep\n&lt;!-- never closed\nhidden?",
  );
  assert.equal(describe("###### deep", repo), "###### deep");
});

test("the week README lists PRs newest first, the newest three at full width", () => {
  const prs = [1, 2, 3, 4, 5].map((n) =>
    entry({ number: n, title: `p${n}`, mergedAt: `2026-12-1${n}T00:00:00Z` }, [
      `s${n}.jpg`,
      `t${n}.jpg`,
    ]),
  );
  const md = renderWeekReadme("2026-W51", prs);
  const order = [5, 4, 3, 2, 1].map((n) => md.indexOf(`#${n} p${n}`));
  assert.deepEqual(
    [...order].sort((a, b) => a - b),
    order,
  );
  for (const n of [5, 4, 3])
    assert.match(md, new RegExp(`<img src="pr-${n}-p${n}/s${n}\\.jpg" alt=`));
  for (const n of [2, 1])
    assert.match(
      md,
      new RegExp(`<img src="pr-${n}-p${n}/s${n}\\.jpg" width="320"`),
    );
  assert.doesNotMatch(md, /t\d\.jpg/);
  assert.match(md, /\[2 screenshots\]/);
  assert.match(
    renderWeekReadme("w", [entry({}, ["x.jpg"])]),
    /\[1 screenshot\]/,
  );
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

test("scanShots reads shots/<week>/pr-*/meta.json and sorted jpgs, skipping junk", () => {
  const root = mkdtempSync(join(tmpdir(), "merged-shots-"));
  try {
    const dir = join(root, prDir(pr()));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "meta.json"), JSON.stringify(pr()));
    writeFileSync(join(dir, "description.md"), "What it did");
    for (const f of ["b.jpg", "a.jpg", "README.md"])
      writeFileSync(join(dir, f), "x");
    const bad = join(root, "shots/2026-W51/pr-9-bad");
    mkdirSync(bad, { recursive: true });
    writeFileSync(join(bad, "meta.json"), "{not json");
    mkdirSync(join(root, "shots/notes"), { recursive: true });
    const found = scanShots(root);
    assert.equal(found.length, 1);
    assert.equal(found[0]?.number, 808);
    assert.deepEqual(found[0]?.images, ["a.jpg", "b.jpg"]);
    assert.equal(found[0]?.week, "2026-W51");
    assert.equal(found[0]?.description, "What it did");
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
    writeFileSync(join(dir, "meta.json"), JSON.stringify(pr()));
    for (const f of ["a.jpg", "b.jpg"]) writeFileSync(join(dir, f), "x");
    const older = pr({
      number: 5,
      title: "older",
      mergedAt: "2026-12-08T00:00:00Z",
    });
    const olderDir = join(root, prDir(older));
    mkdirSync(olderDir, { recursive: true });
    writeFileSync(join(olderDir, "meta.json"), JSON.stringify(older));
    writeFileSync(join(olderDir, "c.jpg"), "x");
    const wrong = join(root, "shots/2026-W51/pr-7-wrong");
    mkdirSync(wrong, { recursive: true });
    writeFileSync(join(wrong, "meta.json"), JSON.stringify({ number: "7" }));
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("writeIndexes writes the PR, week and root READMEs and skips a wrong meta.json", () => {
  withRepo((root) => {
    writeIndexes(root);
    const read = (path: string): string =>
      readFileSync(join(root, path), "utf8");
    assert.match(read(`${prDir(pr())}/README.md`), /!\[a\]\(a\.jpg\)/);
    // the chain reads both ways, across weeks
    assert.match(
      read(`${prDir(pr())}/README.md`),
      /Previous: \[#5 older\]\(\.\.\/\.\.\/2026-W50\/pr-5-older\/README\.md\)/,
    );
    assert.doesNotMatch(read(`${prDir(pr())}/README.md`), /Next/);
    assert.match(read("shots/2026-W50/pr-5-older/README.md"), /Next: \[#808 /);
    assert.doesNotMatch(
      read("shots/2026-W50/pr-5-older/README.md"),
      /Previous/,
    );
    assert.match(read("shots/2026-W51/README.md"), /#808/);
    assert.doesNotMatch(read("shots/2026-W51/README.md"), /#7 /);
    assert.match(
      read("README.md"),
      /\| \[2026-W51\]\(shots\/2026-W51\/\) \| 1 \|/,
    );
  });
});

/** The JSON `gh pr view` prints for PR 808. */
const raw = (over: Record<string, unknown> = {}): string =>
  JSON.stringify({
    number: 808,
    title: "fix(city): draw cars' full bodies",
    url: "https://github.com/o/r/pull/808",
    mergeCommit: { oid: "5a5fcf96eda135d016e75e20ebfab7a0f159983d" },
    mergedAt: "2026-12-15T04:29:56Z",
    headRefOid: "edabbd0f061428b88b4a0dd8a7c0d0f3f293fa66",
    body: "## What and why\n\nFixes #12.\n\n## How\n\n- [ ] x\n\nRefs #800",
    ...over,
  });

test("prepare replaces the PR's folder, writing meta.json and description.md", () => {
  withRepo((root) => {
    const rawPath = join(root, "raw.json");
    writeFileSync(rawPath, raw());
    // an old folder of the same PR under another slug goes away, PR 80 stays
    const stale = join(root, "shots/2026-W50/pr-808-old-title");
    mkdirSync(stale, { recursive: true });
    const other = join(root, "shots/2026-W50/pr-80-keep");
    mkdirSync(other, { recursive: true });
    const dir = prepare(rawPath, root);
    assert.equal(dir, prDir(pr()));
    assert.deepEqual(
      JSON.parse(readFileSync(join(root, dir, "meta.json"), "utf8")),
      { ...pr(), issues: [12, 800] },
    );
    assert.equal(
      readFileSync(join(root, dir, "description.md"), "utf8"),
      "Fixes [#12](https://github.com/o/r/issues/12).",
    );
    assert.deepEqual(readdirSync(join(root, dir)).sort(), [
      "description.md",
      "meta.json",
    ]);
    assert.equal(existsSync(stale), false);
    assert.equal(existsSync(other), true);
    writeFileSync(rawPath, raw({ mergedAt: null }));
    assert.throws(() => prepare(rawPath, root), /not a merged PR/);
  });
});

test("the command line prepares a PR's folder, builds the indexes and rejects bad input", () => {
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
    const rawPath = join(root, "raw.json");
    writeFileSync(rawPath, raw());
    assert.equal(run("prepare", rawPath, root).trim(), prDir(pr()));
    run("index", root);
    assert.match(readFileSync(join(root, "README.md"), "utf8"), /#808/);
    writeFileSync(rawPath, "{}");
    assert.throws(() => run("prepare", rawPath, root), /not a merged PR/);
    assert.throws(() => run("nonsense"), /usage/);
  });
});

test("classifyFiles sorts a folder listing into after images, before images and recordings", () => {
  assert.deepEqual(
    classifyFiles([
      "meta.json",
      "b.jpg",
      "a-before.jpg",
      "a.jpg",
      "clip.mp4",
      "README.md",
      "b-before.jpg",
    ]),
    {
      images: ["a.jpg", "b.jpg"],
      before: ["a-before.jpg", "b-before.jpg"],
      videos: ["clip.mp4"],
    },
  );
});

test("linkedIssues finds closing and referencing keywords, lists and ignores the rest", () => {
  const body = [
    "Closes #812",
    "refs #3, #4 and #5",
    "Fixes: #9. Related to #12",
    "see #77 and PR #808 itself, Closes #808",
    "<!-- Closes #999 -->",
  ].join("\n");
  assert.deepEqual(linkedIssues(body, 808), [3, 4, 5, 9, 12, 812]);
  assert.deepEqual(linkedIssues("nothing here #1"), []);
});

test("the PR README pairs a shot with main's before and lists issues and recordings", () => {
  const md = renderPrReadme(
    entry({ issues: [796, 812] }, ["a.jpg", "b.jpg"], "", {
      before: ["a-before.jpg", "orphan-before.jpg"],
      videos: ["tour 1.mp4"],
    }),
  );
  assert.match(
    md,
    /Issues: \[#796\]\(https:\/\/github\.com\/o\/r\/issues\/796\), \[#812\]\(https:\/\/github\.com\/o\/r\/issues\/812\)\n/,
  );
  assert.match(
    md,
    /\*\*a\*\*\n\n\| Before \| After \|\n\| --- \| --- \|\n\| <a href="a-before\.jpg"><img src="a-before\.jpg" width="320" alt="a"><\/a> \| <a href="a\.jpg"><img src="a\.jpg" width="320" alt="a"><\/a> \|/,
  );
  // no before: the single image with its caption
  assert.match(md, /!\[b\]\(b\.jpg\)\n\n\*b\*/);
  assert.doesNotMatch(md, /orphan/);
  assert.match(md, /## Recordings\n\n- \[tour 1\.mp4\]\(tour%201\.mp4\)\n/);
  assert.doesNotMatch(
    renderPrReadme(entry({}, ["a.jpg"])),
    /Recordings|Issues:/,
  );
});

test("scanShots tells before images and recordings from the shots", () => {
  withRepo((root) => {
    const dir = join(root, prDir(pr()));
    for (const f of ["a-before.jpg", "clip.mp4"])
      writeFileSync(join(dir, f), "x");
    const found = scanShots(root).find((p) => p.number === 808);
    assert.deepEqual(found?.images, ["a.jpg", "b.jpg"]);
    assert.deepEqual(found?.before, ["a-before.jpg"]);
    assert.deepEqual(found?.videos, ["clip.mp4"]);
  });
});
