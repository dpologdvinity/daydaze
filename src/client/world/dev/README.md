# src/client/world/dev

The dev panel (press `` ` `` in development). It is dev-only: `../DevTools.tsx` re-exports the panel and probe, and `World.tsx` and `App.tsx` load them through `import.meta.env.DEV` dynamic imports so production never ships it. Every control and handle is documented in [`docs/guides/dev-tools.md`](../../../../docs/guides/dev-tools.md).

## Files

| File                                   | What it does                                                                                                          |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `DevPanel.tsx`                         | The panel itself, outside the Canvas: compact draggable header, budget strip, minimized pill mode and tabbed sections |
| `devPanel.css`                         | Scoped styles for the dev panel (imported only by `DevPanel.tsx`, dropped from production builds)                     |
| `DevProbe.tsx`                         | The panel's half inside the Canvas: samples `gl.info`, player pose, applies view switches (wireframe, grid, etc.)     |
| `RenderSection.tsx`                    | Render controls: exposure, fog, field of view and a switch and intensity per light                                    |
| `Inspector.tsx`                        | What shift+click (or the scene tree) selected, with transform, visibility and first material editable                 |
| `SceneTree.tsx`                        | The live scene graph, folded by default, with a search over names and types                                           |
| `widgets.tsx` (+ test)                 | Small building blocks: fold-away section, dropdown, toggle chip, slider row, copy button, and the `format.ts` helpers |
| `store.ts` (+ `store.test.ts`)         | The shared state that carries readouts and switches between the Canvas and the DOM panel                              |
| `sceneUtil.ts` (+ `sceneUtil.test.ts`) | Scene walks: wireframe on every material, object and light counts, a picked object's world box                        |
| `transform.ts` (+ `transform.test.ts`) | Reads and writes the selection's transform, for an object or one instance of an instanced mesh                        |
| `inspectorUtil.ts` (+ test)            | Pure helpers: scene-tree type filters, geometry and texture readouts, material user counts, the edit ledger           |
| `format.ts` (+ test)                   | Pure helpers: hour format, fps and budget status tones, sample buffers and stats, the backquote-key guard             |
| `commandSearch.ts` (+ test)            | Fuzzy search and ranking for the command palette                                                                      |
| `CommandPalette.tsx`                   | The Ctrl/Cmd+K palette: rooms, city spots, games, nights, events, tabs and actions                                    |
| `cameraPresets.ts` (+ test)            | Camera preset math, screenshot sizes and turntable orbit step                                                         |
| `goHistory.ts` (+ test)                | Recent jumps, named bookmarks (in localStorage), share URL builder, time scale and season date presets                |
| `GoExtras.tsx`                         | The Go tab's recent jumps, bookmarks, time scale, season date and city schedule overrides                             |
| `PlayerExtras.tsx`                     | Player tab extras: set coins, test triggers, reset onboarding or wipe the save, cold energy slider                    |
| `ViewExtras.tsx`                       | View tab extras: hide HUD, camera presets, turntable, PNG capture and debug overlay switches                          |
| `DebugOverlays.tsx`                    | Canvas overlays: walkable area, shadow frusta, vertex normals                                                         |
| `ColdReachOverlay.tsx`                 | Canvas overlay: sneeze and cough cones, avoidance rings and germ clouds                                               |
| `AudioTab.tsx`                         | Audio tab: shared mixer controls and sound test boards                                                                |
| `NetExtras.tsx`                        | Net tab: the online frame log with filter, pause, clear and copy                                                      |
