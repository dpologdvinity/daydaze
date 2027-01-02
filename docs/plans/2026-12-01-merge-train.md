# Merge train implementation plan

Status: done (PRs #688 cheaper catch-up runs, #697 the train, #718 recovery fix). The train is off until `MERGE_TRAIN_LIVE=true`. Task 4's screenshot carry-over (`scripts/shots/shot-carry-over.ts`) was removed when PR screenshots became non-blocking (#2300).

`tests/` is now `e2e/` (`e2e/test-map.ts`); the PR file helper is `scripts/pr-files.sh`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Land green PRs in the largest groups that can't affect each other,
checking each group's combination once, and re-test a PR only where what
landed could change its result.

**Architecture:** Pure TypeScript modules in `scripts/merge-train/` decide
everything (footprints, interaction, grouping, bisecting, resets) and are
unit-tested with `node --test`. A thin GitHub adapter and a shell group-check
feed them. `.github/workflows/merge-train.yml` runs a tick every 5 minutes and
releases a group by posting the required `merge-train` check run; GitHub's
auto-merge does the merging. Two existing workflows get cheaper catch-up runs.

**Tech Stack:** Node 26 `--experimental-strip-types`, `node:test`, GitHub
Actions, the `gh` CLI (REST and GraphQL), bash.

**Spec:** `docs/specs/2026-12-01-merge-train-design.md`

## Global Constraints

- Files start with a header comment like their neighbors (`npm run lint:headers`). American spelling.
- TypeScript strict: no `any`, no `as` where a type guard works, no `!`. Validate every JSON value from `gh` with a type guard (see `isEntry` in `scripts/select-tests.ts`).
- Scripts run as `node --experimental-strip-types scripts/...`; tests are `scripts/**/*.test.ts` (picked up by `npm test`).
- Reuse `selectTests`, `specImportClosure`, `readMap` (export it) from `scripts/select-tests.ts`, `isDocsOnly` from `scripts/ci/docs-only.ts`, and `pickShots`/`knownShots` from `scripts/shots/pr-shots.ts`. Don't copy their rules.
- The required check posted by the train is named exactly `merge-train`, created as a **check run** with the workflow's `GITHUB_TOKEN` (`checks: write`).
- `update-branch` uses `secrets.LANDER_TOKEN` (pushes by `GITHUB_TOKEN` start no CI). `automerge.yml` also arms auto-merge with it, so merges start push runs on main (#987).
- Exact independent-set search up to **20** candidates; greedy above.
- The group check runs the commands of the required `ci` jobs: `npm ci`, the `lint` job's steps, `npm run test:coverage`, `npm run build` and `npm run perf:budget` (not `npm run verify`). `check-group.sh` lists them and a test reads `ci.yml` to catch drift.
- A tick that hits a GitHub API error posts nothing and exits non-zero.
- The workflow has a `dry_run` input. In dry-run mode it logs every decision and posts nothing.
- Commits are Conventional Commits. Each PR updates `scripts/README.md` and `.github/workflows/README.md` rows for what it adds.

## Review Focus

- **Map gaps.** A PR touching `src/client/App.tsx`, which every test loads, must interact with every non-docs PR. Test: `interacts: a file every test loads interacts with any game change` (Task 1).
- **Docs-only PRs.** Two docs-only PRs that edit different files group together. Two that edit the same file don't. Test: `interacts: docs-only PRs group unless they share a file` (Task 1).
- **Over 300 changed files.** The compare API truncates its file list at 300. Treat a truncated list as touching everything. Test: `deltaFiles: a truncated compare means everything` (Task 6).
- **A PR pushed mid-tick.** If the head SHA changed between gathering and posting, post nothing for it. Test: `tick: skips a PR whose head moved` (Task 7).
- **A group member that stopped being mergeable after its success** (thread reopened, conflict). The next tick resets it to pending. Test: `staleSuccesses: resets a success whose main moved on` (Task 5).

---

## PR 1: cheaper catch-up runs

### Task 1: Footprints and interaction

**Files:**

- Create: `scripts/merge-train/interact.ts`
- Create: `scripts/merge-train/interact.test.ts`
- Modify: `scripts/select-tests.ts` (export `readMap`)

**Interfaces:**

- Consumes: `selectTests`, `TestMapEntry` and `readMap` from `scripts/select-tests.ts`; `isDocsOnly` from `scripts/ci/docs-only.ts`.
- Produces:
  - `interface Footprint { files: ReadonlySet<string>; game: boolean; tests: ReadonlySet<string> | "all" }`
  - `footprint(changed: readonly string[], added: ReadonlySet<string>, map: readonly TestMapEntry[], specImports: ReadonlySet<string>): Footprint`
  - `interacts(a: Footprint, b: Footprint): boolean`

`footprint` rules:

- `files` is every changed file.
- The map lookup skips four kinds of file: docs-only files, `*.test.ts(x)`, `tests/*.spec.ts`, and added files under `src/` or `public/` that no spec imports. Any other added file (a config such as `postcss.config.js`, which Vite loads without an import) stays in the lookup and gives `all`.
- `game` is true when any file is left after those skips.
- `tests` is `selectTests` over the files left: `all` becomes `"all"`, `none` becomes an empty set, and `some` becomes its titles.
- The `tests/*.spec.ts` exemption covers spec files only. Helpers like `tests/test-map.ts` still give `all`.

`interacts` is true in four cases:

- the two `files` sets overlap;
- `a.tests` is `"all"` and `b.game` is true;
- `b.tests` is `"all"` and `a.game` is true;
- the two `tests` sets share a title.

- [ ] **Step 1: Write the failing tests.** Use a `MAP` fixture like `select-tests.test.ts` (App.tsx loaded by every test). Name the tests and pin their assertions:
  - `interacts: disjoint game files with no shared test don't interact`: `zoo.ts` vs `lune.ts` gives `false`.
  - `interacts: a file every test loads interacts with any game change`: `App.tsx` vs `zoo.ts` gives `true`.
  - `interacts: docs-only PRs group unless they share a file`: `docs/a.md` vs `docs/b.md` gives `false`; `docs/a.md` vs `docs/a.md` gives `true`.
  - `interacts: docs-only never interacts with game code`: `README.md` vs `App.tsx` gives `false`.
  - `interacts: package.json interacts with every game change`: it gives `true` against `zoo.ts` and `false` against `docs/a.md`.
  - `footprint: added files don't force the full suite`: changed `[src/game/new.ts, src/game/zoo.ts]` with `new.ts` added gives `tests` equal to `{"the zoo's gate"}`.
  - `footprint: spec edits alone are not game code`: `[tests/client.spec.ts]` gives `game === false`.
  - `footprint: a spec helper still means all`: `[tests/test-map.ts]` gives `tests === "all"`.
- [ ] **Step 2:** Run `node --experimental-strip-types --test scripts/merge-train/interact.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `footprint` and `interacts` in `scripts/merge-train/interact.ts` and export `readMap` from `select-tests.ts`.
- [ ] **Step 4:** Run the same command. Expected: PASS. Then run `node --experimental-strip-types --test scripts/select-tests.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ci): footprints and interaction for the merge train`.

### Task 2: Catch-up browser selection

**Files:**

- Create: `scripts/ci/catch-up-tests.ts`
- Create: `scripts/ci/catch-up-tests.test.ts`
- Modify: `.github/workflows/playwright.yml` (the `plan` step's `main-merged-only` branch)
- Modify: `scripts/main-merged-only.sh` (comment only)

**Interfaces:**

- Consumes: `footprint` from Task 1; `selectTests`, `grepFor`, `readMap` and `specImportClosure` from `select-tests.ts`.
- Produces: `catchUpTests(pr: Footprint, delta: Footprint, own: Selection): Selection`.
  - If either footprint's `tests` is `"all"`, or the PR edits a `tests/*.spec.ts`, return `own` (the PR's normal selection).
  - If the delta changes a `tests/*.spec.ts` (an edited assertion no recorded file list shows), return every test the PR reaches. A title new in that spec isn't in the map; `main`'s full run covers it.
  - Otherwise return the intersection of the two `tests` sets: `none` if it is empty, else `some` with the titles sorted.
- CLI: `node --experimental-strip-types scripts/ci/catch-up-tests.ts <map-dir> <pr-files.txt> <delta-files.txt> <pr-added.txt>` prints `all`, `none` or a grep, like `select-tests.ts`.

**Workflow change:** where `main-merged-only.sh` is `true`, stop skipping and compute a selection instead:

- `p1` and `p2` are the head's parents.
- The PR's files come from `/tmp/changed.txt`.
- The delta runs from the main the PR was last tested against to the main this run tests against. The last tested main is the `base` of the newest `tested-base` artifact (Task 3) of a successful `Tests` run on `p1`, else the merge base of `p1` and `p2`. This run's main is the first parent of the test-merge commit (`$GITHUB_SHA`), which holds `p2` and may be newer. So a second catch-up that lands before the first one's run finishes is covered: only a head whose `p1` already has a successful `Tests` run takes this path. The files come from `gh api repos/$GH_REPO/compare/<base>...<tested main> --paginate`, listing each file's `filename` and its `previous_filename` for a rename. If that call returns 300 or more files, print `all` instead. `scripts/ci/catch-up-pick.sh` gathers this and `catch-up-tests.ts` decides.
- The PR's added files come from the pulls files API, entries with status `added`. Extend `scripts/pr-files.sh` with an `--added` flag.
- Feed the output into the existing `case "$pick"`.
- `minigames` keeps running in full on a catch-up. Delete its `main-merged-only` skip, which is the second block in the file (around line 185).

- [ ] **Step 1: Write the failing tests:**
  - `catchUpTests: no shared test means none`;
  - `catchUpTests: shared titles only`: PR `{a, b}` and delta `{b, c}` give `some ["b"]`;
  - `catchUpTests: all on either side falls back to the PR's own selection`.
- [ ] **Step 2:** Run `node --experimental-strip-types --test scripts/ci/catch-up-tests.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `catchUpTests` and the CLI, then edit `playwright.yml` and `pr-files.sh`.
- [ ] **Step 4:** Run the test (expected PASS), then `npx actionlint .github/workflows/playwright.yml` (expected no output).
- [ ] **Step 5:** Commit `feat(ci): catch-up merges re-run only the browser tests both sides reach`.

### Task 3: Record each Tests run's tested base

**Files:**

- Modify: `.github/workflows/playwright.yml` (`plan` job)

**Interfaces:**

- Produces: every pull_request `Tests` run uploads an artifact named `tested-base` (retention 30 days) holding one JSON line, `{"pr":N,"head":"<pr head sha>","base":"<main sha>"}`.
  - `base` is `gh api repos/$GH_REPO/commits/$GITHUB_SHA -q '.parents[0].sha'`, the first parent of the test-merge commit: the main this run's tests ran against, and the main a later catch-up delta starts from. A run that skipped the browser suites still records it. That is safe: the PR then reaches no recorded test (docs-only, or none loads its files) or needs all of them (Dependabot, a config), and a PR reaching no test has an empty catch-up selection whatever the base.
  - The same line goes into `$GITHUB_STEP_SUMMARY`.
  - Task 6 reads it.

- [ ] **Step 1:** Add the step after `scope` in `plan`, only when `github.event_name == 'pull_request'`, then add the `upload-artifact` step.
- [ ] **Step 2:** Run `npx actionlint .github/workflows/playwright.yml`. Expected: no output.
- [ ] **Step 3:** Commit `ci(tests): record the main each PR run tested against`.

### Task 4: Screenshot approval carries over

**Files:**

- Create: `scripts/shots/shot-carry-over.ts`
- Create: `scripts/shots/shot-carry-over.test.ts`
- Modify: `.github/workflows/pr-screenshots.yml` (`pick` and `gate` jobs, plus a new upload step)

**Interfaces:**

- Consumes: `pickShots` and `knownShots` from `scripts/shots/pr-shots.ts`.
- Produces:
  - `canCarryOver(input: { patchId: string; approved: ReadonlyArray<{ patchId: string; runId: number }>; prShots: readonly string[]; deltaShots: readonly string[] }): number | undefined`. It returns the run id of the approved run with the same `patchId`, or `undefined` if there is none or if `prShots` and `deltaShots` share a shot.
  - The artifact `shot-approval`, holding JSON `{"patchId":"…","shots":["…"]}`, uploaded by every `pr-screenshots` run whose `gate` passed with non-empty shots.

**Workflow change in `pick`:**

- When the head is a merge commit whose second parent is on `main` (the same test as `main-merged-only.sh`):
  - compute the PR's own patch id with `gh api -H 'Accept: application/vnd.github.diff' repos/$GH_REPO/compare/<merge-base>...<p1> | git patch-id --stable`, where `p1` is the head's first parent;
  - compute the delta shots by piping the files the merge brought in through `pickShots`;
  - list earlier successful `pr-screenshots` runs on the PR branch (`gh run list --workflow pr-screenshots.yml --branch <head ref> --status success`) and download their `shot-approval` artifacts.
- If `canCarryOver` returns a run id, output `carried=<id>`. `shots` and `review` are then skipped.
- `gate` passes when `carried` is set and prints `Approval carried over from run <id>`.

- [ ] **Step 1: Write the failing tests:**
  - `canCarryOver: same patch, delta shows none of the PR's shots`: returns the run id;
  - `canCarryOver: delta touches a PR shot`: returns `undefined`;
  - `canCarryOver: the PR's own diff changed`: returns `undefined`;
  - `canCarryOver: no approved runs`: returns `undefined`.
- [ ] **Step 2:** Run `node --experimental-strip-types --test scripts/shots/shot-carry-over.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `canCarryOver` with a CLI that reads a JSON input file and prints the run id or nothing. Then edit the workflow.
- [ ] **Step 4:** Run the test (expected PASS), then `npx actionlint .github/workflows/pr-screenshots.yml` (expected no output).
- [ ] **Step 5:** Commit `feat(ci): keep screenshot approval across catch-up merges that can't change the shots`.
- [ ] **Step 6: Land PR 1.**
  - Docs to update: `docs/agents/README.md` (screenshot review), the AGENTS.md line on main-only merges, and both README rows.
  - Open PR `feat(ci): cheaper catch-up runs for the merge train`, with `Refs #686`.
  - Verify on the PR itself: push a `git merge origin/main` commit. Its `plan` log must show a catch-up selection, and the `pick` log must show the carry-over decision.

## PR 2: the train

### Task 5: Grouping, bisecting and resets (pure)

**Files:**

- Create: `scripts/merge-train/plan.ts`
- Create: `scripts/merge-train/plan.test.ts`

**Interfaces:**

- Consumes: `Footprint` and `interacts` from Task 1.
- Produces:
  - `interface Candidate { number: number; headSha: string; readyAt: string; own: Footprint; delta: Footprint }`.
    - `delta` is the footprint of the files `main` gained since the PR's tested base.
    - `readyAt` is an ISO time; older is earlier.
  - `maxIndependentSet<T>(items: readonly T[], conflict: (a: T, b: T) => boolean): T[]`. `items` is sorted oldest first.
    - Up to 20 items it maximizes the size, then prefers the set whose oldest member is oldest, then the next, and so on (lexicographic by index).
    - Above 20 it is greedy: fewest conflicts first, then oldest.
  - `planTick(cands: readonly Candidate[], inFlight: boolean): { group: number[]; updates: number[] }`.
    - Fresh candidates are those where `!interacts(own, delta)`. `group` is the maximum independent set of the fresh ones under `interacts(own, own)`.
    - `updates` is filled only when `group` is empty and `!inFlight`. It is the maximum independent set of the stale ones under `interacts(own, own)`.
  - `resolveGroup(group: readonly number[], check: (prs: readonly number[]) => Promise<boolean>): Promise<{ land: number[]; fail: number[] }>`. The algorithm:

    ```text
    resolve(S): if check(S) → land S
                if |S| = 1 → fail S
                L = older ceil(|S|/2), R = rest
                rL = resolve(L); if rL.land ≠ ∅ → { land: rL.land, fail: rL.fail }   (R waits)
                rR = resolve(R); → { land: rR.land, fail: rL.fail ∪ rR.fail }
    ```

    Only one checked set ever lands, so the combination that lands is always exactly what was checked.

  - `staleSuccesses(successes: ReadonlyArray<{ number: number; checkedMain: string; group: number[] }>, mainSince: (sha: string) => number[]): number[]`.
    - `mainSince` returns the PR numbers merged into `main` after `sha`, with `-1` for a commit that isn't a PR merge.
    - The function returns every unmerged success that has a merge after its `checkedMain` that isn't from its own group.

- [ ] **Step 1: Write the failing tests:**
  - `maxIndependentSet: picks the largest set`: a path graph `1-2-3` gives `[1,3]`;
  - `maxIndependentSet: prefers older on a tie`: `1-2` gives `[1]`;
  - `maxIndependentSet: greedy past 20 stays independent`;
  - `planTick: the spec example`: candidates A to F where E interacts with A and F, and E and F share HUD tests, give `group` `[A,B,C,D,F]` and `updates` `[]`;
  - `planTick: stale PRs update only when nothing is in flight`;
  - `planTick: empty`;
  - `resolveGroup: green lands all`;
  - `resolveGroup: one bad PR in 4 fails it and lands the older green half`;
  - `resolveGroup: halves pass alone but not together lands only the older half`;
  - `staleSuccesses: resets a success whose main moved on`;
  - `staleSuccesses: keeps it while only its own group merged`.
- [ ] **Step 2:** Run `node --experimental-strip-types --test scripts/merge-train/plan.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. For the exact search, do branch and bound over items in index order, pruning when the current size plus the items left can't beat the best.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ci): merge train grouping and bisect`.

### Task 6: GitHub adapter

**Files:**

- Create: `scripts/merge-train/github.ts`
- Create: `scripts/merge-train/github.test.ts`
- Create: `scripts/merge-train/fixtures/` (recorded `gh` JSON)

**Interfaces:**

- Consumes: a runner, `type Gh = (args: readonly string[]) => Promise<string>`. Production uses `execFile("gh", …)`, and tests use fixtures.
- Produces:
  - `readyPrs(gh: Gh): Promise<ReadyPr[]>`, where `ReadyPr` is `{ number; headSha; headRef; readyAt; trainCheck?: { conclusion: "success" | "failure" | "pending"; checkedMain: string; group: number[] } }`.
    - It makes one GraphQL query for the open PRs to `main`: `isDraft`, `autoMergeRequest`, `mergeable`, `reviewThreads(isResolved)`, and the head's `statusCheckRollup` contexts.
    - A PR is ready when it is not a draft, auto-merge is requested, it is `MERGEABLE`, no thread is unresolved, and every required context except `merge-train` is `SUCCESS`.
    - It reads the required context names from `repos/{repo}/branches/main/protection/required_status_checks`.
    - `readyAt` is the latest `completedAt` among those contexts.
    - `checkedMain` and `group` come from the `merge-train` check run's `output.text`, stored as a JSON line.
  - `testedBase(gh: Gh, pr: number, headSha: string): Promise<string | undefined>` reads the newest `tested-base` artifact from Task 3 whose `head` matches.
  - `changedFiles(gh: Gh, base: string, head: string): Promise<string[] | "everything">` uses the compare API and returns `"everything"` at 300 or more files.
  - `prFiles(gh: Gh, pr: number): Promise<{ files: string[]; added: Set<string> }>`.
  - `postTrainCheck(gh: Gh, headSha: string, conclusion: "success" | "failure" | "neutral", summary: string, meta: { checkedMain: string; group: number[] }): Promise<void>`. Pending is a check run with `status: in_progress`.
  - `mainSince(gh: Gh, sha: string): Promise<number[]>`.
  - `updateBranch(gh: Gh, pr: number, expectedHead: string): Promise<void>` runs `gh api -X PUT repos/{repo}/pulls/N/update-branch -f expected_head_sha=…`.

- [ ] **Step 1: Write the failing tests against fixtures:**
  - `readyPrs: filters drafts, conflicts, open threads and red checks`;
  - `readyPrs: rejects malformed JSON` (it throws);
  - `deltaFiles: a truncated compare means everything`;
  - `testedBase: picks the artifact for the current head`.
- [ ] **Step 2:** Run `node --experimental-strip-types --test scripts/merge-train/github.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement, with type guards for every response.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ci): merge train GitHub adapter`.

### Task 7: The tick and the group check

**Files:**

- Create: `scripts/merge-train/tick.ts`
- Create: `scripts/merge-train/tick.test.ts`
- Create: `scripts/merge-train/check-group.sh`

**Interfaces:**

- Consumes: everything from Tasks 1, 5 and 6.
- Produces:
  - Three CLI subcommands in `scripts/merge-train/tick.ts`, one per job.
    Each reads and writes JSON files. `tick.ts` always runs from the `main`
    checkout, never from a PR.
    - `plan [--dry-run] <map-dir> <plan.json>` (holds the tokens):
      1. Read `main`'s head.
      2. Call `readyPrs`.
      3. Reset `staleSuccesses` to pending.
      4. Build `Candidate`s, skipping a PR with a `merge-train` failure recorded against the current `main` and head. A PR with no tested base is a stale candidate (`untested`, with an everything-delta): it is never grouped, only updated, and the reason is logged.
      5. Call `planTick`. Write `{ mainHead, group: [{ number, headSha }] }`. The group is empty while a group is in flight.
      6. With no group, call `updateBranch` for each update.
    - `check <plan.json> <result.json>` (no secrets): runs `resolveGroup`, with `check` running `check-group.sh` over each set's heads. Write `{ mainHead, land, fail }`. It runs only when the plan's group is non-empty.
    - `post [--dry-run] <plan.json> <result.json>` (`GH_TOKEN` only):
      1. Validate both files with type guards. `land` and `fail` must be subsets of the plan's group.
      2. Re-read `main`, every group head and their readiness.
      3. If `main` moved after the check, post no success. If any member of the landing set moved or stopped being ready, post nothing for the set: it was checked as a whole, and a subset was not. A failed PR whose head moved gets nothing posted either. The next tick plans again.
      4. Post success, with `checkedMain` and `group`, on the landed PRs, and failure on the failed ones. In dry-run mode, `plan` and `post` log every decision and post nothing.
  - `runTick(deps: { gh; check; map; specImports; dryRun; log })` composes `plan`, `resolveGroup` with `check`, and `post` in one process, for tests.

  - `check-group.sh <main-sha> <head-sha>...` runs these steps and exits 0 only if all succeed:
    1. `git worktree add` a temporary directory at `main-sha`;
    2. `git merge --no-ff --no-edit` each head, in order;
    3. `npm ci`;
    4. the `lint`, `test` (`npm run test:coverage`) and `build` jobs' commands from `ci.yml`, plus `pipx run ruff==0.17.2 check .`.

    It removes the worktree on exit (`trap`).

- [ ] **Step 1: Write the failing tests with a fake `gh` and `check`:**
  - `tick: lands a green group`;
  - `tick: skips a PR whose head moved`;
  - `tick: dry run posts nothing`;
  - `tick: an API error posts nothing and throws`;
  - `tick: updates stale PRs with LANDER-only calls when nothing is in flight`.
- [ ] **Step 2:** Run `node --experimental-strip-types --test scripts/merge-train/tick.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `runTick`, the CLI and `check-group.sh`.
- [ ] **Step 4:** Run the same command (expected PASS), then `bash -n scripts/merge-train/check-group.sh`.
- [ ] **Step 5:** Commit `feat(ci): merge train tick`.

### Task 8: Workflow, protection and docs

**Files:**

- Create: `.github/workflows/merge-train.yml`
- Modify: `AGENTS.md` (merge gate), `CONTRIBUTING.md` (Checks), `docs/agents/README.md`, `.github/workflows/README.md`, `scripts/README.md`

**Workflow:**

- Triggers: `schedule: */5 * * * *`; `workflow_run` on `[ci, Tests, pr-screenshots]` with `types: [completed]`; `workflow_dispatch` with inputs `dry_run` (boolean, default `true` until rollout step 3) and `run_check` (boolean, default `false`).
- `concurrency: { group: merge-train, cancel-in-progress: false }`. Timeouts: 15 minutes for `plan` and `post`, 360 for `check`.
- **Trust rule: PR code never runs in a job that holds a token.** `check-group.sh` runs `npm ci` and `npm run verify` on a tree holding the ready PRs' changes, and npm lifecycle scripts inherit the environment. So the job that runs it holds no `GH_TOKEN` and no `LANDER_TOKEN`, and the same holds for `automerge.yml` and `dependabot-automerge.yml`. The repository is public, so fetching PR heads needs no token. The check job's verdict is written by a job that ran PR code, so a PR can forge it, the same as a PR can edit its own `verify` script in normal PR CI; the split protects the tokens, not the verdict, and the gate stays human review plus auto-merge armed only for same-repo PRs.
- Jobs:
  1. `plan`: `permissions: { checks: write, contents: read, pull-requests: read, actions: read }`; `GH_TOKEN: github.token` and `LANDER_TOKEN: secrets.LANDER_TOKEN` (used by `updateBranch` only). Checks out `main` with `fetch-depth: 0` and `persist-credentials: false`, downloads the test map the same way `plan` does in `playwright.yml`, runs `tick.ts plan`. Outputs `plan` (the plan JSON), `has_group` and `dry_run`.
  2. `check` (`needs: plan`): `if: needs.plan.outputs.has_group == 'true' && (needs.plan.outputs.dry_run != 'true' || inputs.run_check == true)`. `permissions: { contents: read }`, no secrets in its environment. Checks out `main` with `fetch-depth: 0` and `persist-credentials: false`, takes the plan from `needs.plan.outputs.plan`, runs `tick.ts check` (which runs `check-group.sh` through `resolveGroup`), and outputs `result`.
  3. `post` (`needs: [plan, check]`): runs only when `plan` and `check` succeeded (a skipped `check` skips it). `permissions: { checks: write, contents: read, pull-requests: read }`; `GH_TOKEN: github.token` only. Checks out `main` with `persist-credentials: false`, reads the plan and the result from the job outputs and runs `tick.ts post` (with `--dry-run` when the plan's `dry_run` is `true`).
- `dry_run` is `false` when the run is live: the `dry_run` input is false, or the repository variable `MERGE_TRAIN_LIVE` is `true` for scheduled and triggered runs (rollout step 2).

- [ ] **Step 1:** Write the workflow with scheduled runs in dry-run mode. Run `npx actionlint .github/workflows/merge-train.yml`. Expected: no output.
- [ ] **Step 2:** Update the docs:
  - AGENTS.md merge gate: the train releases auto-merged PRs in groups through the required `merge-train` check; agents arm auto-merge as before; never post `merge-train` by hand.
  - The README rows.
- [ ] **Step 3: Land PR 2** as `feat(ci): merge train lands green PRs in parallel groups`, with `Closes #686` (reopen #686 first).
- [ ] **Step 4: Rollout.**
  1. Watch about a day of dry-run logs against what actually merges.
  2. Turn posting on: set the repository variable (`gh variable set MERGE_TRAIN_LIVE --body true`); scheduled and triggered runs read it, not a dispatch default. Wait for an automatic run and confirm its log says `dry_run=false` (`MERGE_TRAIN_LIVE is true`) before step 3.
  3. Make the check required: `gh api -X POST repos/dpologdvinity/daydaze/branches/main/protection/required_status_checks/contexts -f 'contexts[]=merge-train'`.
  4. Confirm that the next group lands.

  Before going live (before step 2):
  - On a scratch repository whose `main` has the same protection (`merge-train` required, every other required check green on the PR), check that the production posting path makes the PR eligible, then blocks it, without merging it. Keep auto-merge off the PR (the train treats a PR as ready only with auto-merge requested, and a ready success can merge within seconds), and read eligibility with `gh pr view <n> --json mergeStateStatus`. A refusal on the real `main` proves nothing here, since `merge-train` is not required there yet.
    1. Eligible: dispatch a live run (`dry_run=false`) that checks and posts `success` for the PR; `mergeStateStatus` must be `CLEAN`.
    2. Blocked: `tick.ts post` cannot post `pending` (it only posts what a check found, and a rollback). The reset comes from the `plan` job when a success is stale, so push a commit to scratch `main` that is not a merge of the group's PRs (a direct push or squash), then dispatch a live run and confirm the log shows `pending` posted on the PR head (`in_progress`). Read `mergeStateStatus` while that run's `check` job works: it must be `BLOCKED`. The same run can post `success` again after a green check, so `BLOCKED` is visible only during that window.
  - No bypass-merge while live.
