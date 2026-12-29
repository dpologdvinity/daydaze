# src/audio

- **What's here**: procedural Web Audio synthesis, shared audio bus, jukebox, instruments, and lazy sound loading.
- **Related**: React room wiring in `src/client/RoomAudio.tsx`, music rooms in `src/game/venues/nightlife/musicRooms.ts`.
- **Start with**: `audioBus.ts`, `proceduralJukebox.ts`.

Procedural Web Audio: one shared audio bus, a live-synthesized jukebox, instruments, world sounds and the lazy loading of recorded sound files. The client UI and scenes in `src/client/` call into it; the minigames in [`../minigames/`](../minigames/README.md) play through the same bus.

## Files

### The bus and playback

| File                                   | What it does                                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `audioBus.ts` (+ `audioBus.test.ts`)   | Shared routing: one `AudioContext`, one master gain and separate Music and SFX buses, so the global mute and volume reach every producer.  |
| `audioContextClass.ts`                 | The browser's `AudioContext` constructor (or the webkit-prefixed one), or `undefined` in Node.                                             |
| `soundFiles.ts`                        | Lazy playback of recorded files through the SFX bus; no requests before audio is unlocked. Falls back when a file will not load or decode. |
| `soundIds.ts`                          | Ids of the one-shot sound files in `public/audio/<id>.ogg`.                                                                                |
| `engineMix.ts` (+ `engineMix.test.ts`) | How loud and how fast the recorded engine and tire loops play at a given speed. Pure.                                                      |
| `ambience.ts` (+ `ambience.test.ts`)   | Picks the looped ambience for a place and its daylight. Pure.                                                                              |
| `fakeAudioContext.ts`                  | Test support: a hand-built stand-in passed where an `AudioContext` is expected, without a type assertion.                                  |

### Music and instruments

| File                                                   | What it does                                                                                                                                     |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `proceduralJukebox.ts` (+ `proceduralJukebox.test.ts`) | Nine looping tracks synthesized live on a lookahead scheduler, played through one shared controller on the music bus.                            |
| `sharedJukebox.ts`                                     | Where the shared jukebox controller is kept, split out so the beat clock can peek at it without loading the synthesis code.                      |
| `carRadio.ts` (+ `carRadio.test.ts`)                   | The car radio: steps through a few jukebox stations, then off.                                                                                   |
| `instrumentSynths.ts` (+ `instrumentSynths.test.ts`)   | Notes for the playable piano, marimba, floor piano and eight-pad drum kit.                                                                       |
| `parkBand.ts` (+ `parkBand.test.ts`)                   | The park band's march-band sound, with a pure scheduler for the arrangement in `src/game/city/events/bandTunes.ts`; louder the nearer you stand. |
| `iceCream.ts` (+ `iceCream.test.ts`)                   | Distance attenuation for the ice cream truck's recorded music-box jingle. Pure.                                                                  |

### Sound effects

| File                                       | What it does                                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `worldSounds.ts` (+ `worldSounds.test.ts`) | Synthesized footsteps, door whooshes, UI ticks, alarm bell, sirens and looping ambience beds. |
| `barSynths.ts` (+ `barSynths.test.ts`)     | Last Call's pour, shaker rattle and service bell.                                             |
| `streakSound.ts` (+ `streakSound.test.ts`) | The streak milestone chime, kept apart so it ships with the lazy streak panel.                |

### Substance filters (18+)

| File                                     | What it does                                                                                                                 |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `highFilter.ts` (+ `highFilter.test.ts`) | The high: a gentle reverb bloom and low-pass roll-off in music rooms, as a pure parameter mapping plus nodes eased by level. |
| `acidFilter.ts` (+ `acidFilter.test.ts`) | The acid sound: a high-shelf lift and a short feedback echo on the master bus, silent at level 0.                            |

### Places, vehicles and minigames

Each file voices one place or activity through the shared bus (recorded clips via `soundFiles.ts`, or procedural synthesis). Pure level and state rules are separate from playback so they can be tested without Web Audio.

| File                                     | What it does                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `footstepIds.ts`                         | Recorded footstep ids by ground material and shoe; which ones to preload per room.                 |
| `vehicleImpact.ts`                       | Picks and plays a crash, bump or scrape clip from contact energy and distance.                     |
| `streetAudio.ts`                         | Distance levels and stop transitions for the city bus and the night market.                        |
| `streetFoodSound.ts`                     | Quiet vendor sounds (grill, steam, popcorn) near food carts and market stalls.                     |
| `fuelPump.ts`                            | Gas pump nozzle clicks, motor loop and receipt chime.                                              |
| `vendingSounds.ts`                       | Vending machine button, payment, dispense and error cues with cooldowns.                           |
| `courierSounds.ts`                       | Courier contract cues (accepted, handoff, damage, delivered, seized).                              |
| `phoneSounds.ts`                         | In-game phone and chat cues with cooldown, dedup and foreground gating.                            |
| `rideAudio.ts`, `bonfireAudio.ts`        | Ferris wheel and coaster motors; beach bonfire crackle and pops, both with distance falloff.       |
| `shorelineAudio.ts`, `surfAudio.ts`      | Wading, wet sand and swim strokes; Surf Shack takeoff, wipeout and board hiss.                     |
| `skateAudio.ts`, `tennisAudio.ts`        | Skatepark roll and landing mix; tennis serve, hit and bounce cues, both allocation-free per frame. |
| `minigolfAudio.ts`, `volleyballAudio.ts` | Procedural putter, bumper, cup and roll sounds; beach and pool volleyball contacts.                |
| `espressoSound.ts`, `cozyLoopsSound.ts`  | Barista station cues with cancellation; Marina Derby horn, sale chime and garden chores.           |
| `petSounds.ts`                           | Species-specific pet interaction clips (cat meow and purr, dog) with cooldowns and cancellation.   |
| `coldSounds.ts`                          | Sneezes, coughs and sniffles: recorded clips with a synthesized fallback.                          |

### Test support

| File                  | What it does                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| `recordingContext.ts` | A running fake `AudioContext` that counts node starts and stops, so audio code runs end to end in Node. |

## Notes

- Everything routes through the shared bus so mute and volume work globally; producers must not create their own `AudioContext`.
- Code must not throw when Web Audio is missing (Node tests, old browsers); a controller without a context stays silent.
- The substance filters are adult-tier effects: the models are in [`../game/effects/`](../game/effects/README.md) and stay behind `ADULT_OK`.
