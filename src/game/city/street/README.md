# src/game/city/street

Where the city's street-level things stand, as pure placement data and rules: dressing on building fronts, props, furniture, poles and wires, vegetation, street pieces (crosswalks, corner blocks, manholes), food vendors and smoking spots. `src/client/city/street/` draws and streams them; nothing here imports React or three.js. World coordinates are meters, x east and z south; a model's yaw 0 faces +z (south).

## Files

- `dressing.ts`, `dressingTypes.ts`: lit windows, signs, awnings, string lights, parked cars, puddles and the avenue's furniture spots, plus each building's facing and front.
- `furniture.ts`: the furniture kinds, per-tier draw ranges, near and far detail and contact pads.
- `vegetation.ts`: door pots, hedges, flower beds, window boxes and curb grass, as data rows of looks.
- `streetPieces.ts`: sidewalk corner blocks, crosswalks, stop and slow words, double yellows, manholes, drains and bollards.
- `meshyStreet.ts`: where every Meshy street prop stands (lights, signals, carts, sheds, beach showers) and its tier rules.
- `meshyModels.ts`: the registry of hand-named Meshy GLBs and the folder each lives in.
- `meshyDecor.ts`: skyline and facade pieces (crowns, finials, canopies, the moon gate, the sundial) with their solid footprints.
- `meshyArch.ts`: fits a Meshy arch to a room and builds its leg blockers.
- `poles.ts`, `streetPoles.ts`, `regulationPoles.ts`: wooden utility poles and wires, street lights, signals and name poles, and regulation sign poles.
- `treeLook.ts`: each street tree's leaf tint, with autumn turning.
- `vendors.ts`: the ice-cream truck's loop, the food carts, their menus and ordering rules.
- `smokingSpots.ts`: the outdoor spots where smoking is allowed after dark (18+ only).
- `blankets.ts`: the picnic blankets in front of the park band shell and their seats.

Tests sit beside each file as `*.test.ts`.
