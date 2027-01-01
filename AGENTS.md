# Daydaze: agent instructions

Canonical instructions for every coding agent (Claude Code loads this through
the `@AGENTS.md` line in `CLAUDE.md`; Codex, Antigravity and opencode read it
directly).

Daydaze is a 3D (React Three Fiber) multiplayer open-city web game for
adults: GTA-style city life plus IMVU-style dress-up hangouts. Read
`docs/VISION.md` before any product or design decision: it records the
audience, tone, age tiers, platform and open decisions.

## Where the work is

- What exists: the rooms in `src/game/rooms.ts`, the city in
  `src/game/city/layout.ts`, and `git log`.
- What to build next: `docs/plans/2026-11-14-next.md` (the current plan;
  item 1, the red CI on `main`, is done), then the "Use next" list in
  `docs/asset-inventory.md`. `docs/plans/2026-11-11-handoff.md` is the
  previous handoff (done).
- `docs/plans/2026-10-23-next-steps.md` is the running log and gotchas list;
  `docs/plans/2026-10-14-master-roadmap.md` holds milestones M0-M11. Specs live
  in `docs/specs/`, plans in `docs/plans/`.
- Owner-only tasks (keys, secrets, DNS, sign-offs) go in `STEPS-FOR-OWNER.md`
  (repo root, git-excluded).

## Layout

- `src/client/`: the Vite + R3F client (`world/`, `city/` with domain
  subfolders `buildings/`, `crowd/`, `events/`, `park/`, `street/`, `traffic/`,
  `weather/`, `rooms/` with domain subfolders `activities/`, `civic/`, `home/`,
  `nightlife/`, `shops/`, `water/`, `avatar/`, `ui/` with `hud/`, `menus/`,
  `panels/`, `wardrobe/`, `state/`, and `net/`). Keep it thin; rules live in
  `src/game/`.
- `src/game/`: pure, tested game logic (27 root files plus domain subfolders
  including `core/`, `checks/`, `city/`, `hobbies/`, `health/`, `photo/`,
  `travel/`, `avatar/`, `minigames/`, `venues/`). No React or three.js.
- `src/net/`: network protocol, room server and the framework-free browser
  client (`src/net/client/`). Pure TypeScript, tested.
- `server/`: Cloudflare Worker, Durable Objects and D1 schema. Pure modules in
  `server/src/` are Node-tested; the runtime adapters in `server/src/worker/` are
  type-checked against generated Workers types.
- `src/audio/`: procedural Web Audio synthesis (tested).
- `art/`: Blender scripts that build or convert every 3D asset, so assets are
  reproducible. The doll is `art/doll/blender/` (MakeHuman CC0 base).
- `docs/agents/`: the agent workflow itself: shared brief for build agents
  (`agent-rules.md`), tool inventory (`TOOLS.md`), merge scripts (`scripts/`)
  and a free-model benchmark (`investigations/opencode/`).

## Commands

Node.js 24.15.0 or newer (`.nvmrc` pins 26).

