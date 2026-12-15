// Builds the browsable screenshot gallery on dpologdvinity/daydaze-artifacts
// (merged-shots.yml, #812). Every merged PR gets a folder
// shots/<YYYY>-W<ww>/pr-<n>-<slug>/ holding its JPEGs, a pr.json and a README;
// each week folder and the repo root get an index. All the READMEs are
// rebuilt from what is on disk, so a rerun or a backfill never needs state.
//
//   node --experimental-strip-types scripts/merged-shots.ts path pr.json
//     prints the PR's folder (shots/<week>/pr-<n>-<slug>), relative to the repo
//   node --experimental-strip-types scripts/merged-shots.ts index <repo-dir>
//     rewrites every README under <repo-dir> from its shots/ folders

import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

/** What the workflow records about a merged PR (pr.json in its folder). */
export interface MergedPr {
  number: number;
  title: string;
  url: string;
  mergeSha: string;
  /** ISO 8601 UTC merge time. */
  mergedAt: string;
}

/** A PR found on disk: its metadata, week folder, folder name and JPEG names. */
export interface ShotPr extends MergedPr {
  week: string;
  dir: string;
  images: string[];
}

const DAY_MS = 86_400_000;
/** How many recent PRs the root README shows. */
const LATEST = 10;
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

/** A clickable thumbnail of a PR's first image; `base` is the path to its folder. */
function thumb(pr: ShotPr, base: string): string {
  const first = pr.images[0];
  if (first === undefined) return "";
  const dir = `${base}${encodeURIComponent(pr.dir)}/`;
  return `<a href="${dir}"><img src="${dir}${encodeURIComponent(first)}" width="${THUMB}" alt="${first}"></a>`;
}

/** README of one PR's folder: title, merge details, every image with a caption. */
export function renderPrReadme(
  pr: MergedPr,
  images: readonly string[],
): string {
  const shots = images.map((file) => {
    const name = file.replace(/\.[^.]+$/, "");
    return `![${name}](${encodeURIComponent(file)})\n\n*${name}*`;
  });
  return [
    `# ${link(pr)}`,
    "",
    `Merged ${stamp(pr.mergedAt)} as \`${pr.mergeSha.slice(0, 7)}\`. [All weeks](../../../README.md)`,
    "",
    ...shots.flatMap((s) => [s, ""]),
  ].join("\n");
}

/** README of one week folder: every PR that week, newest first. */
export function renderWeekReadme(week: string, prs: readonly ShotPr[]): string {
  const rows = newestFirst(prs).flatMap((pr) => [
    `## ${link(pr)}`,
    "",
    `Merged ${stamp(pr.mergedAt)}. [${pr.images.length} ${pr.images.length === 1 ? "screenshot" : "screenshots"}](${encodeURIComponent(pr.dir)}/README.md)`,
    "",
    thumb(pr, ""),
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

/** Narrows parsed JSON to MergedPr. */
function isMergedPr(value: unknown): value is MergedPr {
  if (typeof value !== "object" || value === null) return false;
  const v: Record<string, unknown> = { ...value };
  return (
    typeof v.number === "number" &&
    typeof v.title === "string" &&
    typeof v.url === "string" &&
    typeof v.mergeSha === "string" &&
    typeof v.mergedAt === "string" &&
    !Number.isNaN(Date.parse(v.mergedAt))
  );
}

/** Subfolders of `dir`, sorted; empty when it is missing. */
function subdirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => statSync(join(dir, name)).isDirectory())
    .sort();
}

/**
 * Reads every shots/<week>/pr-*\/pr.json under `repo`. A folder with a missing
 * or malformed pr.json is skipped with a warning, so one bad commit cannot
 * block the index.
 */
export function scanShots(repo: string): ShotPr[] {
  const found: ShotPr[] = [];
  for (const week of subdirs(join(repo, "shots"))) {
    if (!/^\d{4}-W\d{2}$/.test(week)) continue;
    for (const dir of subdirs(join(repo, "shots", week))) {
      const folder = join(repo, "shots", week, dir);
      let meta: unknown;
      try {
        meta = JSON.parse(readFileSync(join(folder, "pr.json"), "utf8"));
      } catch {
        console.warn(`skipping ${folder}: no readable pr.json`);
        continue;
      }
      if (!isMergedPr(meta)) {
        console.warn(`skipping ${folder}: pr.json is not a merged PR`);
        continue;
      }
      const images = readdirSync(folder)
        .filter((f) => f.endsWith(".jpg"))
        .sort();
      found.push({ ...meta, week, dir, images });
    }
  }
  return found;
}

/** Rewrites the PR, week and root READMEs under `repo` from its folders. */
export function writeIndexes(repo: string): void {
  const prs = scanShots(repo);
  const weeks = new Set(prs.map((pr) => pr.week));
  for (const pr of prs) {
    writeFileSync(
      join(repo, "shots", pr.week, pr.dir, "README.md"),
      renderPrReadme(pr, pr.images),
    );
  }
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
  const [command, target] = args;
  if (command === "path" && target !== undefined) {
    const meta: unknown = JSON.parse(readFileSync(target, "utf8"));
    if (!isMergedPr(meta)) throw new Error(`${target} is not a merged PR`);
    console.log(prDir(meta));
  } else if (command === "index" && target !== undefined) {
    writeIndexes(target);
  } else {
    throw new Error("usage: merged-shots.ts path <pr.json> | index <repo-dir>");
  }
}

if (import.meta.main) {
  main(process.argv.slice(2));
}
