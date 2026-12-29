# src/client/rooms/activities/stargazing

Stargazing at the Marquise rooftop. A telescope and a sky journal. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../HotelRooftop.tsx` composes it (`../StarDome.tsx` is only the sky dome), and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File            | What it does                                |
| --------------- | ------------------------------------------- |
| `Telescope.tsx` | The rooftop telescope                       |
| `SkyPanel.tsx`  | Sky journal HUD                             |
| `StarChart.tsx` | Framed map earned by a finished journal     |
| `journal.ts`    | Device-local journal keyed by save          |
| `session.ts`    | Requests the observing station in the scene |
