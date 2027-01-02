# src/client/ui/panels

Dialogs, sheets and cards opened from the HUD, the game menu or a room: shops, the city map, collections, minigame mounting and the law-and-order sequences.

## Key files

| File                                                                                                                                  | What it does                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `RoomPanels.tsx`                                                                                                                      | Which game controls each room shows, lazily imported                             |
| `Minigames.tsx`                                                                                                                       | Mounts the open minigame (each one lazy-loaded)                                  |
| `CityMap.tsx`                                                                                                                         | Top-down city map dialog                                                         |
| `HappeningNowPanel.tsx`                                                                                                               | Public live hotspots, scheduled sessions and nearby/solo games, opened from Menu |
| `ShopPanel.tsx`, `FurnitureShelf.tsx`                                                                                                 | Shop dialog and the Thrift Temple shelf                                          |
| `JewelryCounter.tsx`, `PiercingPanel.tsx`                                                                                             | Ink & Needle counters                                                            |
| `ApartmentPanel.tsx`, `RestorationPanel.tsx`                                                                                          | Decorating and thrift restoration                                                |
| `Collections.tsx` and `*Records.tsx`, `CropMasteryList.tsx`, `CityFindJournal.tsx`                                                    | Albums, crop journal and permanent records                                       |
| `FirstNight.tsx`                                                                                                                      | First-session guide: route to the picked venue, arrival controls, what next      |
| `Progression.tsx`, `PrizeCard.tsx`, `StreakPanel.tsx`, `WeeklyBoards.tsx`                                                             | Level, prize, streak and leaderboard UI                                          |
| `ShopliftPanel.tsx`, `ArrestSequence.tsx`                                                                                             | Shoplifting test and arrest overlay                                              |
| `CardTable.tsx`, `VenueGames.tsx`, `DancePicker.tsx`, `ChatBar.tsx`, `EventCalendar.tsx`, `CityEventPopup.tsx`, `PhotoBoothPanel.tsx` | Venue and social panels                                                          |

## Connections

Built from [`../kit/`](../kit/README.md); open and selection state lives in [`../state/`](../state/README.md). Styles: `../styles/panels.css`, `games.css`, `menu.css`, `photoBooth.css`.
