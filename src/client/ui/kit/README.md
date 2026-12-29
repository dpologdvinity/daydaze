# src/client/ui/kit

The small shared UI kit from the night-out-phone redesign. Region code imports from `index.ts` only.

## Files

| File            | What it does                                              |
| --------------- | --------------------------------------------------------- |
| `index.ts`      | Public surface of the kit                                 |
| `Button.tsx`    | Primary, secondary, ghost and icon buttons                |
| `Panel.tsx`     | Glass frame with a serif title and optional close icon    |
| `Sheet.tsx`     | A Panel that docks to the bottom edge on phones           |
| `Card.tsx`      | Transient status card (Panel with an accent hairline)     |
| `Chip.tsx`      | Small pill for a status or labeled number                 |
| `Count.tsx`     | Accent count badge                                        |
| `breakpoint.ts` | The phone-layout decision shared with the stylesheet      |
| `contrast.ts`   | WCAG contrast math for the design tokens (tested)         |
| `text.ts`       | Pure helpers: label truncation, count badges, class names |

## Connections

Styled by `../styles/kit.css`; used by `../hud/`, `../panels/`, `../menus/` and `../wardrobe/`.
