# src/client/rooms/activities/speedway

The Daydaze Speedway. A neon oval and bumper arena for racing. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Speedway.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File                 | What it does                                   |
| -------------------- | ---------------------------------------------- |
| `Track.tsx`          | Asphalt, lines, curbs, barriers and tire walls |
| `strips.ts`          | Box lists for the track strips                 |
| `Boxes.tsx`          | Instanced boxes for barriers                   |
| `Tyres.tsx`          | Instanced flat tires                           |
| `CarMesh.tsx`        | The roster car from body, wheels and mods      |
| `CarWheels.tsx`      | Wheels of a downloaded body                    |
| `carModels.ts`       | Procedural car geometry                        |
| `CarLineup.tsx`      | Showroom lineup                                |
| `StockCarMesh.tsx`   | Quaternius stock car repainted                 |
| `stockCarArt.ts`     | Stock car liveries                             |
| `ChaseCamera.tsx`    | Race follow camera                             |
| `DriveControls.tsx`  | Touch and keyboard driving controls            |
| `RaceHud.tsx`        | Speed, lap and lap clock                       |
| `SpeedwayPanels.tsx` | All overlays above the canvas                  |
| `BumperArena.tsx`    | Bumper-car arena                               |
| `Grandstand.tsx`     | Grandstand and crowd                           |
| `Crowd.tsx`          | Baked doll spectators                          |
| `peopleModel.ts`     | Crowd doll looks baking                        |
| `Locals.tsx`         | Pit crew and staff                             |
| `PitGarage.tsx`      | Pit garage                                     |
| `PitRoad.tsx`        | Pit road                                       |
| `Infield.tsx`        | Infield lawn                                   |
| `Flagstand.tsx`      | Start/finish line and flagstand                |
| `Floodlights.tsx`    | Corner floodlight towers                       |
| `SponsorSignage.tsx` | Barrier sponsor signs                          |
| `sponsorArt.ts`      | Sponsor sign painting                          |
| `speedwayArt.ts`     | Canvas texture painters                        |
| `canvasTextures.ts`  | Canvas textures and seeded random              |
| `neon.ts`            | Neon colors                                    |
| `pinkSlipDesk.ts`    | Bridge to the App-owned garage                 |
