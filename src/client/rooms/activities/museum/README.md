# src/client/rooms/activities/museum

Museo ng Little Manila. Exhibits, a field-notebook trail and visitor donations. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Museum.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File                    | What it does                                           |
| ----------------------- | ------------------------------------------------------ |
| `shop.ts`               | Gallery fit-out beyond the exhibits                    |
| `ExhibitsPanel.tsx`     | Guide overlay that steps the tour                      |
| `TrailPanel.tsx`        | Field notebook with clues and evidence                 |
| `DonationsPanel.tsx`    | Visitor donation counter                               |
| `DonationDisplay.tsx`   | Community display case of recent donations             |
| `donationDesk.ts`       | Bridge to the App-owned donation handler               |
| `useMuseumDonations.ts` | Commits a donation and its one-time reward in one save |
| `tour.ts`               | Shared state: which exhibit the camera is on           |
| `museumAudio.ts`        | Physical sound cues for the controls                   |
