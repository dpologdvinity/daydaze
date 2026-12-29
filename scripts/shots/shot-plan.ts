// The screenshot token language (scripts/shots/screenshots.ts and screenshots.yml).
// `shots` is a space-separated list of tokens, each one of:
//
//   yacht                       a registry name (SHOTS in screenshots.ts)
//   room=city&at=10,5&yaw=1.57  a raw query, any client URL flags (has "=")
//   all-rooms                   a preset: room=<id> for every room
//   all-spots                   a preset: spot=<id>&view=full for every door
//   tour                        all-rooms, all-spots and the shots a PR can attach
//
// A query token may carry script-only params, stripped before the page loads:
//   name=<slug>   the output file name (else a slug of the query)
//   turn=N        N shots at evenly spaced yaws, named <slug>-NN (needs at= or spot=)
//   w=..&h=..     the viewport, e.g. w=1920&h=1080 with quality=high for docs
//
// For the workflow, `scripts/shots/screenshots.ts --matrix "<tokens>" <shards>`
// prints the shards (it owns the registry), and
//   node --experimental-strip-types scripts/shots/shot-plan.ts --gallery <dir> <ref> <sha> [base]
//     writes <dir>/README.md: a grid of <dir>/*.{png,jpg} with <dir>/stats.jsonl numbers;
//     with a base URL, prints the grid with absolute links instead (run summary, PR comment)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { mayEnter } from "../../src/game/core/age.ts";
import { BUILDINGS } from "../../src/game/city/layout.ts";
import { spotFor } from "../../src/game/city/spots.ts";
import { ROOMS, isRoomId } from "../../src/game/rooms.ts";

/** One shot to take: a registry name, or a query with its own name. */
export type PlannedShot = {
  name: string;
  /** The canonical token: expanding it again gives back this one shot. */
  token: string;
  /** Client URL flags, script-only params removed; absent for registry shots. */
  query?: string;
  viewport?: { width: number; height: number } | undefined;
  /** Render via the dev lineup page (lineup.html) instead of the main app. */
  lineup?: boolean | undefined;
};

/** Characters a query token may use: no spaces, quotes or shell globs. */
const QUERY_CHARS = /^[a-z0-9=&,.:_~-]+$/;
/** A shot's output name: lowercase words joined by hyphens. */
const NAME = /^[a-z0-9-]+$/;
/** Most yaw steps one `turn=` may request. */
const MAX_TURN = 36;

/** The preset tokens, expanded to query tokens. */
function preset(token: string, extra: readonly string[]): string[] | null {
  const rooms = () =>
    Object.keys(ROOMS)
      .filter(isRoomId)
      // 18+ venues stay out of the public gallery
      .filter((id) => mayEnter(id, false))
      .map((id) => `name=tour-room-${id}&room=${id}`);
  const spots = () =>
    BUILDINGS.filter((b) => b.door).map(
      (b) => `name=tour-spot-${b.id}&spot=${b.id}&view=full`,
    );
  if (token === "all-rooms") return rooms();
  if (token === "all-spots") return spots();
  if (token === "tour") return [...rooms(), ...spots(), ...extra];
  return null;
}

/** File-name slug of a query (runs of other characters become one hyphen). */
const slug = (query: string) =>
  query.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** `key=value` pairs, in order; flag values never need escaping here. */
const join = (params: ReadonlyMap<string, string>) =>
  [...params].map(([k, v]) => `${k}=${v}`).join("&");

/** Every building id a `spot=` token accepts, sorted. */
export const spotIds = (): string[] => BUILDINGS.map((b) => b.id).sort();

/** The error for an unknown `spot=` id, naming the ids that contain it or are contained by it. */
export function unknownSpot(id: string): string {
  const close = spotIds().filter(
    (s) => id && (s.includes(id) || id.includes(s)),
  );
  const hint = close.length
    ? `did you mean: ${close.join(", ")}?`
    : "list ids with `node --experimental-strip-types scripts/shots/screenshots.ts --list-spots`";
  return `no building with id "${id}"; ${hint}`;
}

