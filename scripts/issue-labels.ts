// Checks an issue's labels against the required set in AGENTS.md ("Issues and
// pull requests"): a type, at least one area, and exactly one model, effort,
// priority and size. issue-labels.yml pipes the issue's label names in as a
// JSON array and posts what this prints as a comment, so agents fix their
// labels without anyone having to audit them:
//
//   gh api repos/<repo>/issues/<n> --jq '[.labels[].name]' \
//     | node --experimental-strip-types scripts/issue-labels.ts
//
// It prints nothing when every required label is there.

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
const EXACTLY_ONE: readonly string[] = ["model", "effort", "priority", "size"];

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

/** Narrows parsed stdin to a list of label names. */
function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

if (import.meta.main) {
  const parsed: unknown = JSON.parse(readFileSync(0, "utf8"));
  if (!isStringArray(parsed)) {
    throw new Error("expected a JSON array of label names on stdin");
  }
  const missing = missingLabels(parsed);
  if (missing.length > 0) console.log(commentBody(missing));
}
