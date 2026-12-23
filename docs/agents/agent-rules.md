# Rules for Daydaze build agents (read fully before starting)

- Repo: Daydaze, an R3F/three.js browser social game. Read CLAUDE.md (project rules), docs/VISION.md briefly, and the relevant parts of docs/plans/2026-10-26-real-world-pass.md (Asset map, Owner's ideas).
- Work ONLY in your assigned worktree directory, on your feat/`<name>` branch. node_modules is a symlink: never `npm install`. Do not touch the main checkout (~/git/daydaze itself) or other worktrees.
- Run `bash docs/agents/scripts/setup-git.sh` once per clone before you fetch. Worktrees share the remote refs, and without the raised timeouts two agents fetching at the same time fail with `cannot lock ref`. Safe and idempotent to rerun.
- The owner's current scenery direction (2026-11-14, supersedes the earlier ordinary NYC goal): another world with allure and wonder, high-quality 3D scenery and every street distinguishable. Repetitive apartment blocks, Sims-like suburbia and toy-like Roblox scenery fail the brief. Use glamorous fantasy architecture, layered greenery and distinct silhouettes in daylight and in the skyline; see docs/specs/2026-11-14-dream-city.md. The owner permits bespoke Blender scenery after searching free assets first.
- Asset pipeline: FBX/OBJ -> glTF with `blender --background --factory-startup --python-exit-code 1 --python <your script>`; then `npx -y @gltf-transform/cli@4.5.1 optimize in.glb out.glb --compress meshopt --texture-compress webp` (add `--flatten false --palette false --prune-attributes false` if node names/UVs matter). Keep scripts that build assets in the repo (art/`<area>`/ or scripts/) so they are reproducible. Merge pieces and instance per kind; keep GLB sizes small (load speed matters).
- Source fidelity: archive the unmodified licensed source files and textures on `original-assets`, with their attribution and game model mapping. Preserve full authored near geometry and original material maps in High-quality models mode. Document any necessary performance reduction and the triangle counts, and use lighter distant twins. Include screenshots of every new or modified model in its PR.
- Stylize to the house look: our palette, box-mapped tiling breakup + weathering (`boxMapped(material, scale, { weather })` in src/client/city/worldTexture.ts), day/night dimming (`dimForDay`). See src/client/city/CityTrees.tsx (just merged) for the instanced-GLB-with-LOD pattern.
- Render budget on the low tier: under 250 draw calls, under 300k triangles (the city is already ~270-300k on low, so new city content must be near-free on low: LOD/cull/instancing), at most 4 lights. Allocate nothing inside useFrame.
- TDD for pure logic in src/game/ (Node test runner, `node --test`), TypeScript strict, no `any`, every file has a header comment like its neighbors, American spelling.
- Playwright: always set a unique PORT (e.g. `PORT=<your Vite port + 100>`), because 5195 is often taken by someone else's server and the run then fails instantly.
- Browser runs (screenshots and Playwright) use SwiftShader. Start your own Vite dev server on your assigned port (`npm run dev -- --port <PORT> > /tmp/vite-<PORT>.log 2>&1 &`), and run screenshots with `BASE_URL=http://localhost:<PORT> node --experimental-strip-types scripts/screenshots.ts <shot>` (one shot per process; it prints draw calls and triangles; add a shot to scripts/screenshots.ts if you need a new view). LOOK at every screenshot (Read the PNG) and judge it honestly against the owner's verdict. Stop your dev server by PID when done (find it with `ss -ltnp | grep <PORT>`); never `pkill -f`.
- Before finishing: run targeted unit tests (`nice -n 19 node --experimental-strip-types --test <file>`) and `npx prettier --write` on your files; do not run `npm run verify` locally (CI runs lint, tests, typecheck and build on GitHub). Commit on your branch with Conventional Commits, small and logical. Never commit secrets: .mcp.json, .codex/config.toml, .env, .claude/settings.local.json and .superpowers/ stay git-excluded. Never push to `main` and never deploy.
- Final report (your last message): what you built, before/after screenshots paths and their draw calls/triangles on low, commit SHAs, test results, anything unfinished or that the owner must download (Sketchfab/itch need the owner).
- Credits: every downloaded asset gets a row in docs/assets.md (5 columns: Title | Author | License | URL | Used for, in the right group table) AND an identical entry in src/game/credits.ts; src/game/credits.test.ts fails if they differ. Get these files from `origin/main` (merge only if you have a conflict).
- Sketchfab downloads are now scriptable: SKETCHFAB_API_TOKEN is in the main checkout's `.env` (never print it). `GET https://api.sketchfab.com/v3/models/<uid>/download` with header `Authorization: Token $SKETCHFAB_API_TOKEN` returns a temporary glTF/GLB zip URL. Only CC0 / CC-BY (check the model's `license` field via /v3/models/`<uid>`); never NC, ND, "Standard" or "Free Standard". Search: /v3/search?type=models&q=...&downloadable=true&animated=true. Run any command that needs a key through `bash scripts/with-env.sh <command>` (from your worktree; it loads the main checkout's .env; never read, cat or echo .env or the keys).
- Poly Pizza API: POLYPIZZA_API_KEY is in the main checkout's `.env` (never print it). Search with `GET https://api.poly.pizza/v1.1/search/<query>` (header `x-auth-token: $POLYPIZZA_API_KEY`); each result has Title, Creator, Licence (CC0 or CC-BY) and a Download URL for the GLB. Model details: `/v1.1/model/<id>`. Faster and more reliable than scraping the site.
- Freesound API: FREESOUND_API_KEY in the main checkout's `.env`. Search `GET https://freesound.org/apiv2/search/text/?query=<q>&filter=license:"Creative Commons 0"&fields=id,name,username,license,previews,duration&token=$FREESOUND_API_KEY`; use the HQ preview MP3 (`previews.preview-hq-mp3`) or OGG for CC0 sounds (original-file downloads need OAuth). Prefer CC0; CC-BY needs credits. Prefer real recordings from Freesound over generated ElevenLabs sounds when one fits; use ElevenLabs when nothing fits.
- API keys: ALWAYS use `bash scripts/with-env.sh <command>` (on main since 2026-10-26; rebase to get it) for anything that needs SKETCHFAB_API_TOKEN, POLYPIZZA_API_KEY, FREESOUND_API_KEY or ELEVENLABS_API_KEY. Never source, read or print .env yourself. Never deploy or touch Cloudflare/R2.
- New on main (2026-10-26): `@three.ez/instanced-mesh` (InstancedMesh2: per-instance culling + LOD; prefer it for many instances), `toktx` on PATH (KTX2 textures via gltf-transform etc1s/uastc). Rebase to use them.
- Code review: before reporting a feature done, run the `superpowers:requesting-code-review` skill on your branch (BASE = `git merge-base main HEAD`), fix Critical/Important findings with a test each, and list Minor ones in your report.
- Code-review subagents you dispatch report to the lead (team-lead), not back to you. Run the `superpowers:requesting-code-review` checklist yourself inline on your diff (read the diff against its checklist) or message team-lead for the findings.
- (2026-11-04) Owner downloads live in ~/git/daydaze/local-assets/downloads/game/ (animals in ~/git/daydaze/local-assets/downloads/game/animals/). Mixamo clips in ~/git/daydaze/mixamo/ are named Name_Description with dashes for spaces: check there before asking for a download. Meshy and Tripo cost credits: use them only for something no free download covers, and ask the owner first.
- Merging `main` (only to resolve a conflict, or when a failure on your branch is already fixed on `main`): after resolving conflicts, `grep -rn "^<<<<<<<" .` must be empty before `git add`; never `git add -A` over unresolved code files. Use `git merge origin/main` (no rebase).
- Before reporting: push your branch and open its draft PR, then wait until GitHub CI and targeted `browser-test.yml` / `screenshots.yml` runs are green, look at the screenshots, mark the PR ready, and see it through to the merge ("You own your PR until it merges" in AGENTS.md). Never push to main.

## Browser tests on GitHub (preferred, 2026-11-07)

The local browser lock is a bottleneck (one CPU-rendered browser at a time). For Playwright TESTS, push your branch and run them on GitHub's free runners instead, in parallel with everyone else:

```bash
git push -u origin <branch>      # feature branches may be pushed; never push main yourself
# every gh call counts against one 5000-an-hour account limit shared by all agents: watch with --interval 60, never poll in a loop
bash docs/agents/scripts/gh-retry.sh workflow run browser-test.yml --ref <branch> -f grep="<exact test title fragment>"
bash docs/agents/scripts/gh-retry.sh run list --workflow browser-test.yml --branch <branch> -L 5 --json databaseId,createdAt   # pick the run created after your dispatch, then: gh-retry.sh run watch <id> --interval 60 --exit-status
bash docs/agents/scripts/gh-retry.sh run view <id> --log-failed     # on failure; artifacts: gh-retry.sh run download <id>
# Diagnose a red browser test (samples screencast frames + data-* lines from error-context.md):
bash scripts/trace-frames.sh <id> [test-title-grep]
# Then Read the printed /tmp/trace-<id>/<title>/frame-*.jpg paths to see where the player stood.
```

Rate limits: check `gh api rate_limit -q .resources.core` before a burst. Prefix dispatch and review reads with `bash docs/agents/scripts/gh-retry.sh` (e.g. `... gh-retry.sh workflow run ...`), which waits for the reset on a 403/429 and retries. Read a PR's review threads, checks and reviews with one GraphQL query (`gh api graphql`; `gh pr view --json` has no review threads), not one call per item. When the quota is gone, do local work (code, local tests) until the reset instead of retrying.

If a client browser shard is canceled right after its last test passes, check
whether the job reached its 60-minute cap before publishing its results. If it
did, rerun the failed jobs with `gh run rerun <id> --failed`.

Use the local lock only for SCREENSHOTS (scripts/screenshots.ts) and keep each hold under ~10 minutes. Grep only the 1-2 exact tests your change touches — never broad words like "park" or "seat".
Screenshots on GitHub too (works, ~2 min):

```bash
gh workflow run screenshots.yml --ref <branch> -f shots="<name> <name>"   # names from scripts/screenshots.ts
id=$(gh run list --workflow screenshots.yml --branch <branch> -L 1 --json databaseId -q '.[0].databaseId'); gh run watch $id --interval 60 --exit-status; gh run download $id -n screenshots -D /tmp/shots-$id
```

The local browser lock is now a last resort only. When you must run a local Playwright test (headless shell segfaults on this machine, so `playwright.local.config.ts` uses full Chromium against a running dev server), start the dev server (`npm run dev -- --port <PORT> --strictPort &`, default `5195`), run one test (`PORT=<PORT> npm run test:e2e:local -- -g "<title>"`), kill only the server PID you started, and delete `test-results/`.

## Verify on GitHub, not locally (2026-11-07, owner: don't load my computer)

`npm run verify` runs automatically on GitHub (verify.yml, ~1.5 min) for pushed `ci/**` branches that do not already have an open PR (`ci.yml` runs the same checks on every PR). So: commit, push, read the result:

```bash
git push origin <branch>    # if the remote branch was rebased (force needed), push to a fresh name instead: git push origin HEAD:refs/heads/ci/<name>-<short-sha>
id=$(gh run list --workflow verify.yml --branch <pushed-ref> -L 1 --json databaseId -q '.[0].databaseId'); gh run watch $id --interval 60 --exit-status; gh run view $id --log-failed
```

Don't run the full `npm run verify` locally. For quick local checks of one file use `nice -n 19` (e.g. `nice -n 19 node --test <file>`). Never run local browser renders (screenshots/profiling) except as a last resort, and then under `nice -n 19`. Stop every dev server you start as soon as you're done with it.

## Processes (hard rule, 2026-11-07)

Only ever kill PIDs you started yourself and recorded (capture `$!` at launch). Never kill by name or pattern (`pkill -f`), and never kill something because it uses CPU: the owner works on this machine, and an agent killed one of the owner's own jobs ("pt_main") on 2026-11-07.

## PR speed (2026-12-20, from the #864 and #943 retros)

1. Read Sourcery's review as soon as it posts and fix everything in one push, before CI runs again.
2. Split a PR by slice (client, server, schema) so each gets few review comments and few CI restarts. Keep a PR draft until its own slice is done, then mark it ready and merge it without waiting for the other slices of the issue.
3. Never poll with `gh pr checks --watch`: it hits the API rate limit and blocks reading comments. Use one long `sleep` then a single check (`gh event listen` is not enabled for the owner account; fall back to `gh pr checks <n> --watch --interval 60` once, never in a loop).
4. Run `npm run types:server` once in each new worktree, and again before a merge commit (it runs the eslint hook over every file merged in from `main`). The type-aware eslint pre-commit hook fails the first commit without it, and takes 2 to 4 minutes, so batch commits.
5. Measure on CI, not locally, when the machine is loaded. Check `uptime` first: a load average near 40 (other agents) makes local browser measurements useless.
6. Try a new Playwright spec once (one test, `nice -n 19`, per the last-resort rule above) against a local build before pushing it. A spec that waits on a counter refreshing every 30 frames times out on CI's software renderer and costs a full browser cycle.