/** Canonical token for a shot: name, optional lineup flag, flags, viewport size (`size` is `&w=..&h=..` or empty). */
function formatShotQuery(
  name: string,
  query: string,
  lineup: boolean,
  size: string,
): string {
  const parts = [`name=${name}`];
  if (lineup) parts.push("lineup=1");
  parts.push(query);
  if (size) parts.push(size.slice(1));
  return parts.join("&");
}

/** Expands one query token; throws with the reason it is rejected. */
function expandQuery(token: string): PlannedShot[] {
  if (!QUERY_CHARS.test(token))
    throw new Error(`only [a-z0-9=&,.:_-] are allowed`);
  const params = new Map<string, string>();
  for (const pair of token.split("&")) {
    const match = /^([a-z][a-z0-9]*)=([^=]*)$/.exec(pair);
    if (!match?.[1]) throw new Error(`"${pair}" is not key=value`);
    params.set(match[1], match[2] ?? "");
  }
  const name = params.get("name");
  const turn = params.get("turn");
  const w = params.get("w");
  const h = params.get("h");
  const lineupRaw = params.get("lineup");
  if (lineupRaw !== undefined && lineupRaw !== "1")
    throw new Error("lineup must be 1");
  const lineup = lineupRaw === "1";
  for (const k of ["name", "turn", "w", "h", "lineup"]) params.delete(k);
  const query = join(params);
  if (!query) throw new Error("no client flags");
  const spot = params.has("spot") ? spotFor(params.get("spot") ?? "") : null;
  if (params.has("spot") && !spot)
    throw new Error(unknownSpot(params.get("spot") ?? ""));
  if (name !== undefined && !NAME.test(name))
    throw new Error(`name must be [a-z0-9-]`);
  let viewport: PlannedShot["viewport"];
  if (w !== undefined || h !== undefined) {
    const width = Number(w);
    const height = Number(h);
    const ok = (n: number) => Number.isInteger(n) && n >= 320 && n <= 3840;
    if (!ok(width) || !ok(height))
      throw new Error("w and h go together, 320 to 3840");
    viewport = { width, height };
  }
  const size = viewport ? `&w=${viewport.width}&h=${viewport.height}` : "";
  const base = name ?? slug(query);
  if (turn === undefined)
    return [
      {
        name: base,
        token: formatShotQuery(base, query, lineup, size),
        query,
        viewport,
        ...(lineup ? { lineup: true } : {}),
      },
    ];
  const n = Number(turn);
  if (!Number.isInteger(n) || n < 1 || n > MAX_TURN)
    throw new Error(`turn must be 1 to ${MAX_TURN}`);
  // the client reads yaw only with a spawn spot
  if (!params.has("at") && !params.has("spot"))
    throw new Error("turn needs at= or spot=");
  // from the given heading, else the spot's own, so -00 is the usual framing
  const start = Number(params.get("yaw") ?? spot?.yaw ?? 0);
  if (!Number.isFinite(start)) throw new Error("yaw is not a number");
  return Array.from({ length: n }, (_, i) => {
    const turned = new Map(params);
    turned.set("yaw", (start + (i * 2 * Math.PI) / n).toFixed(3));
    const q = join(turned);
    const shotName = `${base}-${String(i).padStart(2, "0")}`;
    return {
      name: shotName,
      token: formatShotQuery(shotName, q, lineup, size),
      query: q,
      viewport,
      ...(lineup ? { lineup: true } : {}),
    };
  });
}

/**
 * Expands shot tokens (presets, turns) into shots, first one per name.
 * Throws one error listing every unknown name or rejected token.
 */
