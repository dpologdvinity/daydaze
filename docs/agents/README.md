# How Daydaze is built with agents

Daydaze is built by AI coding agents directed by one human owner. The owner
sets direction, taste and hard rules; a lead agent session plans the work,
briefs parallel build agents, reviews their output by eye and merges it; CI
does the heavy lifting. This folder is the playbook.

## The loop

1. **Owner sets direction.** Product decisions live in `docs/VISION.md`; the
   roadmap and each work pass in `docs/plans/` (milestones, then dated plans
   such as the wonder pass or "smooth and alive").
2. **The lead plans.** One session reads the current handoff
   (`docs/plans/*-handoff.md`), splits the next items into independent
   branches and decides which can run in parallel without touching the same
   files.
3. **Agents build in isolation.** Up to four build agents run at once, each in
   its own git worktree (`.worktrees/<name>` on `feat/<name>`, `node_modules`
   symlinked from the main checkout), all briefed with the same rules:
   [`agent-rules.md`](agent-rules.md).
4. **CI does the heavy work.** Agents push their branch; GitHub Actions runs
   the merge gate (`verify.yml`), targeted Playwright tests
   (`browser-test.yml`) and screenshots (`screenshots.yml`), so the owner's
   machine stays free.
5. **Review by eye.** Inspect every screenshot for the PR's current head and
   approve the workflow run after the images meet the owner's quality bar.
6. **Land on green.** [`scripts/land.sh`](scripts/land.sh) merges in `main`,
   pushes the branch, enables GitHub auto-merge, and removes the worktree
   after GitHub merges the PR. To clean up stale `.worktrees/<name>`
   directories and local branches whose PRs have already merged or closed (or
   whose branches are already in `origin/main`), run
   [`scripts/prune-worktrees.sh`](scripts/prune-worktrees.sh) (dry-run by
   default; pass `--apply` to remove them, skipping dirty worktrees and `main`).
   Never poll `gh` for status (the shared API limit gets hit): block once with
   `gh pr checks <n> --watch --interval 60` (`gh event listen` is not enabled
   for this account) and read review threads
   when a new head arrives, in parallel with CI.
7. **Hand off.** At the end of a session the lead writes the next handoff, so a
   fresh session picks up with no lost context.

## First ten minutes of a PR

Before the first push of a new test file, run it explicitly
(`node --test <path>`; `node --test scripts/*.test.ts` covers only top-level
script tests).

Right after a PR opens, in this order:

- Read every review thread and bot comment now. Fix or reply, and resolve
  the thread in the same push.
- Look at the PR's screenshots the moment capture finishes, not when the whole
  workflow run does (it pauses for `screenshot-review` approval) and not at
  merge time. A poor shot is cheaper to fix before merge.
- Wait on checks with one blocking command: `gh pr checks <n> --watch
  --interval 60`. If you use a single long `sleep` plus one check instead,
  repeat it until nothing is pending. `gh event listen` is not enabled for
  this account (it exits with `EventSubscription. not_enabled`). Never idle
  turns or short polls. In Claude Code, a hook
  ([`scripts/gh-watch-guard.sh`](scripts/gh-watch-guard.sh)) blocks
  `gh pr checks --watch` and `gh run watch` without an `--interval` of at
  least 60: their 10 s and 3 s defaults drain the shared API limit.
- Before cleanup, run `git ls-remote --heads origin <branch>`. Auto-merge
  usually deletes the remote branch, so `git push origin --delete` would
  error.

## Screenshot review

