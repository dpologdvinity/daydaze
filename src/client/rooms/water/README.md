# water

Water and seaside venues: amusement park, aquarium, boardwalk arcade, marina,
mermaid cove, mini golf, open water, reef dive, surf shack, water park and the
Starlight yacht. Each `<Venue>.tsx` here is a scene registered in
[`src/game/rooms.ts`](../../../game/rooms.ts); the subfolder of the same area holds
its parts (panels, per-venue session stores and build helpers). Rules and tuning
live in [`src/game/venues/water/`](../../../game/venues/water/) and
[`src/game/minigames/`](../../../game/minigames/); this folder only renders them.

Scenes (one file each):

- `AmusementPark.tsx`: the night midway and the ride state machine (boarding, riding, seat pose).
- `Aquarium.tsx`: the dark hall of tanks, shark tunnel, jellyfish bay and seal show.
- `BoardwalkArcade.tsx`: the arcade with three Skee-Ball lanes, claw machine and pinball.
- `Marina.tsx`: the night docks, moored yachts, yacht club bar and fishing spot.
- `MermaidCove.tsx`: the moonlit lagoon, lounging and swimming mermaids and the singing shells.
- `MiniGolf.tsx`: the Lagoon Links course (three holes) and its play loop.
- `OpenWater.tsx`: Seaside Swim, the shore, sea, buoys and sea life.
- `ReefDive.tsx`: the underwater reef and wreck with air that runs down.
- `SurfShack.tsx`: Swell Surf Co. and the surf break.
- `WaterPark.tsx`: the wave pool, slide tower, dive board and water guns.
- `Yacht.tsx`: the Starlight party yacht on its cruise.

Subfolders: [`amusementpark`](amusementpark/README.md), [`aquarium`](aquarium/README.md),
[`boardwalk`](boardwalk/README.md), [`cove`](cove/README.md), [`marina`](marina/README.md),
[`minigolf`](minigolf/README.md), [`ocean`](ocean/README.md) (open water and reef),
[`surf`](surf/README.md), [`waterpark`](waterpark/README.md), [`yacht`](yacht/README.md).

Sibling dirs: [`../shops/`](../shops/), [`../activities/`](../activities/),
[`../nightlife/`](../nightlife/). Shared building blocks (floors, portals, neon,
fishing, stores) are in [`../shared/`](../shared/).

Conventions: +z is south and -z is north; +x is east. Positions are meters in room
space. Per-venue session stores are module-level (`createStore`), and the games
pay their scores out through the prize desk (`award`).
