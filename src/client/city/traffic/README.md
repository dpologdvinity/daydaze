# src/client/city/traffic

Cars, transit and the driving HUD of the open city. Lane simulation, hits and routes are pure code in [`src/game/city/traffic/`](../../../game/city/traffic/) and [`src/game/driving/`](../../../game/driving/); this folder draws vehicles and wires the panels.

| File                                                                           | What it does                                                      |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `Traffic.tsx`, `trafficBodies.ts`                                              | Lane traffic on one simulation, instanced from car bodies         |
| `ParkedCars.tsx`                                                               | Cars parked along the curbs                                       |
| `PlayerCar.tsx`, `CityDrivePanel.tsx`, `CarPicker.tsx`, `carApproach.ts`       | Your own car: driving, HUD, garage and paint picker, walking up   |
| `CarMeetPanel.tsx`, `DealershipPanel.tsx`                                      | The car meet and the dealership panels                            |
| `FuelStop.tsx`, `GasStations.tsx`                                              | The pump prompt and the gas stations                              |
| `CityTransit.tsx`, `BusPanel.tsx`, `busRide.ts`, `transitModels.ts`            | Line 1 bus, stops, ride controls and merged models                |
| `ElLine.tsx`, `ElRide.tsx`, `ElPanel.tsx`, `elLayout.ts`, `elStore.ts`         | The El: trestle, stations, the ride as fast travel, dock panel    |
| `TaxiRide.tsx`, `TaxiPanel.tsx`, `taxiStore.ts`                                | Hailing a taxi and its ride card                                  |
| `Chase.tsx`, `PlayerPursuit.tsx`, `pursuitPause.ts`                            | Police chase and the unit answering player heat                   |
| `CarHits.tsx`, `streetHits.ts`, `crashVisuals.ts`                              | Cars and people knocking each other, shared hits, crash visuals   |
| `carBodies.ts`, `carGeometry.ts`, `wheelPlacement.ts`                          | Loading car bodies, the jeepney's geometry, wheel placement       |
| `carExtras.ts`, `carLamps.ts`, `carGlow.ts`, `carSolidStore.ts`, `carMeet.css` | Session radio/headlights, lamps, lamp glow, moving solids, styles |

Tests sit next to their files (`*.test.ts`).

## Notes

- Positive z is south and negative z is north; positive x is east.
- Traffic and parked cars are instanced and skipped past a draw distance (low tier: 250 draw calls).

The city menu’s Garage collection shows owned vehicles, derived milestones, and the next dealership price goal. Each vehicle retains its own styling, fuel and wear when stored or retrieved. Daydaze Motors offers an inspection and free test-drive link to the Speedway, where the selected model is a solo loaner with no ownership, stake or race payout.
