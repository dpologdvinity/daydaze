# src/client/rooms/activities/museum

Museo ng Little Manila, a 16 x 12 m hall (x -8..8, z -6..6, +z south toward the door). Exhibits, a field-notebook trail and visitor donations. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Museum.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File                     | What it does                                                               |
| ------------------------ | -------------------------------------------------------------------------- |
| `shop.ts`                | Gallery fit-out beyond the exhibits                                        |
| `ExhibitsPanel.tsx`      | Guide overlay that steps the tour                                          |
| `SecretJournalPanel.tsx` | Optional clue journal, reachable inspection and completed keepsakes.       |
| `SecretClue.tsx`         | Physical clue stands and the final lantern, streamed with the four venues. |
| `secretJournal.ts`       | Saved journal store and world-to-local position validation.                |
| `TrailPanel.tsx`         | Field notebook with clues and evidence                                     |
| `DonationsPanel.tsx`     | Visitor donation counter                                                   |
| `DonationDisplay.tsx`    | Community display case of recent donations                                 |
| `donationDesk.ts`        | Bridge to the App-owned donation handler                                   |
| `useMuseumDonations.ts`  | Commits a donation and its one-time reward in one save                     |
| `tour.ts`                | Shared state: which exhibit the camera is on                               |
| `museumAudio.ts`         | Physical sound cues for the controls                                       |
| `trailPanel.css`         | Styles for the field notebook and its launcher button                      |

The lantern chain begins inside the museum during normal play. Approach the gold note stand and open the clue journal, then visit the Community Garden, Starboard Marina and the Uptown Aquarium using the city map and ordinary doors. The next stand is visible only after the preceding clue is collected. The final lantern leaves a permanent keepsake and one Fame hobby milestone in the account or guest save. Completed keepsakes remain readable in the museum and aquarium.