The required `screenshot-review` check runs on every PR to `main`. Captures
are opt-in: the PR description's `Shots:` line picks them (`Shots: none` or no
line: nothing; `Shots: auto`: the file-based pick in `scripts/shots/pr-shots.ts`;
otherwise the listed registry names or raw queries, at most eight, parsed by
`scripts/shots/pr-shot-request.ts`; the last `Shots:` line wins, and an unsafe or
extra token fails selection so the mistake shows on the PR). Editing the
description re-runs the workflow.
A PR whose description has no `shots:` text at all takes no runner for this
check: `pick` and `gate` are skipped by an `if:` and a skipped job counts as
passing (the PR template carries no `Shots:` line for that reason). A PR with
no requested shots passes after selection; attach your own
screenshots to the PR if they show the change better. A PR that requested
shots waits for its own successful capture and a reviewer approval. Auto-merge and `land.sh` can be
armed while the check is pending. A new head needs a new capture and
approval, except a catch-up merge from `main` that leaves the PR's own diff
unchanged and brings in no file that maps to one of the PR's shots: that head
passes with "Approval carried over from run N" and posts no new comment
(`scripts/shots/shot-carry-over.ts`). Every passing run with shots uploads a
`shot-approval` artifact (the PR's patch id and shots) for the next catch-up
to compare against. If the lookup fails or anything is unsure, the PR gets a
fresh capture and approval.

1. The PR comment shows every shot inline (the PNGs of the permanent copy;
   the same grid is on the run's summary page) with the head SHA it was
   taken at: confirm it matches the PR and inspect every shot. Its gallery
   link opens the same shots as JPEGs on the `screenshots` branch. Fork PRs
   have neither: download the `screenshots` artifact from the run. If the
   capture failed or no copy is available, re-run the failed jobs of the PR
   screenshots run (`gh run rerun <run-id> --failed`): it recaptures on the
   same test merge commit, replaces the failed shard's artifact and the merged
   `screenshots` artifact, and updates the comment, so the new capture needs
   its own approval like any other. Re-running a run whose head the PR has
   since left fails (no gallery or comment is published for it); use the run
   for the current head. If the gallery job reports a missing or expired shard artifact, re-run all
   jobs instead. Push a new commit only when the code needs to change.
2. On the run page, select **Review deployments**, then **screenshot-review**.
   Approve only after the images pass review. The environment records the
   approval and has no deployment steps. The required check then reports
   its result on that PR commit.

From the CLI, `gh run view RUN_ID --json headSha,url` shows the run's head and
`gh run download RUN_ID -n screenshots` downloads its images. Once inspected,
an authorized reviewer can use the
[review pending deployments endpoint](https://docs.github.com/en/rest/actions/workflow-runs#review-pending-deployments-for-a-workflow-run)
with the run ID and the `screenshot-review` environment ID from that run's
`pending_deployments` response. Supplemental captures from a separate
`screenshots.yml` run are available for diagnosis.

For a new `spot=` or door shot, don't guess the camera: dispatch two or three
raw-query framings in one `screenshots.yml` run before adding the registry
entry, and pick the one that shows the whole facade, sign and door with the
avatar not covering it. Include `view=full` or the framing flags do nothing ([framing tips](../guides/dev-tools.md#screenshot-tokens)).

Once a PR merges, `merged-shots.yml` commits its approved shots as JPEGs to the
artifacts repo, grouped by ISO week and PR, with README galleries: the PR's
description and linked issues, before/after pairs where `main`'s tour has a
shot of the same name, the branch's `Record` MP4s, and links to the previous and
next PR. It comments the gallery link on the PR. Browse them
at <https://github.com/dpologdvinity/daydaze-artifacts/tree/master/shots>
without downloading anything. To publish or redo one PR, run
`gh workflow run merged-shots.yml --ref main -f pr=<n>`.

### Repository settings

Keep `screenshot-review` required on `main` with **GitHub Actions** as its
source, alongside the existing checks. Leave **Require branches to be up to date**
off so green PRs merge in parallel.
In **Settings → Environments → screenshot-review**, configure the authorized
reviewers and disable administrator bypass for the environment. Allow
self-review so the reviewer can approve after inspecting a run they started
from the owner's account. Keep that environment free of secrets and
deployment steps. When restoring the settings, configure the environment
first, then add the required check after GitHub has reported it on a PR.
An open PR without the check needs a new run before it can merge.

## Runner budget

The repo is public and shares about 20 concurrent runners, so queue time, not
run time, is what delays a merge. The browser suites (`playwright.yml`,
`online-test.yml`, `sw-test.yml`) therefore follow one rule:

- **On a pull request** they are opt-in. A PR runs them only when it carries
  the `run-browser` label (adding the label starts a run) or touches test
  infrastructure (`e2e/`, the suites' own workflows and the install action, the
  shard and selection scripts: `scripts/ci/browser-infra.ts`). Then
  `playwright.yml` still asks `scripts/select-tests.ts` (and `docs-only.ts`,
  `minigames-paths.ts`) which tests the change reaches, and calls
  `online-test.yml` and `sw-test.yml` (`workflow_call`) only when the change
  touches what they exercise. A PR that skips them gets a sticky comment and a
  `plan` job summary saying so ("browser suites run on main after merge; add
  the `run-browser` label to run them here"), and `main`'s post-merge run
  covers the change. A label other than `run-browser` starts no job. None of
  these jobs is a required check (main requires `lint`, `test`, `build` and
  `screenshot-review`), so a red browser run after merge is fixed forward.
- **On push to `main`** each suite runs on every merge that reaches it
  (`online-test.yml` and `sw-test.yml` are path-filtered; `playwright.yml`
  runs the full suite and records the test map). Their concurrency group uses
  `cancel-in-progress: false` on `main`, so one run executes and at most one
  waits; GitHub drops older waiting runs, so a burst of merges costs two runs
  and the last one tests `main`'s head.

Cheap gate jobs also avoid taking a runner when they have nothing to do:

- Required checks (`lint`, `test`, `build`, `screenshot-review`) must always report. A job skipped by an `if:` on the
  event payload takes no runner and counts as passing; a workflow skipped by
  `paths:` reports nothing and would leave a required check pending forever, so
  required checks never sit behind workflow-level `paths:`.
- `screenshot-review` (`pick`, `gate`): skipped when the PR description has no
  `shots:` text. `browser-tests`: skipped when `plan` found nothing to run
  (not required).
- Not required, so they may use `paths:` or `if:`: `autofix` (only formattable
  files, never for Dependabot or its own push), `title` (a push re-checks only
  a title that does not start with a Conventional Commit type), `pr-labels` and `issue-status` (a title
  edit changes no link, only a body edit runs), `dependency-review`.
- Every workflow that reacts to PR or issue events has a `concurrency` group,
  so a burst of events costs one running and one waiting job.
- Largest holder left: `automerge` polls on a runner for up to 30 minutes per
  PR head.

## Merge train

`merge-train.yml` (design: [`../specs/2026-12-01-merge-train-design.md`](../specs/2026-12-01-merge-train-design.md))
releases auto-merged PRs in the largest groups (up to 8) that cannot affect
each other. It runs every 5 minutes and when `ci`, `Tests` or
`PR screenshots` finishes.

**It is off until the owner turns it on**: its runs skip without a runner (a
manual dispatch still dry-runs and logs every decision), it posts nothing, and `merge-train` is not yet a required check. It goes live
when the repository variable `MERGE_TRAIN_LIVE` is `true` and `merge-train` is
added to main's required checks. Once live, it checks each group's combination
once and posts the required `merge-train` check on every PR in the group, so
green PRs merge in parallel without breaking `main`. Do not bypass-merge
(`--admin`) once it is on, until it is rolled back (see "Pause or roll back").

- **Three jobs, so PR code never sees a token.** `plan` reads GitHub, resets
  stale successes, picks the group and (with `LANDER_TOKEN`) asks stale PRs to
  update. `check` is the only job that runs PR code (`npm ci` and the commands
  of the `ci` lint, test and build jobs, coverage thresholds included): it
  has no secrets and read-only permissions. `post` re-reads GitHub
  and posts `merge-train` with `GITHUB_TOKEN` only. The plan and the result
  pass between jobs as JSON; `post` rejects a result that names a PR the plan
  did not. A PR can still make its own checks pass, as in any PR CI, so the
  gate remains review plus auto-merge being armed only for same-repo PRs.
  Fork PRs never enter the train: PR code in `check` can reach the runner's
  cache token, which only authors who already run workflows in this
  repository may have.
- **Missing test evidence.** If a ready PR has no `tested-base` artifact and
  already contains `main`, the train appends one empty commit to trigger a fresh
  `pull_request` run. This requires Contents write on `LANDER_TOKEN`. If the
  replacement run still has no artifact, the train logs a warning and leaves
  the PR waiting for valid test evidence.
- **When things go wrong.** A red group (even a single PR) first checks `main`
  alone: if `main` is red too nobody is blamed or landed and the `post` job
  fails the run, so fix `main`. Otherwise the group is bisected (older half
  first) and a PR that fails alone gets `merge-train` = failure; its first
  failure is retried once on the next tick, the second sticks until `main`
  moves or the head changes. A PR still unmerged 15 minutes after
  `merge-train` passed on it fails the run and its check: GitHub is not
  merging it (`REQUIRED_CHECKS` drifted from branch protection, or another
  rule such as a review blocks it).
- **Live switch.** Scheduled and triggered runs only post when the repository
  variable `MERGE_TRAIN_LIVE` is `true`; otherwise they are dry runs that log
  every decision and post nothing. A manual run follows its `dry_run` input
  instead (default `true`), so `-f dry_run=false` posts even with the variable
  unset.
- **Pause or roll back.** Setting `MERGE_TRAIN_LIVE` to `false` (or deleting
  it) only pauses: new automatic runs post nothing, but a run already going
  and any manual `dry_run=false` run still post, successes already posted keep
  merging, and once `merge-train` is a required check, PRs with no check on
  their head wait for it, so merges stop. That is the way to hold merges on
  purpose. To roll back for good: set the variable to `false`, wait for any
  running `merge-train` workflow run to finish (or cancel it) and do not
  dispatch `dry_run=false`; wait until every PR holding a `merge-train`
  success has merged (within 15 minutes) or been closed; then remove the check
  from main's required checks
  (`gh api -X DELETE repos/dpologdvinity/daydaze/branches/main/protection/required_status_checks/contexts -f 'contexts[]=merge-train'`).
  Only then are bypass-merges allowed again.
- **Dry-run dispatch.** `gh workflow run merge-train.yml --ref main -f dry_run=true`
  (the default) shows what a tick would do; `-f dry_run=false` posts for real.
- **Checking in a dry run.** A dry run logs the group but does not check it,
  so a scheduled dry run never runs `npm ci` and `verify`. To check anyway:
  `gh workflow run merge-train.yml --ref main -f dry_run=true -f run_check=true`
  (it still posts nothing).
- **Required checks.** `REQUIRED_CHECKS` in the workflow must match the
  required checks in main's branch protection, except `merge-train` itself.
  Change one, change the other.

## What is here

| Path | What it is |
| --- | --- |
| [`../../AGENTS.md`](../../AGENTS.md) | Canonical project rules for every agent (Claude Code, Codex, Antigravity, opencode) |
| [`agent-rules.md`](agent-rules.md) | The brief every build agent gets: asset pipeline, budgets, CI commands, process safety |
| [`workflow-log.md`](workflow-log.md) | The owner's workflow rules in the order they were learned, with the reason for each |
| [`TOOLS.md`](TOOLS.md) | MCP servers, plugins, CLIs and API keys available to agents |
| [`scripts/`](scripts/) | `setup-git.sh` (raise ref lock timeouts for parallel worktrees), `land.sh` (merge on green), `prune-worktrees.sh` (remove clean merged/closed worktrees), `keepboth.sh` and `union_assets.py` (additive conflict helpers) |
| [`investigations/opencode/`](investigations/opencode/) | A benchmark of free opencode models on small coding tasks |
| [`../plans/`](../plans/) | Roadmap, dated plans, the running gotchas log and session handoffs |
| [`../../.agents/skills/`](../../.agents/skills/) | Vendored third-party skills (sources in `NOTICE.md`) |

## Lessons that shaped it

- Parallel agents only pay off with isolation: separate worktrees, separate
  dev-server ports and a strict "edits to shared files stay small and
  additive" rule.
- Agents must not load the owner's machine. Verify, browsers and profiling
  moved to GitHub's runners; local Blender and glTF work runs under `nice`, one
  Blender at a time.
- Screenshots beat claims. A green test suite says nothing about how a scene
  looks, so every visual change is reviewed from images.
- Process safety is a hard rule after an agent killed one of the owner's own
  jobs: agents kill only PIDs they started.
