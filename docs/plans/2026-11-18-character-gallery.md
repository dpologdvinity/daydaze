# Character Appearance Gallery Implementation Plan

Status: done (PR #744; the gallery later became manual in PR #1553). The scripts now live in `scripts/appearance/`; `scripts/appearance-paths.ts` no longer exists.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Attach a complete, labeled appearance-option gallery to PR runs that can change character visuals.

**Architecture:** A shared pure TypeScript case catalog drives both the existing character lab and a Playwright capture script. A dedicated PR workflow selects relevant changes, shards captures, and publishes an HTML gallery with PNGs and a manifest.

**Tech Stack:** TypeScript, Node test runner, Playwright, existing R3F character lab, GitHub Actions.

**Spec:** `docs/specs/2026-11-18-character-gallery-design.md`

## Global Constraints

- Sample face and body sliders at minimum, midpoint, and maximum.
- Capture each option independently on both feminine and masculine builds, including unlockable options.
- Reuse the installed Playwright and R3F stack without new dependencies.
- Use read-only PR permissions, including for fork PRs.
- Keep capture tooling out of production gameplay.
- Run exhaustive captures and the merge checks on GitHub rather than loading the owner's machine.

## Review Focus

- A new catalog option must enter the case list without editing screenshot lists.
- Makeup colors and strength must remain visible against their baseline.
- Async texture completion must precede capture, including after cached loads.
- Irrelevant PR paths must skip rendering; deleted visual assets must still trigger it.
- A failed shard or missing image must fail the workflow while preserving diagnostics.

### Task 1: Case catalog and PR selection

**Files:** Create `src/client/avatar/appearanceCases.ts`, `src/client/avatar/appearanceCases.test.ts`, `scripts/appearance-paths.ts`, and `scripts/appearance-paths.test.ts`.

**Interfaces:** Export `appearanceCases()` returning typed records with a unique ID, feature label, option label, look, body proportions, swimwear, and framing; export `affectsAppearance(files: readonly string[]): boolean` for PR selection.

- [ ] Write failing Node tests that check unique IDs, valid serialized looks, every current option on both builds, slider samples, visible makeup baselines, and relevant versus unrelated paths.
- [ ] Run the two test files under `nice -n 19`; confirm they fail before implementation.
- [ ] Implement catalog expansion directly from game catalogs and documented visual path selection.
- [ ] Re-run focused tests and confirm all pass.
- [ ] Commit the catalog and selector with their tests.

### Task 2: Render and capture

**Files:** Modify `src/client/avatar/lineup.tsx`; create `scripts/appearance-shots.ts` (now `scripts/appearance/appearance-shots.ts`); update texture readiness reporting only where existing signals cannot establish capture readiness.

**Interfaces:** The lab accepts `?appearance=<case-id>` and renders exactly that case; the runner accepts shard index/count and an optional smoke selection, writing PNGs and a manifest into a dedicated output directory.

- [ ] Fetch current Playwright documentation for capture readiness and screenshot APIs.
- [ ] Add deterministic feature framing and frozen poses to the lab using the shared case catalog.
- [ ] Ensure readiness includes loaded models, painted textures, and settled rendered frames; expose an explicit completion signal.
- [ ] Implement screenshot capture with bounded per-case timeouts, asset/error checks, safe filenames, cleanup, and nonzero exit on failure.
- [ ] Add meaningful tests for sharding and artifact completeness where those functions are pure.
- [ ] Run a browser smoke selection covering a face, outfit, slider, side detail, and swimsuit; inspect each image.
- [ ] Commit the capture implementation.

### Task 3: Workflow and gallery artifact

**Files:** Create `.github/workflows/appearance-gallery.yml` and `scripts/appearance-gallery.ts` (now `scripts/appearance/appearance-gallery.ts`); update `docs/guides/dev-tools.md` with triggers, coverage, artifact instructions, and local invocation.

**Interfaces:** The workflow runs on PRs to main with relevant changed paths, launches bounded capture shards, and publishes a unified `character-appearance` artifact containing `index.html`, PNGs, and coverage data.

- [ ] Test index escaping and missing-image detection with small temporary manifests.
- [ ] Implement artifact assembly and a browsable labeled index.
- [ ] Add read-only PR jobs, explicit head checkout, bounded concurrency/timeouts, always-upload diagnostics, seven-day retention, and a run-summary artifact link.
- [ ] Document how path selection approximates visual impact and how to maintain its list.
- [ ] Run focused tests, formatting, lint, and type checks under `nice -n 19`.
- [ ] Review the complete diff against the approved coverage; commit, push a draft PR, and run GitHub verification and exhaustive gallery capture. Inspect captured results and fix failures before reporting completion.
