# src/client/ui/wardrobe

The closet and dressing room UI. Wardrobe rules and catalogs live in `src/game/`; the doll itself is drawn by [`../../avatar/`](../../avatar/README.md).

## Files

| File                 | What it does                                         |
| -------------------- | ---------------------------------------------------- |
| `Dressing.tsx`       | The dressing room drawer (a bottom sheet on phones)  |
| `MirrorPanel.tsx`    | The Mirror: face, makeup, hair, body and outfit tabs |
| `WardrobePicker.tsx` | Mix-and-match pickers, one row per wardrobe slot     |
| `SavedLooks.tsx`     | Named snapshots of the whole character               |
| `LookChip.tsx`       | Flat portrait of a look for the starter-look picker  |
| `BrowPicker.tsx`     | Eyebrow silhouettes matching the painted brows       |
| `wardrobeAudio.ts`   | Wardrobe sounds with short cooldowns                 |

## Connections

Styles: `../styles/closet.css` and `dressing.css`. Own look state: `../state/ownLook.ts`.
