# Character Lab Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Edit character appearance visually and save reviewable source settings.

**Architecture:** A development-only screen reuses HumanDoll. A shared appearance
adapter applies validated asset-specific edits; a Vite plugin writes only its
tracked JSON configuration, using a revision check.

**Tech Stack:** TypeScript, React, R3F, Three.js, Vite.

**Spec:** `docs/superpowers/specs/2026-12-20-character-lab-design.md`

## Global Constraints

- Editor UI and write endpoint exist only in development.
- Never mutate shared geometry or textures; dispose owned clones.
- Validate imported data and reject concurrent overwrites.
- Current look/body settings never write to the game save.

## Review Focus

- Invalid, oversized or externally referenced GLBs report a clear error.
- A stale load cannot replace a newer selection.
- Editing, resetting and unmounting restore original resources.
- Invalid presets and failed storage writes preserve current work.
- Source writes cannot target arbitrary files or silently overwrite other edits.

## Task 1: Appearance settings and application

- [x] Add failing tests for validation, transforms, materials and restoration.
- [x] Implement settings types, tracked defaults and a reversible mesh adapter.
- [x] Integrate part registration and build-specific bone scales with HumanDoll.
- [x] Run focused Node tests and commit.

## Task 2: Editable studio

- [x] Build a standalone development entry and wardrobe link.
- [x] Add part/mesh selection, transforms, materials, body/face and bone controls.
- [x] Add local GLB loading, attachment, morph controls and lifecycle cleanup.
- [x] Add history, presets, import/export, camera views and screenshots.

## Task 3: Source saving, instructions and verification

- [x] Test a development-only fixed-path writer with validation and revisions.
- [x] Add Save to code, conflict/error feedback and source diff preview.
- [x] Add in-app help and a repository usage guide.
- [x] Run focused browser checks, inspect screenshots, open draft PR.
- [ ] Address CI/reviews, review current-head screenshots and land the PR.

## Review record

Fresh reviewer found late face-texture synchronization and attachment-dependent
import fitting bugs. Both received failing regression tests and fixes. Further
checks cover compressed skinned bounds, LOD visibility, and avoiding geometry
copies for unused/material-only edits. Seventeen focused Node tests pass; the
focused browser interaction test passes. Studio and imported-hair screenshots
were inspected. A production build passed without the editor entry.

Remote validation and landing remain pending GitHub's hosted-runner backlog
(issue #980). Do not merge before required checks and current-head screenshots
are reviewed. The review also checked file-write ownership, per-build saves, model-space fitting, and LOD visibility.
