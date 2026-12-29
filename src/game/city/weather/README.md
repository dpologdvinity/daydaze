# src/game/city/weather

The city's sky, weather and calendar as pure rules: the New York clock, the light at every hour, showers, storms, seasons and holiday dressing. `src/client/city/weather/` and the city scene read these every frame; nothing here imports React or three.js. Colors are linear `[r, g, b]` triples in 0..1.

## Files

- `cityClock.ts`: the one shared New York clock (date, hour, seconds into the day) every system reads.
- `daylight.ts`: sky, fog, sun and moon, neon level and color grade for any hour, blended between key hours; also lamp, window and HDRI lighting helpers and the `?time=` flag.
- `weather.ts`: which kind of precipitation a date has, when its shower falls, the overnight quiet level and the `?weather=` flag.
- `storm.ts`: the rare scheduled thunderstorm, its lightning and thunder timing, its light tints and the rain audio levels.
- `atmosphere.ts`: height-fog density, sun shafts, driving blur, dust motes and where rain splashes sit.
- `season.ts`: the season and the holiday dressings (autumn, Halloween, winter holidays, summer, Pride, Lunar New Year) for a date, and the `?date=` flag.
- `seasonSpots.ts`: where the dressings go: facade light swags, the Plaza tree's lights, Chinatown lantern strings, pumpkins and bats.

Tests sit beside each file as `*.test.ts`.
