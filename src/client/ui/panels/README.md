# src/client/ui/panels

Dialogs, sheets and cards opened from the HUD, the game menu or a room: shops, the city map, collections, minigame mounting and the law-and-order sequences.

## Key files

| File                                                                                                                                  | What it does                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `RoomPanels.tsx`                                                                                                                      | Which game controls each room shows, lazily imported                        |
| `Minigames.tsx`                                                                                                                       | Mounts the open minigame (each one lazy-loaded)                             |
| `CityMap.tsx`                                                                                                                         | Top-down city map dialog                                                    |
| `ShopPanel.tsx`, `FurnitureShelf.tsx`                                                                                                 | Shop dialog and the Thrift Temple shelf                                     |
| `JewelryCounter.tsx`, `PiercingPanel.tsx`                                                                                             | Ink & Needle counters                                                       |
| `ApartmentPanel.tsx`, `RestorationPanel.tsx`                                                                                          | Decorating and thrift restoration                                           |
| `Collections.tsx` and `*Records.tsx`, `CropMasteryList.tsx`, `CityFindJournal.tsx`                                                    | Albums, crop journal and permanent records                                  |
| `FirstNight.tsx`                                                                                                                      | First-session guide: route to the picked venue, arrival controls, what next |
| `Progression.tsx`, `PrizeCard.tsx`, `StreakPanel.tsx`, `WeeklyBoards.tsx`                                                             | Level, prize, streak and leaderboard UI                                     |
| `ShopliftPanel.tsx`, `ArrestSequence.tsx`                                                                                             | Shoplifting test and arrest overlay                                         |
| `CardTable.tsx`, `VenueGames.tsx`, `DancePicker.tsx`, `ChatBar.tsx`, `EventCalendar.tsx`, `CityEventPopup.tsx`, `PhotoBoothPanel.tsx` | Venue and social panels                                                     |

## Connections

Built from [`../kit/`](../kit/README.md); open and selection state lives in [`../state/`](../state/README.md). Styles: `../styles/panels.css`, `games.css`, `menu.css`, `photoBooth.css`.

Annual festival discovery lives in `EventCalendar.tsx` and
`FestivalMapMarkers.tsx`. Enabled, active occurrences use the existing city map
travel callback (including taxi pricing and the courier lock), landing at a
real neighborhood or venue entrance. Chained standalone trips show directions
through existing room portals. Upcoming entries retain dates and optional
reminders, without stale travel pins. Shared arrivals group into one marker,
while the annual list retains each celebration. The map identifies nearby active celebrations in the current city district. Development preview markers
are inspection-only and planned definitions remain hidden in live play.