export function expandShots(
  tokens: readonly string[],
  isRegistered: (name: string) => boolean,
  /** Registry names the tour also shoots (those pr-shots.ts can attach to a PR). */
  tourExtra: readonly string[] = [],
): PlannedShot[] {
  const shots = new Map<string, PlannedShot>();
  const errors: string[] = [];
  const add = (shot: PlannedShot) => {
    if (!shots.has(shot.name)) shots.set(shot.name, shot);
  };
  for (const token of tokens.flatMap((t) => preset(t, tourExtra) ?? [t])) {
    if (!token.includes("=")) {
      if (isRegistered(token)) add({ name: token, token });
      else errors.push(`${token}: no such shot or preset`);
      continue;
    }
    try {
      expandQuery(token).forEach(add);
    } catch (e) {
      errors.push(`${token}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (errors.length) throw new Error(`bad shots:\n  ${errors.join("\n  ")}`);
  return [...shots.values()];
}

/** Deals shots round-robin into at most `shards` non-empty chunks. */
export function shard(
  shots: readonly PlannedShot[],
  shards: number,
): string[][] {
  const n = Math.max(1, Math.min(Math.floor(shards) || 1, shots.length));
  const chunks: string[][] = Array.from({ length: n }, () => []);
  shots.forEach((s, i) => chunks[i % n]?.push(s.token));
  return chunks.filter((c) => c.length);
}

/** Renderer numbers screenshots.ts logs per shot (stats.jsonl lines). */
export type ShotStats = {
  name: string;
  quality?: "low" | "high" | "ultra";
  frames: number;
  calls: number;
  triangles: number;
  seconds: number;
};

/** Low-tier render budget per shot (matching AGENTS.md: under 250 calls, 600k triangles). */
export const LOW_CALL_BUDGET = 250;
export const LOW_TRI_BUDGET = 600_000;

/** Warning reasons for a shot: 0 frames on any tier, or over low-tier budget. */
function shotWarnings(name: string, s: ShotStats): string[] {
  const reasons: string[] = [];
  if (s.frames === 0) reasons.push("0 frames");
  const isLowTier =
    s.quality === "low" ||
    (s.quality === undefined &&
      !name.includes("quality-high") &&
      !name.includes("quality-ultra"));
  if (isLowTier && s.calls >= LOW_CALL_BUDGET)
    reasons.push(`${s.calls} calls (>=${LOW_CALL_BUDGET})`);
  if (isLowTier && s.triangles >= LOW_TRI_BUDGET)
    reasons.push(
      `${Math.round(s.triangles / 1000)}k tris (>=${LOW_TRI_BUDGET / 1000}k)`,
    );
  return reasons;
}

/** Gallery sections in order: a shot goes in the first group whose prefix its name has. */
const GROUPS: readonly { title: string; prefix: string }[] = [
  { title: "Rooms", prefix: "tour-room-" },
  { title: "City spots", prefix: "tour-spot-" },
  { title: "Other shots", prefix: "" },
];

/** Characters escaped before text goes into the gallery's inline HTML. */
const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  '"': "&quot;",
  "'": "&#39;",
  "<": "&lt;",
  ">": "&gt;",
};

/** Escapes `& " ' < >` for HTML attributes and text. */
function escapeHtml(value: string): string {
  return value.replace(/[&"'<>]/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

/** Visual diff classification against main's baseline screenshots. */
export interface ShotDiff {
  /** Shot name -> percentage of pixels changed beyond noise threshold. */
  changed: Readonly<Record<string, number>>;
  /** Shots visually identical to main's baseline. */
  unchanged: readonly string[];
  /** Shots with no matching baseline image on main. */
  added: readonly string[];
  /** Shot name -> matched baseline filename on main's screenshots branch. */
  baselines?: Readonly<Record<string, string>>;
}

/**
 * The gallery README: a two-column grid of images per group, with numbers.
 * `base` (a URL ending in `/`) makes the links absolute, for Markdown shown
 * away from the files. When `diff` is provided, visually unchanged shots are
 * omitted from the grid and listed once below it.
 */
export function galleryMarkdown(
  files: readonly string[],
  stats: readonly ShotStats[],
  meta: {
    ref: string;
    sha: string;
    repo: string;
    time: string;
    base?: string;
    diff?: ShotDiff;
  },
): string {
  const byName = new Map(stats.map((s) => [s.name, s]));
  const allImages = files.filter((f) => /\.(png|jpg)$/.test(f)).sort();
  const unchangedSet = new Set(meta.diff?.unchanged ?? []);
  const images = meta.diff
    ? allImages.filter((f) => !unchangedSet.has(f.replace(/\.(png|jpg)$/, "")))
    : allImages;
  const hidden = meta.diff
    ? allImages
        .map((f) => f.replace(/\.(png|jpg)$/, ""))
        .filter((name) => unchangedSet.has(name))
    : [];
  const warningsByName = new Map<string, string[]>();
  const warnings: { name: string; reasons: string[] }[] = [];
  for (const f of images) {
    const name = f.replace(/\.(png|jpg)$/, "");
    const s = byName.get(name);
    if (!s || warningsByName.has(name)) continue;
    const reasons = shotWarnings(name, s);
    if (reasons.length) {
      warningsByName.set(name, reasons);
      warnings.push({ name, reasons });
    }
  }
  const countNote = meta.diff
    ? `${images.length} changed/new of ${allImages.length} captured (${hidden.length} unchanged, hidden)`
    : `${images.length} images`;
  const lines = [
    `# Screenshots: ${meta.ref}`,
    "",
    `Commit [\`${meta.sha.slice(0, 7)}\`](https://github.com/${meta.repo}/commit/${meta.sha}), taken ${meta.time}. ${countNote}, low tier unless the name says otherwise.`,
  ];
  if (meta.diff && images.length === 0 && hidden.length > 0) {
    lines.push(
      "",
      `No visual change detected versus \`main\`. Identical shots hidden: ${hidden.map((n) => `\`${n}\``).join(", ")}.`,
    );
    return `${lines.join("\n")}\n`;
  }
  if (warnings.length) {
    const summary = warnings
      .map((w) => `\`${w.name}\` (${w.reasons.join(", ")})`)
      .join(", ");
    lines.push("", `⚠️ **Warnings (${warnings.length}):** ${summary}`);
  }
  // One grid cell: linked image, short label and render numbers, with a change note when diffed.
  const renderShotCell = (f: string, prefix: string) => {
    const name = f.replace(/\.(png|jpg)$/, "");
    const s = byName.get(name);
    const reasons = warningsByName.get(name);
    const badge = reasons ? ` ⚠️ ${reasons.join(", ")}` : "";
    const pct = meta.diff?.changed[name];
    const delta =
      pct !== undefined
        ? ` · ${pct}% changed`
        : meta.diff?.added.includes(name)
          ? " · new"
          : "";
    const rawDetail = s
      ? `${s.calls} calls, ${Math.round(s.triangles / 1000)}k triangles${delta}${badge}`
      : delta.slice(3);
    const detail = rawDetail ? ["<br>", escapeHtml(rawDetail)].join("") : "";
    const url = escapeHtml(`${meta.base ?? ""}${f}`);
    const alt = escapeHtml(name);
    const label = escapeHtml(name.slice(prefix.length));
    return [
      '<a href="',
      url,
      '"><img src="',
      url,
      '" alt="',
      alt,
      '"></a><br>`',
      label,
      "`",
      detail,
    ].join("");
  };
  const left = new Set(images);
  const baselineBase = meta.diff?.baselines
    ? `https://raw.githubusercontent.com/${meta.repo}/screenshots/main/`
    : undefined;
  for (const { title, prefix } of GROUPS) {
    const group = images.filter((f) => left.has(f) && f.startsWith(prefix));
    if (!group.length) continue;
    group.forEach((f) => left.delete(f));
    const hasPairs =
      baselineBase !== undefined &&
      group.some((f) => meta.diff?.baselines?.[f.replace(/\.(png|jpg)$/, "")]);
    if (hasPairs && baselineBase) {
      lines.push(
        "",
        `## ${title} (${group.length})`,
        "",
        "| Before (`main`) | After (PR) |",
        "| --- | --- |",
      );
      for (const f of group) {
        const name = f.replace(/\.(png|jpg)$/, "");
        const bFile = meta.diff?.baselines?.[name];
        const beforeUrl = bFile ? escapeHtml(baselineBase + bFile) : "";
        const beforeCell = bFile
          ? [
              '<a href="',
              beforeUrl,
              '"><img src="',
              beforeUrl,
              '" alt="',
              escapeHtml(name),
              ' (before)"></a><br>`',
              escapeHtml(name.slice(prefix.length)),
              "` (main)",
            ].join("")
          : "*(new shot)*";
        lines.push(`| ${beforeCell} | ${renderShotCell(f, prefix)} |`);
      }
      continue;
    }
    lines.push(
      "",
      `## ${title} (${group.length})`,
      "",
      "| | |",
      "| --- | --- |",
    );
    const cells = group.map((f) => renderShotCell(f, prefix));
    for (let i = 0; i < cells.length; i += 2)
      lines.push(`| ${cells[i]} | ${cells[i + 1] ?? ""} |`);
  }
  if (hidden.length) {
    lines.push(
      "",
      `Unchanged (identical to \`main\`, hidden): ${hidden.map((n) => `\`${n}\``).join(", ")}.`,
    );
  }
  return `${lines.join("\n")}\n`;
}

/** Parses stats.jsonl, skipping lines that are not ShotStats. */
export function parseStats(text: string): ShotStats[] {
  const out: ShotStats[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const v: unknown = JSON.parse(line);
      if (
        typeof v === "object" &&
        v !== null &&
        "name" in v &&
        typeof v.name === "string" &&
        "frames" in v &&
        typeof v.frames === "number" &&
        "calls" in v &&
        typeof v.calls === "number" &&
        "triangles" in v &&
        typeof v.triangles === "number" &&
        "seconds" in v &&
        typeof v.seconds === "number"
      )
        out.push({
          name: v.name,
          ...("quality" in v &&
          (v.quality === "low" || v.quality === "high" || v.quality === "ultra")
            ? { quality: v.quality }
            : {}),
          frames: v.frames,
          calls: v.calls,
          triangles: v.triangles,
          seconds: v.seconds,
        });
    } catch {
      // a half-written line from a killed shard: skip it
    }
  }
  return out;
}

/** Parses shot-diff.py's JSON report; undefined when it is malformed (the gallery then shows every shot). */
function parseDiff(text: string): ShotDiff | undefined {
  try {
    const v: unknown = JSON.parse(text);
    if (
      typeof v === "object" &&
      v !== null &&
      "changed" in v &&
      typeof v.changed === "object" &&
      v.changed !== null &&
      "unchanged" in v &&
      Array.isArray(v.unchanged) &&
      "added" in v &&
      Array.isArray(v.added)
    ) {
      const changed: Record<string, number> = {};
      for (const [k, val] of Object.entries(v.changed)) {
        if (typeof val === "number") changed[k] = val;
      }
      const unchanged = v.unchanged.filter(
        (x): x is string => typeof x === "string",
      );
      const added = v.added.filter((x): x is string => typeof x === "string");
      const baselines: Record<string, string> = {};
      if (
        "baselines" in v &&
        typeof v.baselines === "object" &&
        v.baselines !== null
      ) {
        for (const [k, val] of Object.entries(v.baselines)) {
          if (typeof val === "string") baselines[k] = val;
        }
      }
      return {
        changed,
        unchanged,
        added,
        ...(Object.keys(baselines).length ? { baselines } : {}),
      };
    }
  } catch {
    // malformed diff file: show all shots instead of dropping them
  }
  return undefined;
}

/** Render a gallery to README.md, or print it when links use a remote base. */
export function runGallery(argv: readonly string[]): boolean {
  const args = [...argv];
  let diffPath: string | undefined;
  const diffIdx = args.indexOf("--diff");
  if (diffIdx !== -1) {
    diffPath = args[diffIdx + 1];
    args.splice(diffIdx, 2);
  }
  const [mode, a = "", b = "", c = "", base] = args;
  if (mode === "--gallery") {
    let stats = "";
    try {
      stats = readFileSync(`${a}/stats.jsonl`, "utf8");
    } catch {
      // no stats: every shot failed before logging, show the images alone
    }
    let diff: ShotDiff | undefined;
    if (diffPath) {
      try {
        diff = parseDiff(readFileSync(diffPath, "utf8"));
      } catch {
        // missing diff file: show all images
      }
    }
    const md = galleryMarkdown(readdirSync(a), parseStats(stats), {
      ref: b,
      sha: c,
      repo: process.env.GITHUB_REPOSITORY ?? "dpologdvinity/daydaze",
      time: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
      ...(base === undefined ? {} : { base }),
      ...(diff === undefined ? {} : { diff }),
    });
    if (base) process.stdout.write(md);
    else writeFileSync(`${a}/README.md`, md);
    return true;
  }
  return false;
}

if (import.meta.main && !runGallery(process.argv.slice(2))) {
  console.error(
    "usage: shot-plan.ts --gallery <dir> <ref> <sha> [base] [--diff <diff.json>]",
  );
  process.exit(2);
}