| Command                             | What it does                                                                                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                       | Client on `http://localhost:5173` (`-- --port 5195` for another)                                                                                |
| `npm run build` / `npm run preview` | Vite build of `dist/` / serve it                                                                                                                |
| `npm test`                          | Node test runner over `src/`, `server/` and `scripts/` `*.test.ts`                                                                              |
| `npm run test:coverage`             | Same, with coverage into `coverage/`                                                                                                            |
| `npm run lint`                      | ESLint (first regenerates `server/worker-configuration.d.ts`, which the type-aware rules need to resolve Worker types)                          |
| `ruff check .`                      | Python lint for the Blender and asset scripts (`pipx run ruff==0.17.2 check .` if Ruff is not installed)                                        |
| `npm run lint:md`                   | markdownlint-cli2 over the Markdown docs                                                                                                        |
| `npm run typecheck`                 | Strict `tsc`, plus the Worker (regenerates `server/worker-configuration.d.ts`)                                                                  |
| `npm run format` / `format:check`   | Prettier                                                                                                                                        |
| `npm run verify`                    | lint, test, typecheck, format check, build, perf budget: the merge gate                                                                         |
| `npm run test:e2e:client`           | Playwright client tests (`e2e/*.spec.ts`, e.g. `city.spec.ts`, `venues.spec.ts`)                                                                |
| `npm run test:e2e` / `test:e2e:sw`  | Playwright minigames / service-worker configs                                                                                                   |
| `npm run test:e2e:online`           | Two browser players against a local Worker (~7 min)                                                                                             |
| `npm run dev:server`                | Build, then local `wrangler dev` on 8787 (apply migrations first: `npx wrangler d1 migrations apply DB --local --config server/wrangler.jsonc`) |
| `npm run smoke:server`              | End-to-end check of a throwaway local Worker                                                                                                    |
| `npm run perf:budget`               | Check `dist/` against the performance budget (run after build)                                                                                  |

Client URL flags: `?quality=low|high|ultra`, `?still=1` (render a few frames and
stop, for screenshots), `?debug=1` (room jump buttons), `?time=HH:MM` (pin the
hour), `?night=<club-night-id>`, `?online=1` (multiplayer), `?adult=1`
(dev-only 18+ preview), `?timescale=0.1` (slow the player and every doll to a
tenth, so a frame strip on the slow software renderer catches a half-second
move; the `walkStrip` shots in `scripts/shots/screenshots.ts` use it).

