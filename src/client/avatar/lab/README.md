# src/client/avatar/lab

The Character Lab: a standalone development studio (its own `index.html` entry) for editing the real doll and saving art settings. It loads no city or gameplay UI.

## Files

| File               | What it does                                                             |
| ------------------ | ------------------------------------------------------------------------ |
| `index.html`       | The page for the lab (served by the dev server only)                     |
| `main.tsx`         | Entry point that mounts the lab                                          |
| `CharacterLab.tsx` | The workbench screen: panels, state and save/import wiring               |
| `LabStage.tsx`     | The 3D stage; shares `HumanDoll` with the game, plus camera and gizmos   |
| `LabControls.tsx`  | Plain-language sliders with precise numbers and original values          |
| `viewTools.ts`     | Debug looks for the character (wireframe and similar)                    |
| `importGlb.ts`     | Local-only GLB import that rejects external fetches and frees resources  |
| `session.ts`       | Portable lab sessions, validated on import, separate from gameplay saves |
| `lab.css`          | Styles scoped to the lab screen                                          |

## Connections

Renders through [`../human/`](../human/README.md); the appearance settings it edits live in [`../appearanceSettings.ts`](../appearanceSettings.ts) and [`../appearanceEdits.ts`](../appearanceEdits.ts), and "Save to code" writes [`../appearance.json`](../appearance.json) through the dev server's writer in `scripts/appearance/`. The full guide is `docs/guides/character-lab.md`.
