# src/client/city/events

The city's timed and one-off events as seen from the client: the park band, the farmers and night markets, fireworks and the Pride parade, the City Trust heist, the flash mob and celebrity sighting, the blackout substation, city finds, the courier job, and the small HUD panels that belong to them. Schedules, rules and positions are pure code in [`src/game/city/events/`](../../../game/city/events/) (and `game/city/traffic/chase.ts` for the chase clock); this folder draws them and bridges them to the HUD. It is mounted from `CityScene.tsx` (see [the city README](../README.md)).

## Clocks

| File                                       | What it does                                                                                                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eventClocks.ts` (+ `eventClocks.test.ts`) | The real or URL-held clock for each event (`?fireworks=20`, `?heist=20`, `?night=...`), plus the dev panel's skip-ahead (`devStartEvent`, `devStartNight`) |

## Scene components

| File                    | What it does                                                                                                |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| `BandShell.tsx`         | The park band shell: instanced shell, chairs and instruments, the band and audience dolls, the band's music |
| `FarmersMarket.tsx`     | The Uptown farmers market: stalls all week, produce, bunting, signs and vendors on weekends                 |
| `NightMarket.tsx`       | The Chinatown/Koreatown night market: stalls, lanterns, steam, sounds and the nearest vendors as dolls      |
| `LittleManilaPlaza.tsx` | Little Manila plaza paving, curbs, string lights, glow pools and rear stage props                           |
| `Fireworks.tsx`         | The Beachside fireworks show, one additive points draw                                                      |
| `Parade.tsx`            | The Pride parade floats and dancers rolling along the boardwalk                                             |
| `Heist.tsx`             | The City Trust heist on the street: robbers, squad-car light bars, bank strobe, alarm and sirens            |
| `CrowdEvents.tsx`       | The plaza flash mob and the celebrity sighting as instanced crowds                                          |
| `GridEvents.tsx`        | The substation and emergency beacon while a blackout is on                                                  |
| `CityFinds.tsx`         | Draws uncollected city finds (collectibles) near the camera and drives the pickup prompt                    |
| `CourierMarkers.tsx`    | Courier phone booths and the pickup or drop-off beacons                                                     |
| `StreetDealer.tsx`      | The street dealer doll on her corner (her shop opens only at 18+)                                           |

## HUD panels and state bridges

| File                                                       | What it does                                                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `BandPanel.tsx`, `bandDesk.ts`                             | The band card with a bandleader chat, and the store the shell writes it through                     |
| `CityFindAction.tsx`, `cityFindDesk.ts`, `useCityFinds.ts` | The pickup dock button, the scene/HUD store, and the hook that commits a pickup to the save         |
| `CourierHud.tsx`, `courierDesk.ts`                         | The courier contract card (clock, cargo, compass) and the store/impact hook linking it to the scene |
| `RecordsPanel.tsx`                                         | The Vinyl Vault panel (preview and buy records) and the home record player                          |
| `CityNews.tsx`                                             | A dismissible headline ticker built from the online score boards                                    |

## Notes

- Everything here is mounted only near its place or during its event, and uses instancing or merged meshes to stay inside the low-tier budget; frame callbacks reuse scratch objects (a few call collision or schedule helpers that return small arrays).
- Events that can set off sound use the shared audio helpers in `src/audio/`.
- New events register a clock in `eventClocks.ts`, a pure schedule in `src/game/city/events/` and, if dev-triggerable, an entry in `DEV_EVENTS`.

`CityChallengePanel.tsx` and `cityChallengeSession.ts` expose the three local
public event pilots alongside the normal city attendance popup. The challenge
map button highlights a live destination on the map without moving the
player. Dance cues drive the existing avatar moves, relay connections give
positive or missed timing feedback through existing arcade cues, and the
celebrity challenge completes only after a successful real photo capture while
still in range. The development event flags show practice rounds. For the
celebrity preview, `?celebrity=65` holds the star after she has finished her
stroll, so the photo target is stable. The normal event clock and effects
are unchanged. Leaving the city or changing player identity abandons the
local run. Signed-in practice does not pay an account reward until #2629.

Street performances, the Wandering Wardrobe and Plaza Afterglow rotate on
the shared wall clock, one four-minute pop-up per half-hour. Each returns
every three slots; the plaza location and stock are deterministic.
`PopUpEvents.tsx` marks a live site with a host, and the city event popup
offers a location, countdown and action. Signed-in attendance uses the
existing city-event progress endpoint. The traveling merchant sells one
personal, half-price wardrobe find through the current thrift wallet rules.
