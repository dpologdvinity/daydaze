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

- Invalid, oversized or externally referenced GLBs fail recoverably.
- A stale load cannot replace a newer selection.
- Editing, resetting and unmounting restore original resources.
- Invalid presets and failed storage writes preserve current work.
- Source writes cannot target arbitrary files or silently overwrite other edits.

## Task 1: Appearance settings and application

- [ ] Add failing tests for validation, transforms, materials and restoration.
- [ ] Implement settings types, tracked defaults and a reversible mesh adapter.
- [ ] Integrate part registration and build-specific bone scales with HumanDoll.
- [ ] Run focused Node tests and commit.

## Task 2: Editable studio

- [ ] Build a lazy development entry and wardrobe link.
- [ ] Add part/mesh selection, transforms, materials, body/face and bone controls.
- [ ] Add local GLB loading, attachment, morph controls and lifecycle cleanup.
- [ ] Add history, presets, import/export, camera views and screenshots.

## Task 3: Source saving, instructions and verification

- [ ] Test a development-only fixed-path writer with validation and revisions.
- [ ] Add Save to code, conflict/error feedback and source diff preview.
- [ ] Add in-app help and a repository usage guide.
- [ ] Run focused browser checks, inspect screenshots, open draft PR.
- [ ] Address CI/reviews, review current-head screenshots and land the PR.
