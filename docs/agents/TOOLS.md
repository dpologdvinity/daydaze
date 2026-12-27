# Tools available to agents (as of 2026-11-07)

Agent-only notes. Re-check with `claude mcp list` and `/plugin` (Claude),
`.codex/config.toml` (Codex) or `.agents/plugins/daydaze-3d/` (Antigravity)
when something seems missing; update this file when the owner changes them.

## MCP servers

| Server | Use | Notes |
| --- | --- | --- |
| `threejs-devtools-mcp` | inspect the live three.js scene: scene tree, draw-call breakdown, materials, textures, instanced meshes, skeletons, perf snapshot | one shared HTTP server for all three agents: `bash scripts/threejs-devtools-server.sh` (:9231), pointed at Vite on :5173 (`set_dev_port` to change); for a specific page open its proxy with `scripts/threejs-bridge.ts` (full Chromium; the headless shell segfaults here): steps and the `__dd` / `window.labScene` fallback in `docs/guides/dev-tools.md`. LIVE PREVIEW tools change the browser only, never source. Claude, Codex and Antigravity |
| `chrome-devtools` | live Chrome on 127.0.0.1:9222: perf traces, console, network, screenshots | Claude, Codex and Antigravity |
| `context7` (plugin + standalone) | library docs (three, drei, R3F, Vite, Playwright…) | duplicate entries, harmless |
| `meshy` | AI 3D generation | Claude only; costs the owner credits: ask first; subscription ends ~2026-11-16 |
| `blender-official` | official Blender Lab MCP server: 26 tools (run Python in Blender, scene and datablock summaries, bpy API and manual search, viewport and thumbnail renders) | Claude, Codex, Antigravity and opencode. Setup and limits below |

### `blender-official` (Blender Lab MCP, Blender 5.1+)

Two parts joined by a TCP socket: a Blender extension (`mcp`, from `projects.blender.org/lab/blender_mcp`) and a stdio server `blender-mcp` (Python, in a uv venv at `~/.local/share/blender-mcp-official/.venv`). The older community `mcp-for-blender` uses port 9876; this one uses 9877 so both can run.

