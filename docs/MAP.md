# Feature-to-File Map

Single-page lookup table showing where each major feature lives.

| Feature                   | Game logic                                       | Client UI / 3D                                                        | Assets                               | Tests                                     |
| ------------------------- | ------------------------------------------------ | --------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------- |
| **HUD & menus**           | `src/game/rooms.ts`                              | `src/client/ui/`                                                      | `public/fonts/`                      | `e2e/client.spec.ts`                      |
| **Dev panel (`` ` ``)**   | `src/client/world/dev/format.ts`                 | `src/client/world/dev/`                                               | —                                    | `src/client/world/dev/*.test.ts`          |
| **Dressing room**         | `src/game/look.ts`, `wardrobe.ts`                | `src/client/ui/Dressing.tsx`, `src/client/avatar/`                    | `public/models/doll/`                | `src/game/look.test.ts`                   |
| **Doll & hair**           | `src/game/body.ts`, `hair.ts`                    | `src/client/avatar/`                                                  | `public/models/doll/`, `art/doll/`   | `src/game/hair.test.ts`                   |
| **City & daylight**       | `src/game/city/`                                 | `src/client/city/` (`daylight.ts`, `CityScene.tsx`)                   | `public/models/`, `public/hdri/`     | `src/game/city/*.test.ts`                 |
| **Interiors / venues**    | `src/game/` (venue modules)                      | `src/client/rooms/`                                                   | `public/models/`, `public/textures/` | `e2e/client.spec.ts`                      |
| **Player & camera**       | `src/game/walk.ts`, `walker.ts`                  | `src/client/world/` (`PlayerController.tsx`, `World.tsx`)             | —                                    | `src/game/walk.test.ts`                   |
| **Drinks & drugs (18+)**  | `src/game/effects/`                              | `src/client/effects/`, `src/client/adult.ts`                          | —                                    | `src/client/effects/*.test.ts`            |
| **Online / multiplayer**  | `src/net/`                                       | `src/client/net/`, `server/`                                          | —                                    | `src/net/*.test.ts`, `e2e/online.spec.ts` |
| **Audio & music**         | `src/game/musicRooms.ts`                         | `src/audio/`, `src/client/RoomAudio.tsx`                              | `public/audio/`                      | `src/audio/*.test.ts`                     |
| **Minigames**             | `src/game/` (minigame modules)                   | `src/client/rooms/shared/game3d/`                                     | `public/models/`                     | `e2e/minigames.spec.ts`                   |
| **Crime / police / jail** | `src/game/crime/`, `police/`, `jail/`, `wanted/` | `src/client/city/traffic/Chase.tsx`, `src/client/ui/JailHud.tsx`      | `public/models/cars/`                | `src/game/crime/*.test.ts`                |
| **Dialogue / NPCs**       | `src/game/dialogue/`                             | `src/client/ui/`                                                      | —                                    | `src/game/dialogue/*.test.ts`             |
| **Food & dining**         | `src/game/food/`                                 | `src/client/food/`, `src/client/rooms/food/`                          | `public/models/food/`                | `src/game/food/*.test.ts`                 |
| **Home / apartment**      | `src/game/home/`                                 | `src/client/ui/ApartmentPanel.tsx`                                    | `public/models/home/`                | `src/game/home/*.test.ts`                 |
| **Speedway / cars**       | `src/game/speedway/`, `driving/`                 | `src/client/rooms/speedway/`, `src/client/city/traffic/PlayerCar.tsx` | `public/models/cars/`                | `src/game/speedway/*.test.ts`             |
