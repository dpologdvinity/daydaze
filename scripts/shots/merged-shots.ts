// Builds the browsable screenshot gallery on dpologdvinity/daydaze-artifacts
// (merged-shots.yml, #812). Every merged PR gets a folder
// shots/<YYYY>-W<ww>/pr-<n>-<slug>/ holding its JPEGs, a meta.json, a
// description.md, before/after pairs (`<name>-before.jpg` beside `<name>.jpg`),
// recordings (MP4) and a README that links the previous and next PR; each week
// folder and the repo root get an index. All the READMEs are rebuilt from what
// is on disk, so a rerun or a backfill never needs state.
//
//   node --experimental-strip-types scripts/shots/merged-shots.ts prepare raw.json <repo-dir>
//     raw.json is `gh pr view --json number,title,url,mergeCommit,mergedAt,headRefOid,body`;
//     replaces the PR's folder with an empty one holding meta.json and
//     description.md, and prints its path relative to <repo-dir>
//   node --experimental-strip-types scripts/shots/merged-shots.ts index <repo-dir>
//     rewrites every README under <repo-dir> from its shots/ folders

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

/** What is recorded about a merged PR (meta.json in its folder). */
export interface MergedPr {
  number: number;
  title: string;
  url: string;
  /** ISO 8601 UTC merge time. */
  mergedAt: string;
  mergeCommit: string;
  headSha: string;
  /** Issues the body says it closes or refs; absent in folders made before. */
  issues?: number[];
}

/** A PR found on disk: its metadata, week folder, folder name, files and description. */
export interface ShotPr extends MergedPr {
  week: string;
  dir: string;
  /** The "after" JPEGs, sorted. */
  images: string[];
  /** `<name>-before.jpg` files: main's shot of the same name before the merge. */
  before: string[];
  /** MP4 recordings of the PR's branch. */
  videos: string[];
  /** The PR description as Markdown (description.md), possibly empty. */
  description: string;
}

/** Milliseconds in a day, for the ISO-week arithmetic. */
const DAY_MS = 86_400_000;
/** How many recent PRs the root README shows. */
const LATEST = 10;
/** How many of a week's newest PRs open at full width. */
const FULL_WIDTH = 3;
/** Thumbnail width in the indexes. */
const THUMB = 320;

/**
 * ISO 8601 week id ("2026-W51") of a UTC instant: weeks start Monday and
 * belong to the year of their Thursday, which also fixes week 1.
 */
export function weekId(date: Date): string {
  const day = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  const mondayBased = (new Date(day).getUTCDay() + 6) % 7;
  const thursday = new Date(day + (3 - mondayBased) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const dayOfYear = (thursday.getTime() - Date.UTC(year, 0, 1)) / DAY_MS;
  const week = Math.floor(dayOfYear / 7) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** Kebab-case slug of a PR title, at most 40 characters, never empty. */
export function slugify(title: string, max = 40): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, max)
    .replace(/-+$/, "");
  return slug === "" ? "pr" : slug;
}

/** Folder name of a PR inside its week: pr-<n>-<slug>. */
function dirName(pr: MergedPr): string {
  return `pr-${pr.number}-${slugify(pr.title)}`;
}

/** Repo-relative folder of a PR: shots/<week>/pr-<n>-<slug>. */
export function prDir(pr: MergedPr): string {
  return `shots/${weekId(new Date(pr.mergedAt))}/${dirName(pr)}`;
}

