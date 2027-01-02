# Merge train: land green PRs in parallel groups

Status: implemented (PR #697, follow-up #718; lives in `scripts/merge-train/`
and `.github/workflows/merge-train.yml`). Approved design of 2026-12-01; the
train stays dry-run until the owner sets `MERGE_TRAIN_LIVE=true`. Refs
Issues #686 and #685.

## Why

Every merge used to put every other PR behind `main`, and each one then
re-ran CI (up to ~35 min of browser shards) and asked for a new screenshot
approval. Six green PRs that never touch each other took six CI cycles to
land. #685 turned off "require branches to be up to date", so green PRs now
merge at once, but nothing checks the combination: two PRs that pass alone can
still break `main` together (2026-11-18; the perf budget in #334 is the
classic case: each PR under budget, both together over).

The owner's rule: CI should not re-run the same checks on a branch over and
over. A branch is updated only when it is its turn to merge, and PRs that
can't affect each other merge together.

## Goals

- Green PRs that cannot affect each other land together, within one short
  check (~5 min) of the last one going green.
- The combination that lands is checked once: typecheck, lint, unit tests,
  build and the perf budget run on `main` + the whole group.
- A PR is re-tested only when something that landed since its own run could
  change its result, and then only the browser tests that both touch.
- A PR whose own changes are unchanged keeps its screenshot approval after a
  catch-up merge from `main`.

## Non-goals

- GitHub's merge queue or any paid plan or org (not available; the owner
  pays nothing).
- Re-running full browser suites on the combination. `main` still runs the
  full suite after merges (`main-runs.yml`), which stays the backstop.
- Automatic conflict resolution. A conflicting PR waits for its author.

## Anti-goals (a failure even if it works)

- A PR re-running a check whose result can't have changed.
- One red PR holding up unrelated PRs.
- `main` turning red from a combination the train approved, other than through
  a gap in the test map that `main`'s full run then catches.
- Merging anything a human hasn't released: draft, unresolved review thread,
  pending screenshot approval, or auto-merge not requested.

## The idea

We already know which source files each browser test loads (the test map
recorded on `main`'s full runs, `e2e/test-map.ts` (the directory was `tests/` when this was written), used by
`scripts/select-tests.ts`). Two changes can only change each other's browser
results if some test loads files from both. Everything else that can break in
combination (types, lint, unit tests, bundle size) is cheap to check in one
~5 min job. So:

1. Decide for every pair of ready PRs, and for each PR against what landed on
   `main` since its own run, whether they **interact**.
2. Pick the largest group of ready PRs that interact with nothing (each
   other, or what landed since their run).
3. Check `main` + that whole group once with the fast checks.
4. Land the whole group at once.
5. PRs left out because they interact are updated from `main` only when they
   come up next, and re-run only the browser tests the interaction reaches.

### Interaction (pure function, `scripts/merge-train/interact.ts`)

`interacts(a: Set<file>, b: Set<file>, map)` is true when any of these holds:

- the file sets overlap;
- either side contains a file `select-tests.ts` would answer `all` for
  (outside `src/` and `public/`, imported by a spec, or loaded by no recorded
  test; see `select-tests.ts:33-62`), except docs-only files
  (`scripts/ci/docs-only.ts`), which interact with nothing;
- some recorded test loads a file from `a` and a file from `b`.

Details (builder calls, settled in review):

- "Would answer `all`" is judged on the PR as a whole: a PR whose own
  selection is `all` (including the 70% rule) interacts with everything.
- Files the PR **adds** under `src/` or `public/` don't count against the map:
  a new file there is loaded only through a modified file, which is already in
  the set (unless a spec imports it). Any other added file, such as a config
  Vite loads on its own, counts as `all`.
- Changes to `e2e/*.spec.ts` alone (then `tests/*.spec.ts`) don't make PRs interact: each PR's own
  tests passed with its change, and `main`'s full run backstops a new test
  that loads another PR's files. Spec helpers and configs (`e2e/*.ts` that
  aren't specs, `playwright*.config.ts`) still interact with everything.

Reuse the classification code from `select-tests.ts` (extract it into a shared
module); don't fork the rules. The fast-check job covers type and import
breakage the test map can't see, so no import graph is needed.

### A tick (`.github/workflows/merge-train.yml`, `scripts/merge-train/`)

The workflow runs every 5 minutes, on `workflow_run` completion of `ci`,
`Tests` and `pr-screenshots`, and on manual dispatch. It uses a single
concurrency group (`merge-train`) and never cancels. Each tick:

1. **Ready set.** Open, non-draft PRs to `main` with auto-merge requested,
   mergeable (not `DIRTY`), every required check other than `merge-train`
   green on the head, and no unresolved review thread (GraphQL
   `reviewThreads.isResolved`).
