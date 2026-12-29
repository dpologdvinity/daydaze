# src/client/rooms/activities/stargazing

Stargazing at the Marquise rooftop. A telescope and a sky journal. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component [`../HotelRooftop.tsx`](../HotelRooftop.tsx) composes it ([`../StarDome.tsx`](../StarDome.tsx) is only the sky dome), and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File              | What it does                                |
| ----------------- | ------------------------------------------- |
| `Telescope.tsx`   | The rooftop telescope                       |
| `SkyPanel.tsx`    | Sky journal HUD                             |
| `StarChart.tsx`   | Framed map earned by a finished journal     |
| `journal.ts`      | Device-local journal keyed by save          |
| `session.ts`      | Requests the observing station in the scene |
| `stargazing.css`  | Styles for the sky journal panel            |
| `journal.test.ts` | Tests for the per-profile journal storage   |

`SkyPanel` is mounted by [`../../../ui/panels/RoomPanels.tsx`](../../../ui/panels/RoomPanels.tsx),
`Telescope` by [`../HotelRooftop.tsx`](../HotelRooftop.tsx), and `StarChart` by the apartment
([`../../home/Apartment.tsx`](../../home/Apartment.tsx)). Journal data is
device-local (localStorage), keyed by account or save profile.
