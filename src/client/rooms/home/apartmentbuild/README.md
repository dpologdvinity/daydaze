# src/client/rooms/home/apartmentbuild

- `build.ts`: the walk-up flat's shell as one merged `Kit`: the radiator, back window frame and its view, the west window, outlets and ceiling fittings, and the practice shelf's books.
- `GrowStation.tsx`, `GrowPanel.tsx`, `growClock.ts`: the private grow pots on the shelf, their panel, and the one-second clock that refreshes the timers. Adult content: these files do not check the age tier, but their only callers (`../Apartment.tsx` and `src/client/ui/panels/ApartmentPanel.tsx`) mount them behind `ADULT_OK`.

Parent: [`../Apartment.tsx`](../Apartment.tsx).
