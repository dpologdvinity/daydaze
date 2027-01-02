// Decides which browser suites a pull request may run without the
// `run-browser` label (docs/agents/README.md, "Runner budget"). Tests.yml's
// plan job reads the PR's changed files from stdin:
//
//   git diff --name-only origin/main...HEAD | node --experimental-strip-types scripts/ci/browser-infra.ts infra|online|sw
//
// It prints "true" or "false".
//   infra:  the change touches the test infrastructure itself (the e2e configs
//           and shared helpers, the browser suites' workflows and setup action,
//           the shard and selection scripts), so the suites must run to prove it.
//           Individual `e2e/*.spec.ts` files run on main after merge unless the
//           PR carries `run-browser`.
//   online: the change touches what the two-player suite exercises or runs on.
//   sw:     the change touches what the service-worker suite exercises or runs on.
// online and sw keep the path lists online-test.yml and sw-test.yml use for
// their push-to-main runs, so a labeled PR runs a suite only when its code
// changed, as before.

import { readFileSync } from "node:fs";

/** Test infrastructure: a change here can break the suites without touching the game. */
const INFRA: readonly RegExp[] = [
  /^e2e\/config\//,
  /^e2e\/(client-helpers|test-map|barista|dock|fishing|online\.teardown)\.ts$/,
  /^\.github\/workflows\/(playwright|online-test|sw-test)\.yml$/,
  /^\.github\/actions\//,
  /^playwright\.config\./,
  // the shard split, selection and retry helpers the configs and the plan job import
  /^scripts\/(shard|client-specs|select-tests|minigames-paths|retry-timeout)\.ts$/,
  /^scripts\/(pr-files|main-merged-only)\.sh$/,
  /^scripts\/ci\/(catch-up-pick|catch-up-tests|docs-only|browser-infra)\./,
];

/** Same list as online-test.yml's `paths:`. */
const ONLINE: readonly RegExp[] = [
  /^src\/net\//,
  /^server\//,
  /^e2e\/(online\.spec|online\.teardown)\.ts$/,
  /^e2e\/config\/playwright\.online\.config\.ts$/,
  /^(package\.json|package-lock\.json|\.nvmrc)$/,
  /^\.github\/actions\/install-chromium\//,
  /^\.github\/workflows\/online-test\.yml$/,
];

/** Same list as sw-test.yml's `paths:`. */
const SW: readonly RegExp[] = [
  /^public\/sw\.js$/,
  /^e2e\/sw\.spec\.ts$/,
  /^e2e\/config\/playwright\.sw\.config\.ts$/,
  /^vite\.config\.ts$/,
  /^(package\.json|package-lock\.json|\.nvmrc)$/,
  /^\.github\/actions\/install-chromium\//,
  /^\.github\/workflows\/sw-test\.yml$/,
];

/** The questions the CLI answers, each with the patterns that make it true. */
export const TOPICS = { infra: INFRA, online: ONLINE, sw: SW } as const;

/** True when any changed file matches one of `patterns`. */
export function touches(
  files: readonly string[],
  patterns: readonly RegExp[],
): boolean {
  return files
    .map((f) => f.trim())
    .filter(Boolean)
    .some((f) => patterns.some((re) => re.test(f)));
}

if (import.meta.main) {
  const topic = process.argv[2];
  if (topic !== "infra" && topic !== "online" && topic !== "sw") {
    throw new Error("usage: browser-infra.ts infra|online|sw < changed-files");
  }
  const files = readFileSync(0, "utf8").split("\n");
  console.log(String(touches(files, TOPICS[topic])));
}
