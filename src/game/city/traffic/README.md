# src/game/city/traffic

Everything that moves on the city's roads, as pure rules: the lane traffic and its signals, your own car, the taxi, bus and El, police chases, car hits and crashes, and what a car does to the people on the street. `src/client/city/traffic/` draws and runs these every frame; nothing here imports React or three.js. World coordinates are meters, x east and z south. Traffic and bus yaw uses 0 = facing +x (heading `(cos yaw, -sin yaw)`); walkers and your own car use 0 = facing +z (heading `(sin yaw, cos yaw)`); each file says which it uses.

## Files

- `traffic.ts`: the lane traffic: cars follow lanes, obey signals, brake for people and each other, turn at junctions, crash; also the taxi that joins traffic.
- `trafficSync.ts`, `trafficMood.ts`: the shared reference fleet that keeps every player's cars in step, and the overnight roster thinning.
- `drive.ts`: driving your own car on the asphalt, parked-car collision, the saved parked car with validation and the paint and custom-shop options.
- `carHits.ts`: braking distances, what a car does to a person by speed, knockback and the hit-and-run rule.
- `carSolids.ts`, `carDetail.ts`, `carCheckpoint.ts`: car collision boxes for walkers, near and far body detail, and throttled driving saves with safe resume spawns.
- `carRoute.ts`, `carRouteCore.ts`: waypoint routing for walking to a parked car.
- `streetKnocks.ts`, `streetNote.ts`, `streetSync.ts`: per-walker reactions to cars and fights (knockdown, dodge, freeze, watch), and the network note and replay that share them.
- `taxi.ts`: fares, road snapping and shortest routes for cabs.
- `transit.ts`, `streetLoop.ts`, `el.ts`: the bus line, its shared arc-length loop and the El's trestle and timetable.
- `chase.ts`: the scheduled police chase.
- `carMeets.ts`, `gasStations.ts`: rotating car meets and the gas stations and fuel prices.

Tests sit beside each file as `*.test.ts`.
