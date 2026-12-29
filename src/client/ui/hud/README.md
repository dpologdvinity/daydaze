# src/client/ui/hud

The 2D heads-up display drawn over the 3D world: venue card, status readouts, the action dock and loading/error shells.

## Files

| File                            | What it does                                                          |
| ------------------------------- | --------------------------------------------------------------------- |
| `Overlay.tsx`                   | The HUD root: venue header, coins, closet button and the panels       |
| `VenueCard.tsx`, `venueCard.ts` | The top-left venue card and its pure expand-timer logic               |
| `ActionDock.tsx`                | Contextual actions as the action bar                                  |
| `MoodSwitch.tsx`                | The Idle / Pose / Dance radiogroup                                    |
| `ColdHud.tsx`, `InjuryHud.tsx`  | Cold, energy and care actions; injury recovery and hospital treatment |
| `WantedHud.tsx`, `JailHud.tsx`  | Police response stars; the jail sentence panel                        |
| `SneezeArgHud.tsx`              | Branching sneeze argument panel                                       |
| `PrideTicker.tsx`, `Streak.tsx` | Pride night countdown; daily streak store                             |
| `LoadingVeil.tsx`               | Veil over the canvas while a room loads                               |
| `UpdatePrompt.tsx`              | Card shown when a new version is waiting                              |
| `ReloadBoundary.tsx`            | Error boundary around the whole game                                  |

## Connections

`Overlay.tsx` is mounted by `App.tsx`, which also mounts the status panels (`ColdHud`, `InjuryHud`, `JailHud`, `WantedHud`, `SneezeArgHud`), `LoadingVeil` and `UpdatePrompt` directly; `main.tsx` wraps the game in `ReloadBoundary`. Built from [`../kit/`](../kit/README.md); opens panels from [`../panels/`](../panels/README.md) and [`../menus/`](../menus/README.md). Styles are in `../styles/hud.css` and `dock.css`.
