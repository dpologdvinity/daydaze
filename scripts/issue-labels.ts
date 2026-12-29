// Checks an issue's labels against the required set in AGENTS.md ("Issues and
// pull requests"): a type, at least one area, and exactly one model, effort,
// priority, size and status. issue-labels.yml pipes the issue's label names
// in as a JSON array and posts what this prints as a comment, so agents fix
// their labels without anyone having to audit them:
//
//   gh api repos/<repo>/issues/<n> --jq '[.labels[].name]' \
//     | node --experimental-strip-types scripts/issue-labels.ts
//
// It prints nothing when every required label is there. With `--stale` it
// instead reads {"labels": [...], "events": [{"label", "at", "id"}]} (the
// issue's labels and its "labeled" events) and prints the labels to remove,
// one per line: in each one-only group, every label but the one added last.

import { readFileSync } from "node:fs";

/** Labels that say what kind of issue it is; at least one is required. */
const TYPES: readonly string[] = [
  "bug",
  "enhancement",
  "documentation",
  "security",
  "performance",
];

/** Label prefixes that need exactly one label each. */
const EXACTLY_ONE: readonly string[] = [
  "model",
  "effort",
  "priority",
  "size",
  "status",
];

/** The one-only group a label belongs to, if any (its prefix before ": "). */
function groupOf(label: string): string | undefined {
  return EXACTLY_ONE.find((prefix) => label.startsWith(`${prefix}: `));
}

/**
 * When a label was added to the issue (a "labeled" event). `at` is GitHub's
 * timestamp, in whole seconds; `id` is the event's id, which GitHub assigns in
 * increasing order, so it breaks ties within one second.
 */
export interface LabelEvent {
  label: string;
  at: string;
  id?: number;
}

/** Orders two additions: negative when `a` came first. */
function compareEvents(a: LabelEvent, b: LabelEvent): number {
  if (a.at !== b.at) return a.at < b.at ? -1 : 1;
  return (a.id ?? 0) - (b.id ?? 0);
}

/**
 * The labels to remove so each one-only group keeps just the label added last
 * (by its latest "labeled" event). It depends only on the issue's history, not
 * on which event triggered the run, and always leaves one label per group.
 */
export function staleLabels(
  names: readonly string[],
  events: readonly LabelEvent[],
): string[] {
  const none: LabelEvent = { label: "", at: "", id: -1 };
  const lastAdded = (label: string): LabelEvent =>
    events
      .filter((e) => e.label === label)
      .reduce((latest, e) => (compareEvents(e, latest) > 0 ? e : latest), none);
  const stale: string[] = [];
  for (const group of EXACTLY_ONE) {
    const inGroup = names.filter((n) => groupOf(n) === group);
    if (inGroup.length < 2) continue;
    // latest addition wins; without events, the last label listed does
    const keep = inGroup.reduce((best, n) =>
      compareEvents(lastAdded(n), lastAdded(best)) >= 0 ? n : best,
    );
    stale.push(...inGroup.filter((n) => n !== keep));
  }
  return stale;
}

/** One line per missing or doubled required label; empty when complete. */
export function missingLabels(names: readonly string[]): string[] {
  const missing: string[] = [];
  if (!names.some((n) => TYPES.includes(n))) {
    missing.push(`a type label (${TYPES.map((t) => `\`${t}\``).join(", ")})`);
  }
  if (!names.some((n) => n.startsWith("area: "))) {
    missing.push("at least one `area: *` label");
  }
  for (const prefix of EXACTLY_ONE) {
    const count = names.filter((n) => n.startsWith(`${prefix}: `)).length;
    if (count !== 1) {
      missing.push(`exactly one \`${prefix}: *\` label (has ${count})`);
    }
  }
  return missing;
}

/** Marks the workflow's comment so later runs can find, update or delete it. */
// (the CLI at the bottom reads stdin; with --stale it prints labels to remove)
export const MARKER = "<!-- issue-labels -->";

/** The comment that lists what is missing. */
export function commentBody(missing: readonly string[]): string {
  return [
    MARKER,
    'This issue is missing labels that every issue needs (see "Issues and pull requests" in AGENTS.md; `gh label list` describes each):',
    "",
    ...missing.map((m) => `- ${m}`),
    "",
    "This comment goes away once they are added.",
  ].join("\n");
}

/** Narrows one entry of the `--stale` input's events. */
export function isLabelEvent(value: unknown): value is LabelEvent {
  return (
    typeof value === "object" &&
    value !== null &&
    "label" in value &&
    typeof value.label === "string" &&
    "at" in value &&
    typeof value.at === "string" &&
    (!("id" in value) || typeof value.id === "number")
  );
}

/** Narrows parsed stdin for `--stale`. */
export function isStaleInput(
  value: unknown,
): value is { labels: string[]; events: LabelEvent[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "labels" in value &&
    isStringArray(value.labels) &&
    "events" in value &&
    Array.isArray(value.events) &&
    value.events.every(isLabelEvent)
  );
}

/** Narrows parsed stdin to a list of label names. */
export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

if (import.meta.main) {
  const parsed: unknown = JSON.parse(readFileSync(0, "utf8"));
  if (process.argv.includes("--stale")) {
    if (!isStaleInput(parsed)) {
      throw new Error('expected {"labels": [...], "events": [...]} on stdin');
    }
    for (const label of staleLabels(parsed.labels, parsed.events)) {
      console.log(label);
    }
  } else {
    if (!isStringArray(parsed)) {
      throw new Error("expected a JSON array of label names on stdin");
    }
    const missing = missingLabels(parsed);
    if (missing.length > 0) console.log(commentBody(missing));
  }
}