/** Escapes Markdown and HTML metacharacters so a PR title renders literally. */
function esc(text: string): string {
  return text.replace(/[\\`*_[\]<>|]/g, (c) => `\\${c}`);
}

/** "2026-12-15 04:29 UTC" */
function stamp(iso: string): string {
  return `${new Date(iso).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** "[#808 title](pr url)" */
function link(pr: MergedPr): string {
  return `[#${pr.number} ${esc(pr.title)}](${pr.url})`;
}

/** Orders newest merge first, ties by PR number. */
function newestFirst(prs: readonly ShotPr[]): ShotPr[] {
  return [...prs].sort(
    (a, b) =>
      Date.parse(b.mergedAt) - Date.parse(a.mergedAt) || b.number - a.number,
  );
}

/**
 * A clickable image of a PR's first shot; `base` is the path to its folder.
 * Thumbnails are THUMB wide, `full` ones take the page width.
 */
function thumb(pr: ShotPr, base: string, full = false): string {
  const first = pr.images[0];
  if (first === undefined) return "";
  const dir = `${base}${encodeURIComponent(pr.dir)}/`;
  const width = full ? "" : ` width="${THUMB}"`;
  return `<a href="${dir}"><img src="${dir}${encodeURIComponent(first)}"${width} alt="${first}"></a>`;
}

/** Deletes HTML comments until none are left: removing one can join another. */
function stripComments(text: string): string {
  let out = text;
  for (let before = ""; before !== out;) {
    before = out;
    out = out.replace(/<!--[\s\S]*?-->/g, "");
  }
  return out;
}

/**
 * Issue numbers a PR body links with a closing or referencing keyword
 * ("Closes #5", "Refs #6, #7"), sorted and without repeats.
 */
export function linkedIssues(body: string, self = 0): number[] {
  const found = new Set<number>();
  const groups = stripComments(body).matchAll(
    /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|refs?|related to|part of)\b:?\s+((?:#\d+(?:\s*(?:,|and|&)\s*)?)+)/gi,
  );
  for (const [, list] of groups) {
    for (const [, n] of (list ?? "").matchAll(/#(\d+)/g)) {
      if (n !== undefined && Number(n) !== self) found.add(Number(n));
    }
  }
  return [...found].sort((a, b) => a - b);
}

/** What a PR folder's file names hold, by role. */
export interface FolderFiles {
  images: string[];
  before: string[];
  videos: string[];
}

/** Sorts a folder listing into after images, before images and recordings. */
export function classifyFiles(files: readonly string[]): FolderFiles {
  const sorted = [...files].sort();
  const isBefore = (f: string): boolean => f.endsWith("-before.jpg");
  return {
    images: sorted.filter((f) => f.endsWith(".jpg") && !isBefore(f)),
    before: sorted.filter(isBefore),
    videos: sorted.filter((f) => f.endsWith(".mp4")),
  };
}

/** The file name without its extension. */
function stem(file: string): string {
  return file.replace(/\.[^.]+$/, "");
}

/** One PR image as Markdown: a before/after table when a before exists. */
function renderShot(file: string, before: readonly string[]): string {
  const name = stem(file);
  const after = encodeURIComponent(file);
  const old = `${name}-before.jpg`;
  if (!before.includes(old)) return `![${name}](${after})\n\n*${name}*`;
  const cell = (img: string): string =>
    `<a href="${img}"><img src="${img}" width="${THUMB}" alt="${name}"></a>`;
  return [
    `**${name}**`,
    "",
    "| Before | After |",
    "| --- | --- |",
    `| ${cell(encodeURIComponent(old))} | ${cell(after)} |`,
  ].join("\n");
}

/**
 * The part of a PR body worth showing: the "What and why" section when the
 * template was used, else everything, minus HTML comments and checklists.
 * Headings move down two levels so they sit under the README's own, and bare
 * `#n` references become links to the code repo (`repoUrl`), because on the
 * artifacts repo they would point at its own issues. Code fences are left
 * alone.
 */
export function describe(body: string, repoUrl: string): string {
  // a lone `<!--` left after stripping would hide the rest of the README,
  // so it is shown as text, escaped, not deleted: deleting could join the
  // pieces into a new `<!--`
  const text = stripComments(body.replace(/\r\n/g, "\n"));
  const lines = text.replace(/<!--/g, "&lt;!--").split("\n");
  const start = lines.findIndex((l) =>
    /^#{1,6}\s*what and why\s*$/i.test(l.trim()),
  );
  let picked = lines;
  if (start >= 0) {
    const rest = lines.slice(start + 1);
    const end = rest.findIndex((l) => /^#{1,6}\s/.test(l));
    picked = end < 0 ? rest : rest.slice(0, end);
  }
  const out: string[] = [];
  let fenced = false;
  for (const line of picked) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      out.push(line);
    } else if (fenced) {
      out.push(line);
    } else if (!/^\s*[-*+]\s+\[[ xX]\]/.test(line)) {
      out.push(
        line
          .replace(
            /^(#{1,6})(\s)/,
            (_m, hashes: string, space: string) =>
              `${"#".repeat(Math.min(6, hashes.length + 2))}${space}`,
          )
          .replace(
            /(^|[^\w&/[(#`])#(\d+)\b/g,
            (_m, before: string, n: string) =>
              `${before}[#${n}](${repoUrl}/issues/${n})`,
          ),
      );
    }
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Link to another PR's gallery README, from inside a PR folder. */
function galleryLink(label: string, pr: ShotPr): string {
  return `${label}: [#${pr.number} ${esc(pr.title)}](../../${pr.week}/${encodeURIComponent(pr.dir)}/README.md)`;
}

/**
 * README of one PR's folder: title, plain URL, merge details, the previous and
 * next PR in merge order, what the PR did, then every image with a caption.
 */
export function renderPrReadme(
  pr: ShotPr,
  previous?: ShotPr,
  next?: ShotPr,
): string {
  const shots = pr.images.map((file) => renderShot(file, pr.before));
  const issues = (pr.issues ?? []).map(
    (n) => `[#${n}](${repoUrl(pr)}/issues/${n})`,
  );
  const chain = [
    previous && galleryLink("Previous", previous),
    next && galleryLink("Next", next),
  ].filter((part): part is string => part !== undefined);
  return [
    `# ${link(pr)}`,
    "",
    pr.url,
    "",
    `Merged ${stamp(pr.mergedAt)} as \`${pr.mergeCommit.slice(0, 7)}\`. [All weeks](../../../README.md)`,
    "",
    ...(issues.length > 0 ? [`Issues: ${issues.join(", ")}`, ""] : []),
    ...(chain.length > 0 ? [chain.join(" | "), ""] : []),
    ...(pr.description === ""
      ? []
      : ["## What this PR did", "", pr.description, ""]),
    "## Screenshots",
    "",
    ...shots.flatMap((s) => [s, ""]),
    ...(pr.videos.length > 0
      ? [
          "## Recordings",
          "",
          ...pr.videos.map((v) => `- [${v}](${encodeURIComponent(v)})`),
          "",
        ]
      : []),
  ].join("\n");
}

/**
 * README of one week folder: every PR that week, newest first. The newest
 * FULL_WIDTH open at full width, the rest are thumbnails.
 */
export function renderWeekReadme(week: string, prs: readonly ShotPr[]): string {
  const rows = newestFirst(prs).flatMap((pr, i) => [
    `## ${link(pr)}`,
    "",
    `Merged ${stamp(pr.mergedAt)}. [${pr.images.length} ${pr.images.length === 1 ? "screenshot" : "screenshots"}](${encodeURIComponent(pr.dir)}/README.md)`,
    "",
    thumb(pr, "", i < FULL_WIDTH),
    "",
  ]);
  return [`# ${week}`, "", "[All weeks](../../README.md)", "", ...rows].join(
    "\n",
  );
}

/** Root README: weeks newest first with PR counts, then the latest PRs. */
export function renderRootReadme(prs: readonly ShotPr[]): string {
  const counts = new Map<string, number>();
  for (const pr of prs) counts.set(pr.week, (counts.get(pr.week) ?? 0) + 1);
  const weeks = [...counts].sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0));
  const latest = newestFirst(prs)
    .slice(0, LATEST)
    .flatMap((pr) => [
      `### ${link(pr)}`,
      "",
      `Merged ${stamp(pr.mergedAt)}`,
      "",
      thumb(pr, `shots/${pr.week}/`),
      "",
    ]);
  return [
    "# daydaze-artifacts",
    "",
    "Permanent archive of Daydaze CI screenshots and recordings.",
    "Screenshots of every merged PR are committed here by week and PR, and",
    "every CI run is also kept as a [release](https://github.com/dpologdvinity/daydaze-artifacts/releases).",
    "",
    "## Weeks",
    "",
    "| Week | PRs |",
    "| --- | --- |",
    ...weeks.map(([week, n]) => `| [${week}](shots/${week}/) | ${n} |`),
    "",
    `## Latest ${LATEST} PRs`,
    "",
    ...latest,
  ].join("\n");
}

/** Parsed JSON as a string-keyed record, or undefined when it is not an object. */
function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null ? { ...value } : undefined;
}

/** Narrows parsed JSON to MergedPr. */
function isMergedPr(value: unknown): value is MergedPr {
  const v = asRecord(value);
  return (
    v !== undefined &&
    typeof v.number === "number" &&
    typeof v.title === "string" &&
    typeof v.url === "string" &&
    typeof v.mergeCommit === "string" &&
    typeof v.headSha === "string" &&
    (v.issues === undefined ||
      (Array.isArray(v.issues) &&
        v.issues.every((n) => typeof n === "number"))) &&
    typeof v.mergedAt === "string" &&
    !Number.isNaN(Date.parse(v.mergedAt))
  );
}

/** The PR page URL without its /pull/<n> tail: the code repo's address. */
// (used by prepare and the PR README for issue links)
function repoUrl(pr: MergedPr): string {
  return pr.url.replace(/\/pull\/\d+$/, "");
}

/**
 * Starts a PR's folder from `gh pr view --json number,title,url,mergeCommit,
 * mergedAt,headRefOid,body` output: removes any earlier folder of that PR
 * (a rerun, or a renamed title), writes meta.json and description.md, and
 * returns the folder relative to `repo`. Throws when the PR is not merged.
 */
export function prepare(rawPath: string, repo: string): string {
  const raw = asRecord(JSON.parse(readFileSync(rawPath, "utf8")));
  const commit = asRecord(raw?.mergeCommit);
  if (
    raw === undefined ||
    typeof raw.mergedAt !== "string" ||
    typeof commit?.oid !== "string"
  ) {
    throw new Error(`${rawPath} is not a merged PR`);
  }
  const meta = {
    number: raw.number,
    title: raw.title,
    url: raw.url,
    mergedAt: raw.mergedAt,
    mergeCommit: commit.oid,
    headSha: raw.headRefOid,
    issues: linkedIssues(
      typeof raw.body === "string" ? raw.body : "",
      Number(raw.number),
    ),
  };
  if (!isMergedPr(meta)) throw new Error(`${rawPath} is not a merged PR`);
  for (const week of subdirs(join(repo, "shots"))) {
    for (const dir of subdirs(join(repo, "shots", week))) {
      if (dir.startsWith(`pr-${meta.number}-`)) {
        rmSync(join(repo, "shots", week, dir), { recursive: true });
      }
    }
  }
  const dir = prDir(meta);
  mkdirSync(join(repo, dir), { recursive: true });
  writeFileSync(join(repo, dir, "meta.json"), JSON.stringify(meta));
  const body = typeof raw.body === "string" ? raw.body : "";
  writeFileSync(
    join(repo, dir, "description.md"),
    describe(body, repoUrl(meta)),
  );
  return dir;
}

/** Subfolders of `dir`, sorted; empty when it is missing. */
function subdirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => statSync(join(dir, name)).isDirectory())
    .sort();
}

/**
 * Reads every shots/<week>/pr-*\/meta.json under `repo`. A folder with a
 * missing or malformed meta.json is skipped with a warning, so one bad commit
 * cannot block the index.
 */
export function scanShots(repo: string): ShotPr[] {
  const found: ShotPr[] = [];
  for (const week of subdirs(join(repo, "shots"))) {
    if (!/^\d{4}-W\d{2}$/.test(week)) continue;
    for (const dir of subdirs(join(repo, "shots", week))) {
      const folder = join(repo, "shots", week, dir);
      let meta: unknown;
      try {
        meta = JSON.parse(readFileSync(join(folder, "meta.json"), "utf8"));
      } catch {
        console.warn(`skipping ${folder}: no readable meta.json`);
        continue;
      }
      if (!isMergedPr(meta)) {
        console.warn(`skipping ${folder}: meta.json is not a merged PR`);
        continue;
      }
      const { images, before, videos } = classifyFiles(readdirSync(folder));
      const descriptionPath = join(folder, "description.md");
      const description = existsSync(descriptionPath)
        ? readFileSync(descriptionPath, "utf8")
        : "";
      found.push({ ...meta, week, dir, images, before, videos, description });
    }
  }
  return found;
}

/** Rewrites the PR, week and root READMEs under `repo` from its folders. */
export function writeIndexes(repo: string): void {
  const prs = scanShots(repo);
  const weeks = new Set(prs.map((pr) => pr.week));
  // oldest first, so each README links its neighbors in merge order
  const chain = newestFirst(prs).reverse();
  chain.forEach((pr, i) => {
    writeFileSync(
      join(repo, "shots", pr.week, pr.dir, "README.md"),
      renderPrReadme(pr, chain[i - 1], chain[i + 1]),
    );
  });
  for (const week of weeks) {
    writeFileSync(
      join(repo, "shots", week, "README.md"),
      renderWeekReadme(
        week,
        prs.filter((pr) => pr.week === week),
      ),
    );
  }
  writeFileSync(join(repo, "README.md"), renderRootReadme(prs));
}

/** Command line entry: see the header. */
function main(args: readonly string[]): void {
  const [command, first, second] = args;
  if (command === "prepare" && first !== undefined && second !== undefined) {
    console.log(prepare(first, second));
  } else if (command === "index" && first !== undefined) {
    writeIndexes(first);
  } else {
    throw new Error(
      "usage: merged-shots.ts prepare <raw.json> <repo-dir> | index <repo-dir>",
    );
  }
}

if (import.meta.main) {
  main(process.argv.slice(2));
}
