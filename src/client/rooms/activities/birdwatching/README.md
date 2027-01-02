# Birdwatching

The field journal appears in Uptown Park, Daydaze Zoo and Larkspur Forest Trail. Open it to see all eight birds, their locations, daily weather windows and recorded species. Walk near a perch, face it, then point the normal camera toward the bird and use **Take bird photo**. The shutter files the ordinary album photo and a valid sighting. Repeat shots can improve the stored framing without repeating rewards. The **Listen to bird call** control plays each species' procedural cue when the player is close and facing it.

- `BirdScene.tsx` mounts the currently active birds from the shared perch rules. Each has one low-cost vertex-colored mesh built by `birdGeometry.ts`.
- `BirdwatchingPanel.tsx` samples the live player, checks Safari framing, then uses the actual snapshot camera and presence of the rendered bird to confirm a photo.
- `src/game/hobbies/birdwatching.ts` validates bounded photo evidence, merges best sightings between tabs and accounts, and specifies the repeating windows and clues. `birdRewards.ts` grants guest Fame once per species.

Account journals sync privately. Competitive account Fame requires the verified shutter event in #2703. Shared expeditions are tracked in #2704 and depend on #2446.
