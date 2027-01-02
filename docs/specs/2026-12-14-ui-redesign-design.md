# UI redesign: a night-out phone over a real city

Status: partly implemented (tracking #786: phase 1 PR #804, phase 2 PR #816,
phase 3 PR #819, phase 4 PR #827 merged; phase 5, phone layout and HUD shots, is
still open as #791). Since then the `ui/` files moved into `hud/`, `menus/`,
`panels/`, `phone/` and `wardrobe/` subfolders, so the file names below
(`ui/Overlay.tsx` and friends) are now `ui/hud/Overlay.tsx` and so on.

Design for the 2D overlay (`src/client/ui/`, `src/client/styles.css`). The
owner asked for a redesign and left every choice to the agent; every
decision below is the agent's call unless marked otherwise. Builders plan
from this document; they do not need to ask the owner.

## Intent

The city and 56 rooms were rebuilt from real references (PR #768). The
overlay still reads as a cartoon: orange gradient pill stacks, a purple
glass menu of pills and dropdowns, magenta everywhere, system fonts that
differ per device. The HUD should now feel like a premium phone OS laid
over a photograph: dark smoked glass, white type, one neon accent, quiet
until she needs it. GTA leads, IMVU follows (`docs/VISION.md`).

## Goals

- One visual language from tokens: every color, radius, shadow, blur,
  z-index, spacing step and motion time comes from `tokens.css`.
- Fewer, calmer controls on screen: a horizontal action bar, not a stack;
  a menu of tiles, not pills; panels that share one frame.
- Works on a phone first: safe areas, 44 px targets, bottom sheets, a
  collapsed HUD that opens on tap.
- Every Playwright test keeps passing without renaming: roles,
  accessible names, `aria-*` and the canvas `data-*` hooks are frozen.

## Non-goals

- No new UI library or CSS tooling. React + the global stylesheet stay;
  the stylesheet is split into files, not replaced by CSS modules.
- No change to the closet's picker controls (`controls.tsx` swatches,
  tiles, sliders) beyond tokens; `MirrorPanel` and `WardrobePicker` keep
  their layout.
- No change to minigame boards; only their frames (panel, close, scrim).
- No new features: no minimap, no notifications center.

## Anti-goals

- A flat "design system" that looks like every SaaS dashboard. The
  display serif, the neon accent and the venue card keep Daydaze's voice.
- Lower contrast for the sake of glass. Text on glass stays at 4.5:1 or
  better against a white scene behind it.
- A redesign that renames a button and breaks the Playwright specs (then `tests/client.spec.ts`, now `e2e/*.spec.ts`).

## The look

**Tokens** (`src/client/ui/tokens.css`, imported first by `styles.css`;
the old eight variables stay as aliases of the new ones):

| Group    | Tokens                                                                                                                                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surfaces | `--glass: rgba(12, 8, 16, 0.64)`, `--glass-strong: rgba(12, 8, 16, 0.84)`, `--hairline: rgba(255, 255, 255, 0.14)`, `--blur: 18px`, `--scrim: rgba(4, 2, 8, 0.55)`                                                         |
| Text     | `--text: #f5f1f7`, `--text-dim: rgba(245, 241, 247, 0.68)`, `--text-faint: rgba(245, 241, 247, 0.42)`                                                                                                                      |
| Accent   | `--accent: #ff2f9a` (the old fuchsia), `--accent-ink: #1a0510` (text on accent), `--accent-soft: rgba(255, 47, 154, 0.18)`; `--coin: #ffb02e` (money and XP only); `--ok: #3ddc97`, `--warn: #ffb02e`, `--danger: #ff4d4d` |
| Radius   | `--r-s: 10px`, `--r-m: 14px`, `--r-l: 22px`, `--r-pill: 999px` (chips and badges only)                                                                                                                                     |
| Shadow   | `--shadow: 0 8px 30px rgba(0, 0, 0, 0.45)`, `--shadow-soft: 0 2px 10px rgba(0, 0, 0, 0.3)`                                                                                                                                 |
| Type     | `--display` (serif, venue name and panel titles only), `--sans` (everything else); sizes `--fs-1: 12px` to `--fs-5: 28px`; weights 500 for labels, 600 for buttons                                                         |
| Space    | `--s1: 4px`, `--s2: 8px`, `--s3: 12px`, `--s4: 16px`, `--s5: 24px`, `--s6: 32px`; `--gutter: 24px` desktop, `16px` phone                                                                                                   |
| Z        | `--z-veil: 4`, `--z-panel: 5`, `--z-dock: 6`, `--z-sheet: 7`, `--z-card: 8`                                                                                                                                                |
| Motion   | `--t-fast: 120ms`, `--t: 180ms`, `--ease: cubic-bezier(0.2, 0.8, 0.2, 1)`; both times become `0ms` under `prefers-reduced-motion: reduce`                                                                                  |

**Fonts.** Two self-hosted OFL webfonts in `public/fonts/`, each one
variable `woff2`, `font-display: swap`: Inter for `--sans`, Instrument
Serif (regular and italic) for `--display`. Record both in
`docs/assets.md` and `src/game/core/credits.ts` (the credits test). The system
stacks stay as fallbacks. If the bundle budget (`npm run perf:budget`)
objects, Inter is subset to Latin.

**Shapes.** Buttons are rounded rectangles (`--r-m`), not pills. Chips,
counts and the coin badge are pills. Panels are `--r-l` with a hairline
border, `--glass` fill, `backdrop-filter: blur(var(--blur))`, `--shadow`.
No gradients except the accent button's 4% top sheen.

**Buttons** (`src/client/ui/kit/Button.tsx`): `primary` (accent fill,
accent-ink text), `secondary` (glass fill, hairline, white text), `ghost`
(no fill), `icon` (square, 40 px desktop, 44 px coarse pointer). All
forward `aria-*`, `type`, `disabled`; focus ring 2 px accent outside.

## Layout, desktop (wider than 720 px)

```text
┌ venue card ──────────────┐                   ┌ ⌂ Dressing room ┐┌ ◫ Map ┐┌ ≡ Menu ┐
│ Downtown                 │                   └──────────────────┘└───────┘└────────┘
│ Fireworks over the beach │
│ ● 100  ▮▮▮▮▯ Lv 1        │
└──────────────────────────┘
                                                                    ┌ game panel ┐
                                                                    │ Fishing    │
                                                                    └────────────┘
┌ action bar ────────────────────┐  ┌ mood ┐┌ chat ─────────────┐   ┌ venue nav ┐
│ [Hail a taxi] [Drive] [More 2] │  │◦ ☺ ♪ ││ Say something  Say│   │ Plate Rush│
└────────────────────────────────┘  └──────┘└───────────────────┘   └───────────┘
```

- **Venue card** (top-left, `header.venue`): venue name in the display
  serif at `--fs-5`, up to two hint or event lines in `--text-dim`, then
  one row with the coin chip (`--coin` dot + number) and the level chip
  (a 64 px XP bar, `Lv n`). Max width 320 px. The `aria-live` name, the
  "N coins" text and the "Your level" group keep their markup.
- **Top-right cluster**: three icon-and-label buttons in one glass bar:
  "Dressing room", "City map", "Menu". The Menu button moves here from
  the bottom-right. The City map stays reachable from inside the Menu
  dialog too (tests open it there).
- **Action bar** (bottom-left, `.dock-actions`, group "Room actions"):
  up to three actions in a row, the first as `primary`, the rest
  `secondary`, then the "More actions" button with its count badge. More
  opens a popover above the bar (role and `aria-expanded` as today, the
  list keeps `aria-label="More actions"`), so `e2e/dock.ts` (then `tests/dock.ts`) works
  unchanged. Long labels truncate at 22 characters with a title tooltip.
- **Mood** (radiogroup "Mood", Idle, Pose, Dance): an icon-and-label
  segmented control attached to the left end of the chat bar. Dance and
  hold pickers open above it.
- **Chat bar**: glass, max width 520 px, centered; "Say" is a `primary`
  button inside it.
- **Venue nav** (bottom-right, the room's games and shops): compact
  `secondary` chips stacked upward.
- **Game panels** (Fishing, Barista station, Driving range, and the
  rest): the `Panel` kit at right `--gutter`, top 96 px, width 320 px,
  max height `calc(100dvh - 200px)` with an inner scroll.
- **Home panels** (apartment, jail, injury, arrest): `Panel` above the
  action bar, bottom-left.
- **Prize card, rank moment, Update available, connection notes**: one
  `Card` style (a `Panel` with an accent hairline), top center, `--z-card`.
- **Dialogs** (Menu, City map, Plate Rush, Credits, Graphics): `Panel`
  centered on a `--scrim`, max width 720 px, Esc and focus restore as
  today. The Menu dialog becomes a grid of tiles (icon above label, 3 per
  row) for its buttons; its two selects move into a "Settings" tile that
  opens a second pane inside the same dialog. Every button keeps its
  accessible name.
- **Loading veil, onboarding, debug nav, wanted status**: tokens only;
  positions unchanged.

## Layout, phone (720 px or narrower, or coarse pointer)

- `viewport-fit=cover` in `index.html`; every fixed edge adds
  `env(safe-area-inset-*)`.
- Venue card collapses to one line (name, coin chip); tapping it expands
  the hints and level for 4 s or until tapped again. The name stays
  `aria-live`.
- Top-right cluster is icon-only, 44 px, labels as `aria-label` (the
  accessible names do not change).
- Action bar shows two actions plus More; More and every dialog open as a
  bottom sheet (`Sheet` kit: `--glass-strong`, top radius `--r-l`, max
  height 85dvh, a visual drag handle, swipe-down or Close to dismiss).
- Chat collapses to a 44 px speech icon at the right of the mood control;
  tapping expands the input over the action bar; Enter or Say sends and
  collapses it. The `data-chat` hook keeps its meaning.
- The joystick (`CityJoystick`) is untouched.

## Kit (`src/client/ui/kit/`)

`Button`, `Panel` (title in the display serif, a close `icon` button
whose `aria-label` is passed in so "Close dressing room" and friends stay
word for word, body, optional footer), `Sheet` (a `Panel` that docks to
the bottom on phones and centers on desktop), `Chip`, `Count` (the
badge). `Segmented` stays in `controls.tsx`. Each kit file has a header
comment and a small Node test where it has logic (truncation, sheet
breakpoint); rendering is covered by the existing Playwright specs and
the HUD screenshots.

## Stylesheet split

`styles.css` becomes an index that imports, in order: `ui/tokens.css`,
`ui/styles/base.css`, `hud.css` (venue card, top-right cluster), `dock.css`
(action bar, mood, chat, venue nav), `panels.css` (Panel, Sheet, Card,
game and home panels, dialogs), `menu.css`, `dressing.css`, `closet.css`
(the picker controls), `games.css` (minigame boards), `phone.css` (the
existing phone UI) and `motion.css` (reduced-motion overrides). Rules move
verbatim in the split; restyling happens in the region phases. The split
is what lets the phases run in parallel without conflicts.

## Phases and ownership

| Phase             | Scope (files only this phase edits)                                                                                                                                                                                                      | Notes                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1 Kit             | `ui/tokens.css`, `ui/kit/*`, the stylesheet split, `public/fonts`, `index.html` (fonts, `viewport-fit`), `docs/assets.md`, `src/game/core/credits.ts`, `ui/README.md`                                                                    | No visible change except fonts and tokenized colors. Lands first.            |
| 2 HUD top         | `ui/Overlay.tsx` (venue card and top-right only), `ui/Progression.tsx`, `ui/GameMenu.tsx` (now under `ui/hud/` and `ui/menus/`), `ui/icons.tsx` (new icons), `styles/hud.css`, `styles/menu.css`                                         | Menu moves top-right; tile grid; City map button.                            |
| 3 Dock            | `ui/ActionDock.tsx`, `ui/ChatBar.tsx`, `ui/DancePicker.tsx`, `ui/HoldPicker.tsx`, the dock part of `Overlay.tsx`, `styles/dock.css`                                                                                                      | Horizontal bar, More popover and sheet, mood on the chat bar, chat collapse. |
| 4 Panels          | `ui/PrizeCard.tsx`, `ui/Onboarding.tsx`, `ui/LoadingVeil.tsx`, `ui/UpdatePrompt.tsx`, `ui/RoomPanels.tsx`, the `game-panel` and `home-panel` sections in `src/client/rooms/**` and `src/client/net/**` (frame only), `styles/panels.css` | Everything adopts `Panel`, `Sheet`, `Card`.                                  |
| 5 Phone and shots | `styles/phone.css` overrides, safe areas, the collapsed venue card and chat, `scripts/shots/screenshots.ts` HUD shots (`hud-el-more`, `hud-mobile`, `city-menu`, `city-map`, plus `hud-panel`, `hud-sheet`), README images               | Runs after 2 to 4 merge.                                                     |

Phases 2, 3 and 4 run in parallel after 1 merges; `Overlay.tsx` is split
between 2 and 3 by region (venue card and top-right versus dock), so each
edits only its block. Each phase is one issue, one worktree, one PR, with
the PR screenshots reviewed before it is marked ready.

## Checks every phase runs

- The Playwright specs that reach the touched files
  (`scripts/select-tests.ts` picks them in CI; locally
  `npm run test:e2e:local -- -g "<title>"` once #780 lands, else the CI
  `browser-test.yml` dispatch).
- Contrast: white text on `--glass` over a white backdrop computes to at
  least 4.5:1 (a Node test in `ui/kit/contrast.test.ts` with the token
  values).
- `npm run lint`, `npm run format:check`, `npm run perf:budget` after
  `npm run build` (fonts count against the budget).
- HUD screenshots looked at: desktop and phone, day and night, a room
  with a game panel, the Menu open, a sheet open.

## Left to the builder

Icon drawing (inline SVG in `icons.tsx`, 20 px grid, 1.75 px stroke),
exact paddings, the Settings pane's layout inside the Menu, the swipe
gesture threshold on sheets, and how the venue card's 4 s expansion timer
interacts with `aria-live`.
