# src/client/creatures

Animated animals and pets drawn with a skeleton and clips. Used by the zoo, farm, forest, aquarium, marina and ocean rooms, the home aquascape tank, the park wildlife in [`../city/`](../city/README.md) and the player's pet. Behavior rules are in `src/game/venues/outdoors/` (`creature.ts`, `creatures.ts`, `zoo.ts`, `pet.ts`); the pet's sounds are in `src/audio/petSounds.ts`.

## Files

| File              | What it does                                                                                                                                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Creature.tsx`    | One animated creature: the species GLB is loaded once, each instance gets its own skeleton clone and mixer, and a `drive` callback says where it is and which clip plays each frame. Distant ones animate less often |
| `Wanderer.tsx`    | A creature that loops round its pen: idles, walks, grazes and stops to look at a visitor                                                                                                                             |
| `Swimmer.tsx`     | A fish, shark or ray following a path that is a pure function of time; slower under reduced motion                                                                                                                   |
| `PetFollower.tsx` | The player's pet: trots after her through the city and rooms, sits when she sits, sleeps in the apartment, romps off the leash in the dog yard                                                                       |
| `glow.ts`         | Self-lit creature materials, so fish in a lit tank glow from inside                                                                                                                                                  |
