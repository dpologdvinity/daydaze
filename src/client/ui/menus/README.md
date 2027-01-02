# src/client/ui/menus

Full-screen and menu dialogs outside normal play.

## Files

| File                  | What it does                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `GameMenu.tsx`        | Dialog of icon tiles for every control                                                           |
| `Onboarding.tsx`      | First-visit walkthrough: name, ready-made doll or the closet, then a night out or just exploring |
| `GraphicsPanel.tsx`   | Quality presets and graphics options                                                             |
| `ProgressionMenu.tsx` | Ladders, career details and the name tag picker                                                  |
| `CreditsPanel.tsx`    | The asset source ledger                                                                          |
| `DebugPanel.tsx`      | Room-jump buttons, mounted only with `?debug=1`                                                  |

## Connections

Built from [`../kit/`](../kit/README.md); styles in `../styles/menu.css`. Credits data comes from `src/game/core/credits.ts`.