In development, `` ` `` opens the dev panel (stats, wireframe, free cam,
room/game/event jumps, a live hour, inspector, scene tree) and `__dd` in the
console holds the scene, renderer and player; every control, handle and URL
flag is in `docs/guides/dev-tools.md`. It is dev-only: keep its call sites behind
`import.meta.env.DEV` dynamic imports so production never ships it.

## Online

`?online=1` joins rooms through `src/net/client/OnlineSession.ts`; without it,
or when `/api` is unreachable, the game stays single-player, so offline tests
never touch the network. In development run `npm run dev:server` next to Vite
(`vite.config.ts` proxies `/api` and `/ws`; set `WORKER_PORT` if 8787 is taken).
A Vite port other than 5173 must be in `ALLOWED_ORIGINS`
(`server/wrangler.jsonc`). Threat model and known gaps: `docs/guides/security.md`.

## Rules

- TypeScript strict. No `any`, no `as` assertions where a type guard or
  `as const` works. Validate anything from the network or `localStorage`.
- React component tests: a `*.test.ts` that calls `installDom()` from
  `src/client/test-dom.ts` in a `describe`'s `before` (jsdom, restored in `after`, since
  `npm test` shares one process), then dynamically imports React, Testing
  Library and the `.tsx` component (`scripts/register-tsx.mjs` compiles it).
  Use `createElement`; see `src/client/world/dev/widgets.test.ts`.
- Comments: American spelling. Start every file with a header comment covering
  its purpose and place in the repo. Explain non-obvious exports, constants,
  state, invariants, and branches inline so a reader can follow the file from
  comments alone. Update comments when changing code.
- Documentation: keep `.md` docs, issue descriptions/comments, and PR
  descriptions/comments current with behavior, layout, paths, and decisions.
  Name new `.md` files after their topic (e.g. `walk-in-design.md`,
  `controls.md`); reserve `README.md` for directory overviews.
- Test-first for pure logic in `src/game/`; a bug fix starts with a failing test.
- Aim for 100% code coverage on pure logic and new/changed code; cover edge cases and error branches, and clear high/critical Codacy issues.
- Ages: the game is 13+. Alcohol, drunk effects, drugs and 18+ venues exist only
  behind `ADULT_OK` (`src/client/adult.ts`, rules in `src/game/core/age.ts`) until
  the age check and 18+ servers ship. No real alcohol or tobacco brands.
- No AI-generated dialogue. NPC lines are handwritten in `src/game/dialogue/`
  (10+ per situation; venue lines use `when: { venue: "<room-id>" }`).
- Include sound effects whenever something in the game would realistically
  make a sound, such as footsteps, doors, impacts, machinery, or weather.
  Use procedural Web Audio first; CC0 or credited sound files where synthesis
  falls short. Search [Freesound.org](https://freesound.org/) for suitable CC0
  or CC-BY recordings, using the tools in `docs/agents/TOOLS.md`.
- Record every downloaded 3D model, texture, animation or sound in
  `docs/assets.md` and `src/game/core/credits.ts` (a test checks they match).
- Clothes fit the body, never the other way around: no garment may move,
  shrink or reshape the doll's skin, and nothing may hide skin a garment does
  not cover. Fit the garment to the body in Blender (ease, weights) and hide
  only the skin it covers, from a cover set bounded by the garment (#1182).
- Render budget on the low tier: under 250 draw calls, under 600k triangles,
  at most 4 real lights. Instance; allocate nothing inside `useFrame`.
- Hair quality takes priority over per-style triangle budgets: preserve the
  full distinct source geometry of near hair, with its original textures.
  Keep distant variants for the crowd and report actual triangle counts;
  do not decimate or thin near hair to satisfy a triangle ceiling.
- Every new place needs a `RoomId`, `ROOMS` and its key in `rooms.test.ts`,
  `ROOM_HINTS`, and `ROOM_SHOTS`. Keep changes to shared room files small.
- A new city venue uses the [walk-in design](docs/specs/2026-12-04-walk-in-interiors-design.md).
  Register its building, room-local placement, floor and opening, with a
  physical route to and from the sidewalk. Wire its contents into city
  streaming, derive its venue from position and floor, and verify low-tier
  views from inside, the doorway and the sidewalk. Gate age-restricted
  access, visibility and interactions.
- A standalone trip uses `SCENES` and a defined entry, arrival and return
  route. Keep a working portal and return landing until an existing
  standalone venue's walk-in placement is enabled.

## Agent workflow

- **Always work in a worktree.** Other agents are working in the main checkout
  (`~/git/daydaze`) at the same time. It always stays on `main`. Never switch
  its branch, and never commit, stash or discard anything in it. Only read
  there (`git status`, `log`, `diff`, `fetch`). Start every change, even one
  line, with `git worktree add -b <type>/<name> .worktrees/<name> origin/main`.
- **Run `docs/agents/scripts/setup-git.sh` once per clone.** Worktrees share
  the remote refs, so parallel fetches otherwise fail with `cannot lock ref`
  after git's 100 ms default lock timeout.
- **Do not merge `main` into your branch by default.** PRs need not be up to
  date to merge, and every new head restarts CI (browser jobs run 13-17 min)
  and re-runs any requested capture. Merge `origin/main` (merge, no rebase) only
  to resolve a conflict, or when a failure on your branch is already fixed on
  `main`. Never use GitHub's Update branch for anything else. Push early
  and open the PR as a draft once the first slice works, so CI starts. Keep it
  a draft until follow-up pushes are done: auto-merge arms when it is marked
  ready, and a merge at the first commit forces a second PR (#869, #981). Batch
  related fixes into a coherent push when practical; do not defer needed
  feedback or combine unrelated work just to reduce CI runs.
- Before the first implementation push, review the changed paths for risks
  relevant to the task: for persisted state, entry, completion, interruption,
  reload, failed writes and concurrent changes; for rendered scenes, asset
  loading, mounting and cleanup. Use test-first rules and test the behaviors
  that matter, not just the implementation.
- **First ten minutes of a PR:** read review threads, look at the shots, and wait
  with one blocking command; see
  [docs/agents/README.md](docs/agents/README.md#first-ten-minutes-of-a-pr).
- **You own your PR until it merges.** Carry authorized issue work through the
  PR, checks, review, merge and cleanup; report a real blocker if one stops you.
  - If a check fails, fix it.
  - If Sourcery, Codacy or CodeRabbit opens a review thread, consider each
    suggestion: fix it (or reply explaining why not, e.g. missing-`node_modules`
    analyzer false positives) and resolve the thread.
  - PR screenshots and recordings are opt-in and never block the merge. You
    decide whether a change is significant: add a `Shots:` line to the PR
    description (`Shots: city-day room=city&at=10,5`, or `Shots: auto` for the
    file-based pick) for a significant visual change, and a `Recording:` line
    (`Recording: room=karaoke` or `Recording: game=trivia`, one ~15 s clip) when
    motion is what changed (animation, walking or driving, minigames, camera,
    physics). Add nothing for everything else; or attach your own screenshots.
    The required `screenshot-review` check passes as soon as the selection runs,
    with no approval step: capture and recording run in parallel, so inspect
    them when they land (before or after the merge) and fix real problems in
    a follow-up PR. If a visual decision needs extra shots, keep the PR draft
    while you capture and review them. See [screenshot review](docs/agents/README.md#screenshot-review).
  - Bypass-merge (`gh pr merge <n> --admin --merge`) only when all of these
    hold; otherwise leave it to auto-merge:
    - every check is green;
    - every screenshot the PR produced has been looked at and looks good
      enough;
    - the work is finished: every item in the issue and the PR's checklist is
      done, and the PR is not a draft;
    - every review comment is answered and its thread resolved;
    - the branch has no conflicts with `main` (if you fixed any, wait for the
      checks to pass again).

    Never bypass-merge once the merge train has been switched on, and until
    it is wound down: while `MERGE_TRAIN_LIVE` is `true`, a run dispatched
    with `dry_run=false` may still be going (it posts with the variable
    unset), or a `merge-train` success is still waiting to merge. Turning the
    variable off is not enough; finish the rollback in `docs/agents/README.md`
    first. An admin merge lands an unchecked combination and moves main under
    a group the train just released.

  - You are not done until the PR is merged. Then delete your worktree and
    branch.
- Parallel agents each work in a git worktree, `.worktrees/<name>` on
  `feat/<name>`, with `node_modules` and, when present, `.cache` symlinked from
  the main checkout (never `npm install` in a worktree). Build agents get
  `docs/agents/agent-rules.md` as
  their brief.
- CI does the heavy lifting so the owner's machine stays free:
  - Pushing `ci/**` runs `npm run verify` (`verify.yml`) unless an open
    same-repository PR to `main` already covers that exact head commit.
    Pull request branches run the parallel fast checks in `ci.yml`. Let CI run the full TypeScript
    typecheck; do not run `npm run typecheck` locally unless the owner
    explicitly asks. Run necessary local single checks under `nice -n 19`.
  - Browser tests: `gh workflow run browser-test.yml --ref <branch> -f grep="<test title>"`.
  - Screenshots: `gh workflow run screenshots.yml --ref <branch> -f shots="<tokens>"`
    (registry names, raw queries like `room=city&at=10,5&turn=4`, `spot=<building>&view=full`,
    or `tour`; see `docs/guides/dev-tools.md`). The run's summary page shows every
    shot inline; so does
    `https://github.com/dpologdvinity/daydaze/tree/screenshots/<branch-with-dashes>`
    (JPEGs), and `gh run download <id> -n screenshots` gets the PNGs.
    Look at every screenshot. `tree/screenshots/main` is the whole game as of
    the last game-affecting push to `main`.
    Same-repository PRs that ask for shots with a `Shots:` line (or a clip with
    a `Recording:` line) in the description (`pr-screenshots.yml`, read by
    `scripts/shots/pr-shot-request.ts`; `Shots: auto` uses
    `scripts/shots/pr-shots.ts`; the clip is `record.yml`) get a
    comment showing them inline (with a link to the clip), a `<pr>-<branch-with-dashes>` folder on the
    `screenshots` branch, a `README.md` link in the PR description, the
    artifact (kept 7 days) and the permanent copy linked. When a PR merges,
    `merged-shots.yml` commits its shots as JPEGs to
    `dpologdvinity/daydaze-artifacts`, browsable by week and PR at
    `https://github.com/dpologdvinity/daydaze-artifacts/tree/master/shots`
    (README galleries; an hourly sweep and every finished `ci` run catch auto-merged PRs; rerun
    one by hand with `-f pr=<n>`).
    With `ARTIFACTS_TOKEN` configured, every screenshot and recording run is also kept forever as a release on
    `dpologdvinity/daydaze-artifacts` (`scripts/ci/archive-run.sh`; the PR
    comment and the run summary link it).
  - Screen recordings of any scene or minigame (MP4):
    `gh workflow run record.yml -f scene="room=karaoke" -f seconds=30`, or
    `-f game=trivia -f clicks=Play`; then `gh run download <id> -n recording`.
    Options are in `scripts/shots/record.ts`.
  - Artifacts expire, so `archive-sweep.yml` copies screenshots, recordings,
    Playwright reports and profiles to permanent releases on
    `dpologdvinity/daydaze-artifacts` daily (`scripts/ci/archive-sweep.ts`);
    builds and coverage come back from any commit and are left to expire.
  - `ci.yml` and `playwright.yml` run on pushes and pull requests to `main`;
    `deploy.yml` runs only by hand. A PR that touches only docs or editor/lint
    config skips the browser steps (`scripts/ci/docs-only.ts`) and reports green.
    Other PRs run the browser suites only when they carry the `run-browser`
    label or touch test infrastructure (`scripts/ci/browser-infra.ts`); main
    runs them after every merge and they are not required checks. Then only
    the browser tests their changes reach run: main's full
    runs record which files each test loads (`e2e/test-map.ts`), and
    `scripts/select-tests.ts` picks the tests from that map, falling back to
    the full suite for anything it can't vouch for. main always runs the full
    suite. A new spec file must call `recordTestMap(test)` like the others.
- Merge gate: nobody pushes to `main`. GitHub merges a PR only when it has no
  conflicts with `main` and every required check passes (`lint`, `test`,
  `build`, `screenshot-review`; the browser suites run on main after the merge).
  The one exception is the bypass-merge above: a PR that meets all of its
  conditions may merge without waiting for the checks again. The
  `automerge` workflow turns auto-merge on for every PR that is not a
  draft (when it opens or is marked ready), once CodeRabbit's check completes successfully, neutrally or as `SKIPPED`,
  and Sourcery review succeeds or is skipped (its review limit) on the current head. After 30 minutes without
  those results, it warns and leaves auto-merge disabled. GitHub
  holds the merge for the current head's required `screenshot-review` check,
  which passes once the shot selection finishes and never waits for a capture.
  To turn on auto-merge by hand,
  wait for CodeRabbit's check on the head to complete successfully, neutrally
  or as `SKIPPED`, and for Sourcery review to succeed or be skipped, then
  `gh pr merge <n> --auto --merge --match-head-commit <head-sha>`, or
  `docs/agents/scripts/land.sh <branch> <worktree> "<message>"`, which pushes,
  opens the PR, waits the same way for both reviewers, turns auto-merge on, waits for the merge and removes the
  worktree and branch. Review automatic PR screenshots while it waits.
  PRs do not have to be up to date with `main` to merge, so green PRs that
  don't conflict merge in parallel instead of re-running CI one after another.
  The merge train (`merge-train.yml`) is off until the owner turns
  it on (repository variable `MERGE_TRAIN_LIVE=true`, and `merge-train` added
  to main's required checks): its runs skip (a manual dispatch dry-runs), it posts nothing and is
  not a required check, so merging works as above. Once live, it releases
  auto-merged PRs in groups of up to 8: it posts the required `merge-train`
  check on a group of PRs that cannot affect each other, after checking their
  combination once. Arm auto-merge as before, and never post `merge-train` by
  hand. To see why a PR waits, read the latest merge-train run log or the
  check's summary on the PR.
  Each PR's checks run on its merge with `main` as of the run, and `main`
  runs the full suite after every merge: if two PRs that are green alone
  break `main` together, fix it first. A main-only merge you push re-runs the
  fast checks plus the browser tests both sides reach
  (`scripts/main-merged-only.sh`, `scripts/ci/catch-up-tests.ts`). Pull your
  branch (`git pull --no-rebase`) before pushing: bots add commits.
- Playwright: no `waitForTimeout`; wait on `data-*` attributes on the canvas
  (`data-frames` reaches `10`). Use role locators and the `?debug=1` room
  buttons. Headless WebGL is CPU SwiftShader, so run only the tests you need; a
  cold first-run failure is usually a flake, rerun once.
- Processes: kill only PIDs you started (find them with `ss -ltnp`), never
  `pkill -f`. Stop dev servers and delete `dist/` and `test-results/` when done.
- Never deploy, run `wrangler deploy` or log in to Cloudflare without the
  owner's approval (`.claude/settings.json` denies it). Meshy and Tripo cost
  credits: ask first.
- Tools for agents (MCP servers, plugins, CLIs) are listed in
  `docs/agents/TOOLS.md`; keep it current. MCP servers are shared in
  `.mcp.json` (Claude), `.codex/config.toml` (Codex), `.agents/plugins/`
  (Antigravity) and `opencode.json`. Vendored skills: `.agents/skills/`
  (linked from `.claude/skills/`, sources in `NOTICE.md`).

## Issues and pull requests

Work the way a team does: every problem is an issue, every change is a pull
request. Use the `gh` CLI.

- **Name agent sessions by issue and PR number.**
  - **Antigravity**: Run `rename-session "Issue #123"` (or
    `docs/agents/scripts/rename-session.sh`) / call `UpdateConversation` on
    `ConversationService`.
  - **Codex**: When `mcp__codex_tui__set_thread_title` is available, call it
    without `threadId`.
  - Set `Issue #123` as soon as you identify the issue you're working on.
    Replace it with `PR #456` as soon as you open the PR, including a draft (or
    automatically via `land.sh`). Use the actual GitHub numbers. For work
    without an issue, name the session when the PR opens. When resuming work
    on an existing PR, use its PR number immediately.
- **Search before you file.** `gh issue list --search "<keywords>"` and
  `gh pr list`; comment on an existing issue instead of opening a duplicate.
  Check for another agent's issue, branch or worktree before starting work on
  the same thing.
- **File an issue for anything you find that is not your current task**: a bug,
  a flaky test, a gap in the docs, a CI problem, a follow-up you chose to skip.
  Do not fix it in the same branch. Title it like a Conventional Commit subject
  (`fix(net): ...`), say what you saw, how to reproduce it, which files, and
  what you expect. Add labels (`bug`, `enhancement`, `documentation`,
  `security`, `performance`, and one `area: *`), plus exactly one
  `model: *` and one `effort: *` label saying which agent should work it
  (`gh label list --search model:` describes each), and any `mcp: *` or
  `skill: *` it needs. Add exactly one `priority: *` (more stars is more
  urgent) and one `size: *` (`XS` to `XL`: how much work, unlike `effort`,
  which is only the model's reasoning setting). Add when they apply:
  `defer: after launch` (can wait until other people can play online),
  `18+` (touches alcohol, drugs or 18+ venues), `tracking` (a parent whose
  work lives in child issues), `needs owner` (a
  decision or a visual sign-off) and `flaky test`. `gh label list` describes
  each; `issue-labels.yml` comments on an issue missing a required one (issues
  opened by the owner or a collaborator; outsiders can't label), and since
  `model`, `effort`, `priority`, `size` and `status` allow one label each,
  adding one removes the others in its group. Assign
  it to the owner (`--assignee dpologdvinity`). Never put secrets in an issue.
- **Pick work you can finish**: skip `tracking`, `is:blocked`, `needs owner` and
  `status: in progress` issues, and prefer more `priority` stars.
- **Blocked issues have no label.** Record a blocker with a "Blocked by" link
  (`gh api -X POST repos/dpologdvinity/daydaze/issues/<n>/dependencies/blocked_by -F issue_id=<its id from gh api .../issues/<m> --jq .id>`)
  and find them with `gh issue list --search "is:open is:blocked"`. GitHub
  drops the flag once every blocker closes.
- **Work from an issue when one exists**: comment when you start and mark it
  `gh issue edit <n> --add-label "status: in progress" --remove-label "status: to do"`
  (if you stop and no other open PR links it, swap it back). In the same edit,
  set the `model:` and `effort:` labels to the model and effort you are
  actually running as, even when the issue suggested others (the new label
  replaces the old one); if no label matches, create it with
  `gh label create` (`model: <name>`, or an effort such as `effort: xhigh`). The labels then record who did the work. `issue-status.yml` keeps every
  issue's status current: `status: in progress` while an open PR from this
  repository links it (a fork's PR doesn't count: set the label by hand),
  `status: to do` once none does, and `status: closed` when it closes.
  Reference it in the PR description with `Closes #n` (or `Refs #n` if it
  stays open), and in the commit body if you like. The PR then gets the
  issue's labels automatically
  (`pr-labels.yml`), and keeps them in step if the issue's labels change.
  When you finish something that has no issue, the PR is enough.
- **One pull request per branch**, with the Conventional Commit subject as the
  title and `.github/pull_request_template.md` filled in: what and why, how it
  was checked (verify, the touched feature's Playwright tests, screenshots you
  looked at), and the linked issue. Open it as a draft while the work is in
  progress. `docs/agents/scripts/land.sh` can open and land it for you. The
  Claude GitHub Action can't open PRs, so it leaves a branch and the main
  session opens the PR.
- **Reviews and CI**: do not merge a PR with a red check, or with checks that
  never ran (a bypass-merge that meets every condition above is fine), and do not
  push to `main` around CI. Answer review comments with a commit or a reply,
  and resolve the thread. Close issues you have fixed with a comment pointing
  at the commit or PR.
- **Keep them small and current**: split a PR that mixes unrelated changes,
  close issues that are done or no longer true, and delete the branch after
  the merge.

## Code Review Rules

For reviewers (`@codex review`, `@claude`, people): flag these, most serious
first. Formatting and lint are CI's job; don't comment on them.

- Age gating: alcohol, drunk effects, drugs or 18+ venues reachable without
  `ADULT_OK` (`src/client/adult.ts`, `src/game/core/age.ts`); real alcohol or
  tobacco brands anywhere.
- Trust boundaries: data from the network, the server or `localStorage` used
  without validation; secrets or keys in code, logs or issues.
- Types: `any`, `as` assertions where a type guard or `as const` works, `!`
  non-null assertions.
- Render cost: allocations inside `useFrame`, new real lights past four, or
  meshes that should be instanced (low-tier budget: 250 draw calls, 600k
  triangles).
- Content rules: AI-generated NPC dialogue, or fewer than 10 handwritten lines
  for a situation; an asset missing from `docs/assets.md` and
  `src/game/core/credits.ts`.
- A new room missing any item of the checklist under Rules.
- Pure logic in `src/game/` without a test, or a bug fix without a test that
  failed before it.
- Sparse or stale comments: missing header comment, undocumented non-obvious
  exports/state/branches, or `.md` docs left outdated by the change.

## Asset pipeline

- When building or improving game content, consider adding suitable new models
  and assets from Sketchfab (CC0 or CC-BY). See `docs/agents/TOOLS.md` for
  the existing search and download tools.
- Archive every downloaded asset in its original, unmodified form on the remote
  `original-assets` branch, including bundled textures and license or attribution
  files, before conversion or optimization. Record its source, creator, license,
  and SHA-256 checksum in the archive. For assets with redistribution restrictions,
  retain the original locally and archive the permitted version instead.
- Every import: archive the original (above), ship close-range models at source
  geometry and textures with distance variants beside them, and audit/split
  large re-import batches into linked issues; the checklist is in
  [docs/asset-lod-audit.md](docs/asset-lod-audit.md#standing-requirements-for-every-import-owner-2026-12-23-1388).
- Use `useDetail()` (not `useQuality()`) for model/LOD selection so the
  **High-quality models** toggle works across presets, while keeping distant
  variants for crowds and far distances. See
  [docs/asset-lod-audit.md](docs/asset-lod-audit.md) for the `original-assets`
  workflow, checksum checks, and current LOD gaps.
- Sound effects (`#1388`, `#1390`, `#1392`): add recordings for interactions and
  events that should make a sound. Beyond Freesound, owner-suggested sources
  include [Mixkit](https://mixkit.co/free-sound-effects/game/),
  [Myinstants](https://www.myinstants.com/en/categories/games/us/), and
  [Sounds Resource](https://sounds.spriters-resource.com/); verify each
  recording's redistribution license before import, credit it in
  `docs/assets.md` and `src/game/core/credits.ts`, and archive the unmodified
  original on `original-assets` when permitted.
- glTF: `npx -y @gltf-transform/cli@4.5.1 optimize in.glb out.glb --compress meshopt --texture-compress webp`
  (on demand, not a dependency). Add
  `--flatten false --palette false --prune-attributes false` when node names,
  material names or UVs matter. Set Blender shape keys to `value = 0` before
  export.
- Blender runs headless:
  `blender --background --factory-startup --python-exit-code 1 --python <script>`.
  Dolls: `build_doll.py` (add `DOLL_SEX=male` for the `-m` files), then
  `bash scripts/optimize-doll.sh`; mocap clips: `art/doll/blender/mocap.py`
  (Mixamo FBX in the git-ignored `mixamo/`).
- Poly Haven: `.venv/bin/polydown`. Kenney, ambientCG and Poly Haven allow
  scripted downloads; itch.io does not, so ask the owner.

## Environment variables

Secrets live in a git-ignored `.env` (loaded by direnv's `.envrc`). Run commands
that need keys through `bash scripts/with-env.sh <command>`; never print `.env`.
Each key and what it's for is in `docs/agents/TOOLS.md`.

| Variable                                                        | Used by                                                    |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| `MESHY_API_KEY`                                                 | The `meshy` MCP server in `.mcp.json`                      |
| `TRIPO_API_KEY`                                                 | `scripts/tripo.sh`                                         |
| `ELEVENLABS_API_KEY`                                            | Offline sound generation (`scripts/assets/gen-sounds.mjs`) |
| `SKETCHFAB_API_TOKEN`, `POLYPIZZA_API_KEY`, `FREESOUND_API_KEY` | Asset search and download                                  |
| `GEMINI_API_KEY`, `POLLINATIONS_API_KEY`, `ITCH_API_KEY`        | Optional reference images and owner library                |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `R2_*`         | Owner-approved infrastructure only                         |

## Commits

Focused Conventional Commits, for example `feat(net): add room copy directory`
or `fix(audio): resume suspended context`.

Fork PR screenshots remain downloadable Actions artifacts; fork runs do not publish gallery folders or PR comments. Permanent archives and inline image grids require `ARTIFACTS_TOKEN`.
