# src/client/ui

The 2D HUD and panels over the 3D canvas. `hud/Overlay.tsx` composes them; `App.tsx` (in [`../`](../README.md)) owns the save and passes callbacks down. Small stores in `state/` let the 3D scene hand something to the HUD (or the HUD to the scene) without a provider. Rules for each feature are in `src/game/`.

## Root files

| File           | What it does                                                                      |
| -------------- | --------------------------------------------------------------------------------- |
| `controls.tsx` | Shared closet picker controls: swatches, tiles, chips, segmented buttons, sliders |
| `icons.tsx`    | Inline SVG icons in one thin, rounded line style                                  |
| `tokens.css`   | Color, radius, shadow, blur, z-index, spacing, motion tokens and `@font-face`     |

## Subfolders

### `hud/` — always-on HUD, status indicators and shell overlays

`Overlay.tsx`, `VenueCard.tsx` (`venueCard.ts`, `venueCard.test.ts`), `ActionDock.tsx`, `MoodSwitch.tsx`, `LoadingVeil.tsx`, `ReloadBoundary.tsx`, `UpdatePrompt.tsx`, `ColdHud.tsx`, `InjuryHud.tsx` (`InjuryHud.test.ts`), `JailHud.tsx`, `SneezeArgHud.tsx`, `WantedHud.tsx`, `PrideTicker.tsx`, `Streak.tsx`.

### `menus/` — top-level menus, settings and onboarding

`GameMenu.tsx`, `GraphicsPanel.tsx`, `CreditsPanel.tsx`, `DebugPanel.tsx`, `Onboarding.tsx`, `ProgressionMenu.tsx`.

### `panels/` — room, venue, feature and modal panels

`ApartmentPanel.tsx`, `ArrestSequence.tsx`, `CardTable.tsx`, `ChatBar.tsx`, `CityEventPopup.tsx`, `CityFindJournal.tsx`, `CityMap.tsx`, `Collections.tsx`, `CraftRecords.tsx`, `CropMasteryList.tsx`, `DancePicker.tsx`, `EventCalendar.tsx`, `FurnitureShelf.tsx`, `JewelryCounter.tsx`, `Minigames.tsx`, `PetPortraitCard.tsx`, `PetTrainingRecord.tsx`, `PhotoBoothPanel.tsx`, `PiercingPanel.tsx`, `PrizeCard.tsx`, `Progression.tsx`, `RecipeRecords.tsx`, `RestorationPanel.tsx`, `RoomPanels.tsx`, `ShopPanel.tsx`, `ShopliftPanel.tsx`, `StreakPanel.tsx`, `VenueGames.tsx`, `WeeklyBoards.tsx`.

### `wardrobe/` — dressing room, mirror and saved looks

`Dressing.tsx`, `MirrorPanel.tsx`, `SavedLooks.tsx`, `WardrobePicker.tsx`, `BrowPicker.tsx`, `LookChip.tsx`.

### `state/` — tiny pub/sub stores bridging the 3D scene and HUD

`chatState.ts` (`chatState.test.ts`), `cityMapRequest.ts`, `collectionsBook.ts`, `npcDesk.ts`, `prizeDesk.ts` (`prizeDesk.test.ts`), `shiftDesk.ts`, `shopRequest.ts`, `weeklyBoardStore.ts`.

### Shared assets and phone

- `kit/`: shared primitives (`Button`, `Panel`, `Sheet`, `Chip`, `Count`), exported from `kit/index.ts` and styled by `styles/kit.css` from tokens only. Their logic is pure and Node-tested: label truncation and count text (`text.ts`), the phone breakpoint (`breakpoint.ts`) and the text-on-glass contrast (`contrast.ts`).
- `styles/`: `base`, `hud`, `dock`, `panels`, `menu`, `dressing`, `closet`, `games`, `photoBooth` and `motion`, imported in cascade order by `src/client/styles.css`. Put a new rule in the file for the region it styles. `phone/phone.css` stays beside its components.
- [`phone/`](phone/README.md): the delivery app and food HUD.

## Tokens and design

- `tokens.css` holds every color, radius, shadow, blur, z-index, spacing step and motion time as a CSS variable, plus the `@font-face` rules for the self-hosted Inter and Instrument Serif in `public/fonts/`. New styles read tokens; the older `--plum`, `--velvet`, `--fuchsia`, `--amber`, `--champagne`, `--lilac`, `--ink` and `--glow-button` stay as aliases. Design: [`docs/specs/2026-12-14-ui-redesign-design.md`](../../../docs/specs/2026-12-14-ui-redesign-design.md).

## Notes

- Feature rules (age gating included) stay in `src/game/`; panels here only show what the game modules allow.