2. **What landed since each PR's run.** The PR's tested base is the first
   parent of the merge commit its latest `Tests` run checked out
   (`refs/pull/N/merge`). Nothing records that today and the ref is rewritten
   when `main` moves, so the `plan` job writes it (`git rev-parse HEAD^1`) to a
   small `tested-base` artifact. The base is always recorded, including by a
   run that skipped the browser suites (docs-only, Dependabot, no test reaches
   the PR): such a PR reaches no recorded test, or needs all of them, so the
   base cannot hide a test it missed. The train reads the base of the newest
   passing run for the PR's current head. Δ(PR) is the set of files changed
   on `main` from that base to the current head.
3. **Fresh or stale.** A PR is fresh when `interacts(PR, Δ(PR))` is false,
   and stale otherwise. A PR with no tested base (the artifact expired after
   30 days, or its `Tests` run predates it) is always stale, so the turn in
   step 7 updates it and its new CI run records a fresh base.
4. **Pick the group.** Over the fresh PRs, build the graph whose edges are
   `interacts(p, q)`. Take a maximum independent set: the most PRs that touch
   nothing in common. Break ties by oldest ready time. Use an exact bitmask
   search up to 20 candidates and greedy (fewest edges first, then oldest)
   above that. A group holds at most 8 PRs: the oldest 8 of the maximum set
   (the choice of set stays the maximum; the rest wait for a later tick).
   File-disjoint PRs merge to the same tree in any order, so the tree checked
   is the tree that lands.
5. **Check the group once.** Check out `main`, `git merge --no-ff` each PR
   head in order, and drop any PR that conflicts. Then run `npm ci`, the
   `lint` job's commands, `npm run test:coverage`, `npm run build` and
   `npm run perf:budget`, which are the commands of the required `ci` jobs
   (including the coverage thresholds). `check-group.sh` lists them, and a
   unit test reads `ci.yml` and fails when the two drift.
   This runs the PRs' code (npm lifecycle scripts, tests), so it runs in a
   job with no write token and no `LANDER_TOKEN`, and the job that posts
   `merge-train` (`checks: write`) never runs PR code. Otherwise a PR could
   post the check for itself.
6. **Land.**
   - **A group lands whole or not at all.** If any member's head moved while
     it was checked, post nothing for the group; the next tick plans again.
   - **Green:** post a commit status `merge-train` = success on every group
     PR's head, as a **check run** (Checks API, `checks: write`) so it comes
     from the GitHub Actions app like the other required checks.
     `merge-train` is a new required check, so GitHub's auto-merge
     (already armed by `automerge.yml`) merges them all within seconds.
   - **Red with one PR:** post `merge-train` = failure with the log link and
     "fails combined with main: merge main and fix".
   - **Red with more than one PR:** first check `main` alone. If `main` is
     red too, nobody is blamed or landed: the `post` job posts nothing and
     fails the run, loudly, so a person fixes `main`. Otherwise bisect
     sequentially inside the one secret-free `check` job (no matrix jobs):
     check the older half; if it is red, recurse into it, else (green) it
     lands and the newer half waits for a later tick. A failing single PR is
     marked as above. If both halves pass but the whole failed (the halves
     break each other, or a flake), only the older half lands. The rest
     waits and turns stale against it next tick, so the combination is never
     landed unchecked. The `check` job's timeout covers the worst case (a
     group of 8 takes at most 16 checks, plus main alone).
   - **One retry.** A PR's first failure on a given `main` and head is
     recorded as `attempt: 1`, and the next tick checks it again; only a
     second failure (`attempt: 2`) keeps it out until `main` or its head
     moves, so a flake costs one tick, not the PR.
