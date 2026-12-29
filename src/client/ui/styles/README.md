# src/client/ui/styles

Global CSS for the UI, split by region. Each file opens with a comment listing what it styles. `motion.css` must stay last because its reduced-motion overrides restyle earlier rules.

| File             | Covers                                              |
| ---------------- | --------------------------------------------------- |
| `base.css`       | Resets, page shell, shared utilities                |
| `hud.css`        | Venue card, wallet, level badge, top-right controls |
| `dock.css`       | Action bar, mood control, chat bar, venue nav       |
| `panels.css`     | Shared panel frames and transient cards             |
| `menu.css`       | Game menu, ladders, boards, map, credits, graphics  |
| `games.css`      | Minigame boards and in-game HUDs                    |
| `closet.css`     | Closet pickers: tiles, swatches, sliders            |
| `dressing.css`   | Dressing room drawer, studio, look picker           |
| `photoBooth.css` | Photo booth preview and pose picker                 |
| `kit.css`        | The UI kit components                               |
| `motion.css`     | Reduced-motion overrides                            |
