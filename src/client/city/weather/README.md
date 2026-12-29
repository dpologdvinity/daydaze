# src/client/city/weather

The city's sky, light and weather in the client. The rules (what the hour looks like, when it rains, the storm schedule, seasons) are pure code in [`src/game/city/weather/`](../../../game/city/weather/); this folder reads the clock and draws the results. [`CityScene.tsx`](../CityScene.tsx) mounts the layers and applies the light each tick.

| File                                 | What it does                                                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `daylight.ts` (+ `daylight.test.ts`) | The hour (dev pin, `?time=`, or shared city time), the light for it, weather readings, shared sky uniforms |
| `season.ts`                          | The city's date (`?date=`, dev override or the clock) and the seasonal dressings active on it              |
| `CitySky.tsx`                        | Shader dome with clouds, city glow, far skyline, crescent moon and storm overlay, plus twinkling stars     |
| `CityHdri.tsx`                       | The day or night HDRI as environment light and daytime backdrop, and reflective glass (lazy-loaded)        |
| `Rain.tsx`                           | Rain ribbons, snow streaks and ground splashes, animated in shaders around the camera                      |
| `StormAudio.tsx`                     | Rain loop and thunder timed to the storm clock                                                             |
| `DustMotes.tsx`                      | Soft floating dust motes on the Balanced and Realistic looks                                               |
| `heightFog.ts`                       | Patches Three's exponential fog into ground-hugging height fog with daytime aerial blue                    |
| `wetSurface.ts`                      | Rain-wet look (damp, puddles, sheen, neon streaks) for world-mapped ground materials                       |
| `SeasonalDressing.tsx`               | Holiday bulbs, the Plaza tree, pumpkins, bats and lanterns                                                 |

## Notes

- Sky and ground colors flow through `SKY_UNIFORMS` (`daylight.ts`), shared with `../buildings/Ocean.tsx`, so sea and sky meet without a seam.
- Everything animated reads the shared `CITY_CLOCK` (`../shaders.ts`), so reduced motion freezes it in one place.