7. **Turn for stale PRs.** Only on a tick with no group in flight (no PR
   holding a `merge-train` success that hasn't merged yet), so updates take the
   `main` the group landed on. Pick a maximum independent set over the stale
   PRs in the same way, using pairwise `interacts` among them. Run `gh pr update-branch` on that set only, with `LANDER_TOKEN` so
   CI runs. The other stale PRs wait for a later tick, so they aren't
   updated again and again.
8. **Housekeeping.** Each success records the `main` SHA its group was
   checked on. A PR still unmerged after `main` moves past that SHA plus its
   group's own merges (a thread reopened, for example) gets `merge-train` =
   pending again and re-enters the ready set. A PR that holds a current
   success and is still unmerged 15 minutes after that success was posted
   gets `merge-train` = failure ("GitHub did not merge this within 15 minutes
   of merge-train passing...", `attempt: 2`) and the `plan` job fails: GitHub
   is not merging what the train released (`REQUIRED_CHECKS` drifted from
   branch protection, or another rule, such as a review, blocks it), and a
   person must look rather than the train waiting forever.

### Cheaper catch-up runs (changes to existing CI)

- **Browser tests.** Today `main-merged-only.sh` true skips every browser
  test. Change it so it runs the tests that load a file from the PR **and** a
  file from what the catch-up brought in (the intersection, computed from the
  same map). That is usually none. Fall back to the PR's own selection when
  the map can't vouch for a file, or when the PR edits a browser spec. The
  catch-up is everything from the main the PR was last tested against (the
  newest successful run's `tested-base`, else the merge base) to the main the
  run tests against. A browser spec that main changed is in no test's file
  list, so every test the PR's code reaches re-runs; a title new in it waits
  for main's full run. `minigames` isn't in the map and takes about
  80 s, so a catch-up always runs it.
- **Screenshot approval carries over.** In `pr-screenshots.yml`, when the head
  is a main-only merge and the PR's own diff has the same `git patch-id` as a
  head whose `screenshot-review` passed, **and** the files the catch-up
  brought in map to none of the PR's shots (`scripts/shots/pr-shots.ts` on both
  sides) and change no capture input (the `CAPTURE_INPUTS` list in
  `scripts/shots/shot-carry-over.ts`: `scripts/{screenshots,shot-plan,lineup-shot,
pr-shots}.ts`, `.github/workflows/pr-screenshots.yml`, `package.json`,
  `package-lock.json`, `vite.config.ts`, `index.html`; docs-only changes are
  fine), pass the gate without a new capture or approval, and link the
  earlier approval. If the catch-up touches what a shot shows, capture and
  approve again: that's the one human visual check, kept where the picture can
  differ. Any change to the PR's own diff
  needs a fresh capture as today. The approval must be of the head just
  before this merge (a run at exactly `p1`), so the catch-up compared is the
  only main change since the approval; an earlier catch-up that changed a shot
  was captured and approved at its own head, and the later approval chains
  from that one. An edit made inside the merge commit changes the patch id
  (computed over `p2...head`), so it captures fresh.

### Configuration

- Branch protection on `main`: add the required status `merge-train`. It is
  posted by the workflow's `GITHUB_TOKEN` (the GitHub Actions app). Keep
  `strict` off.
- `LANDER_TOKEN` (the owner's fine-grained PAT, which already exists) is used
  for `update-branch`, and since #987 `automerge.yml` arms auto-merge with it
  (falling back to `GITHUB_TOKEN` with a warning), so those merges start push
  runs on main. Pushes and merges made with `GITHUB_TOKEN` start no CI.
- `automerge.yml`, `land.sh` and `dependabot-automerge.yml` otherwise keep
  their behavior: they arm auto-merge, and the train releases the merge.
  Dependabot's PRs get no `LANDER_TOKEN` (they see only Dependabot secrets),
  so their merges rely on `main-runs.yml`'s sweep.

### Example

Six green PRs, A to F:

- A, B, C and D share no files and no browser test.
- E and F both touch `src/client/ui/` and share HUD tests.
- E shares a test with A.

**Tick 1:** fresh = all six. The largest independent set is {A, B, C, D, F}.
That set is checked once (~5 min) and all five land together. E is now stale,
because it interacts with what landed (A and F).

**Tick 2:** E is updated once. Its catch-up run is the fast checks plus only
the browser tests it shares with A and F. Then E lands.

**Total:** about 5 min + one short catch-up, instead of 6 × 35 min.

## Testing

- **Unit tests** (`node --test`, like `scripts/*.test.ts`):
  - `interacts` covers overlap, shared tests, `all`-class files and docs-only;
  - the independent-set picker covers the exact and greedy paths, tie-break by
    age, and an empty set;
  - fresh/stale classification;
  - halving on failure;
  - the catch-up browser test intersection;
  - the patch-id carry-over decision.
  - GitHub API calls sit behind small injected functions, so the tick logic
    is tested without a network.
- **Dry run:** `merge-train.yml` takes `workflow_dispatch` input `dry_run`,
  which logs the groups and checks it would make and posts nothing. Run it
  against the live PR list before the check is made required.

## Rollout

1. Ship the cheaper catch-up runs (browser intersection, screenshot
   carry-over) first, so the train's updates are cheap from day one.
2. Ship the scripts and the workflow in dry-run mode. Compare its picks with
   what actually merges for a day.
3. Turn on posting. Then make `merge-train` a required check (owner setting,
   or `gh api` as in #685).
4. Update the docs: AGENTS.md merge gate, CONTRIBUTING.md,
   `docs/agents/README.md`, `.github/workflows/README.md` and
   `scripts/README.md`.

## Left to the builder

- Module split inside `scripts/merge-train/`, and logging format.
- Exact retry and backoff for GitHub API errors (a failed tick must post
  nothing rather than a wrong status).
- Whether the group check reuses `ci.yml` as a reusable workflow
  (`workflow_call`) or runs the shared npm scripts directly, as long as it
  runs the same commands as the required `ci` jobs.
