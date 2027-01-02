# scripts/ci

CI helper, check, selection, and artifact-archiving scripts. TypeScript scripts
run with `node --experimental-strip-types scripts/ci/<name>.ts`; the `*.test.ts`
files beside them run under `npm test`.

## Files

- **Quality checks:** `check-coverage.ts`, `check-cspell-words.ts`,
  `check-headers.ts`, `declared-deps.test.ts`, `eslint-ignores.test.ts`,
  `tsx-coverage.test.ts` (a child-run regression for original TSX coverage lines)
- **CI selection & workflows:** `autofix-scope.test.ts`, `catch-up-pick.sh`,
  `catch-up-pick.test.ts`, `behavior-fingerprint.ts`, `catch-up-tests.ts`, `docs-only.ts`,
  `gh-retry.test.ts`, `gh-watch-guard.test.ts`, `shard-durations.ts` (regenerates
  `e2e/config/test-durations.json`, the median per-test durations that balance the
  client and online shards; rerun it when shards drift)
- **Artifact archiving:** `archive-run.sh`, `archive-sweep.ts`