- One-time setup: `bash scripts/blender-mcp.sh setup` (clones the repo to `~/.cache/blender_mcp_src`, builds and enables the extension in the user's Blender, creates the venv).
- Start: nothing by hand. The MCP entrypoint `bash scripts/blender-mcp.sh` starts `blender --background --online-mode --command blender_mcp --port 9877` if the port is closed (log in `/tmp/blender-mcp-official/`), then runs the stdio server. `--online-mode` is required or the add-on refuses to start.
- Headless limits: the `_for_cli` tools and `execute_blender_code` work; screenshot, `jump_to_*` and viewport tools need a Blender with a UI (start Blender normally and use the add-on's Start button, or set `BLENDER_MCP_PORT=9876`).
- It runs LLM-written Python with no sandbox: it can read and delete anything the user can. Keep work inside the worktree and never point it at secrets.
- Stop it: kill the `blender` PID on 9877 (`ss -ltnp | grep 9877`).

Browser tests use the repo's Playwright (`npm run test:e2e:*`), not an MCP server.

## Plugins

- User scope on: superpowers, code-review, code-simplifier, codex, commit-commands,
  context7, github, intelligent-compact, playground, ponytail, pyright-lsp,
  security-guidance, caveman.
- User scope off: feature-dev, pr-review-toolkit (for whole-branch reviews use
  the `code-review` plugin or a `general-purpose` agent with the
  superpowers code-reviewer prompt).
- Project: typescript-lsp only.

## Project skills (`.agents/skills/`, linked from `.claude/skills/`)

three-best-practices, r3f-best-practices, threejs-asset-pipeline,
threejs-shaders, threejs-3d-generator (Tripo), threejs-audio-generator
(ElevenLabs), `blender-bake-export` (bake, export and verify a GLB; `art/lib/blender/`), and 28 `blender-*` skills for headless `bpy` work (start at
`blender-core`; scenery: `blender-geometry-nodes`, `blender-pbr-materials`,
`blender-texture-baking`, `blender-lighting-lookdev`, `blender-export-pipelines`,
`blender-game-optimization`). Reinstall others from the sources in `skills-lock.json`.

## Other tools

- `docs/agents/scripts/gh-retry.sh <gh args>`: runs `gh`, waits out a
  GitHub rate limit (shared 5000/hour) and retries; see `agent-rules.md`.
- `.venv/bin/polydown`: Poly Haven downloads (`hdris`, `textures`,
  `models -mf gltf`, `-s 1k`, `-f <folder>`).
- `codecovcli` (`uv pip install codecov-cli`): Codecov CLI for inspecting or
  uploading coverage reports locally (read tokens from the environment; never
  commit or print them).
- `blender` 5.x at `blender` (batch: `--background --factory-startup --python-exit-code 1 --python`).
- gltf-transform via `npx -y @gltf-transform/cli@4.5.1` (flags in CLAUDE.md).
- Downloads: Kenney, ambientCG, Poly Haven direct; itch.io (Quaternius) blocks
  scripts — ask the owner. Owner zips: `~/git/daydaze/local-assets/downloads/game/`.
- Architecture sources (owner, 2026-11-14): BlendKit, Quaternius/itch.io,
  Poly Haven models/textures, Fab, ambientCG, ShareTextures, CGBookcase,
  Poly Pizza, Kenney, KayKit and CGTrader. Check each asset license before
  importing. The Medieval Village MegaKit Standard is now in the owner zips
  (Quaternius, CC0). BlendKit free CC0 downloads can be fetched through its
  public asset/search/download API; respect model-specific terms.

## External agent sessions (2026-10-26)

- Codex: plugin `codex` (agent `codex:codex-rescue`, `/codex:setup` ready, ChatGPT login). Headless build tasks: `codex exec -s workspace-write -c sandbox_workspace_write.network_access=true --add-dir ~/git/daydaze/.git --add-dir /tmp --add-dir ~/git/daydaze/node_modules -C <worktree> - < task.md` (owner says use `codex --yolo`, the alias of `--dangerously-bypass-approvals-and-sandbox`; Claude Code's auto-mode classifier blocked that on 2026-10-26 until the owner adds a Bash permission rule for it, so the sandboxed form is the fallback).
- Antigravity: plugin `cc-gemini-plugin` (agent `cc-gemini-plugin:gemini-agent`). Use its bridge, not raw `agy --print` (print mode can't approve edits): `node ~/.claude/plugins/cache/cc-gemini-plugin/cc-gemini-plugin/2.0.0/skills/gemini-integration/scripts/gemini-bridge.mjs --cwd <worktree> --format stream-json --timeout 5400 -- "<task>"`. Its Claude models hit the account quota on 2026-10-26 (resets ~2026-10-31), and Gemini 3.8 Flash hit it the same evening (resets ~2026-10-31 too). Quota was back on 2026-11-06 (models: gemini-3.8-flash-high/medium/low, claude-sonnet-4-6, claude-opus-4-6-thinking, gpt-oss-120b-medium; pick with `--model`). Gemini 4 Hydrogen (`gemini-4-hydrogen-low/medium/high/xhigh`) arrived by 2026-11-30 and replaces 3.8 Flash for issues labeled `model: gemini-4-hydrogen`. Its long runs tend to stall waiting on backgrounded commands: give it bounded tasks and tell it to run commands in the foreground.
- Give each its own worktree and Vite port; they read `docs/agents/agent-rules.md` (download-first, flock browser runs).

## API keys in .env (owner-added 2026-10-26; git-ignored, never print or commit)

- `GEMINI_API_KEY`: Google Gemini API (concept sheets, texture, decal and sky references). Paid per call: use sparingly; ask the owner before bulk use.
- `TRIPO_API_KEY`: Tripo 3D generation (`scripts/tripo.sh`). Costs credits: ask the owner first. Free downloads come first.
- `ELEVENLABS_API_KEY` (owner plan, 2026-10-26): 40k credits/month; Sound Effects, Music, Voice Design, TTS, Speech to Text, Dubbing, Image & Video; all endpoints. Use for ambience, sound effects, music beds and (owner-approved) voiced lines. Budget: keep a running tally of credits spent per task in its report; generate once, save the files under public/audio/ (compressed, e.g. Opus/OGG or MP3 at modest bitrate), never call the API at runtime. The threejs-audio-generator skill covers the workflow.
- `POLLINATIONS_API_KEY` (owner-added 2026-10-26): Pollinations.ai image/text generation; optional, not needed so far.
- `MESHY_API_KEY`: Meshy premium bought 2026-10-16; the owner cancels before the next renewal (~2026-11-16). 2,680 credits left on 2026-10-26, lost at cancellation: propose worthwhile uses before then, ask before spending. Costs: text/image-to-3D 20-35, rig 5, animate 3 per action.
- `POLYPIZZA_API_KEY` (owner-added 2026-10-26, in `.env` and `.envrc`): `GET https://api.poly.pizza/v1.1/search/<query>` with header `x-auth-token`; results carry Title, Creator, Licence and a GLB Download URL; `/v1.1/model/<id>` for one model.
- `FREESOUND_API_KEY` (owner-added 2026-10-26): Freesound APIv2 text search with `token=`; CC0 previews (HQ MP3/OGG) download with the token; originals need OAuth. Prefer real CC0 recordings, ElevenLabs when nothing fits.
- `ITCH_API_KEY` (owner-added 2026-10-26): itch.io server-side API (`https://itch.io/api/1/<key>/...`): lists the owner's own uploads and purchases (`my-owned-keys`); it does not download arbitrary free packs, so free itch.io packs still need the owner unless they are in the owner's library.
- `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` (owner-added 2026-10-26): Cloudflare and R2 credentials. Standing rule unchanged: never deploy, publish, upload to R2 or change Cloudflare resources without the owner's explicit approval for that action. Possible future use (ask first): host large assets (models, audio) on R2 instead of in the repo.
- `SKETCHFAB_API_TOKEN` (owner-added 2026-10-26, in `.env` and `.envrc`): scripted Sketchfab downloads. `GET https://api.sketchfab.com/v3/models/<uid>/download` with `Authorization: Token <token>` returns a temporary glTF zip URL. CC0/CC-BY only (check `license`); never NC/ND/Standard. Credit CC-BY in docs/assets.md + credits.ts. `art/lib/blender/acquire.py` and `decide.py` search and download it (and Poly Pizza) automatically when run via `bash scripts/with-env.sh`.
- `tripo3d` 1.0.0 Python SDK is installed in the repo's uv `.venv` (owner, 2026-10-26): `.venv/bin/python -c "import tripo3d"`; uses `TRIPO_API_KEY`. Costs credits: ask first.
- ElevenLabs CLI: `npx -y @elevenlabs/cli@latest onboard ...` (key read from `.env`; it made `.env` owner-only readable). Never print the env file; verify with `onboard check`.

## Packages and tools added 2026-10-26

- `@three.ez/instanced-mesh` (MIT): InstancedMesh2 with per-instance frustum culling, LOD and sorting: use it for trees, furniture, crowds and facades instead of plain InstancedMesh with `frustumCulled = false`.
- `@elevenlabs/elevenlabs-js` (dev): offline sound/music generation (`scripts/assets/gen-sounds.mjs`).
- KTX-Software 4.4.2 in `~/.local/opt/ktx` (`toktx`, `ktx` on PATH via `~/.local/bin`): KTX2/Basis GPU textures, e.g. `npx -y @gltf-transform/cli@4.5.1 etc1s in.glb out.glb` or `uastc`; three needs `KTX2Loader` with the basis transcoder (drei `useGLTF` accepts it).
- ffmpeg (Homebrew) for audio transcoding.
- `cloudflare` SDK: Python only (in the uv `.venv`; the npm package was dropped, use `npx cloudflare@7` if needed), owner-installed 2026-10-27, for future R2/infra scripts. Any call that creates, uploads, deploys or changes Cloudflare resources needs the owner's explicit approval first.
- `scripts/with-env.sh <command>`: runs a command with the .env keys loaded (owner permission rule in .claude/settings.json).
- `npm run probe -- "<query>" [--port 5195] [--compare <port>] [--seconds 20]`: dev-only CLI scene cost probe (`scripts/probe.ts`, full Chromium on SwiftShader); measures fps, `__dd.gl.info`, and top `InstancedMesh` / scene-group triangles, with optional two-server comparison (`docs/guides/dev-tools.md`).

## Claude Code GitHub Action (`@claude`)

`.github/workflows/claude.yml` runs `anthropics/claude-code-action` (pinned to a commit SHA, v1.0.283). Comment `@claude <request>` on an issue or PR, in a PR review, or in a new issue's title or body, and Claude answers in a comment or pushes a `claude/` branch with a link to open the PR. It reads `CLAUDE.md` and `AGENTS.md` from the checkout and is told to use Conventional Commits.

- Free: it signs in with the owner's Claude subscription (`CLAUDE_CODE_OAUTH_TOKEN`), not an API key, so runs count against the subscription's usage limits. Jobs time out at 30 minutes, one run per issue or PR.
- Public repo: only `dpologdvinity` can trigger it (`github.event.sender.login` check); the action also needs write access, and skips PRs from forks.
- Owner setup, once: install the Claude GitHub App (<https://github.com/apps/claude>) on the repo, run `claude setup-token` locally, then `gh secret set CLAUDE_CODE_OAUTH_TOKEN -R dpologdvinity/daydaze` and paste the token.
- Update the pin by looking up the new tag's commit SHA (`gh api repos/anthropics/claude-code-action/commits/<tag> -q .sha`); an annotated tag's ref SHA is the tag object, not the commit.
