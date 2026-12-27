# src/game/venues/water

The boardwalk and the water: the amusement park, the boardwalk arcade, the marina, Mermaid Cove, open water, the surf shack, the water park, the yacht and Lagoon Links.

Pure, tested logic like the rest of [`src/game`](../../README.md): no React or three.js.

## Files

| File                                                     | What it does                                                                                                                                                                                                                       |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `amusementPark.ts` (+ `amusementPark.test.ts`)           | Amusement Park: ride tuning, ride motion and state, string-light spacing.                                                                                                                                                          |
| `amusementParkDecor.ts` (+ `amusementParkDecor.test.ts`) | The Amusement Park's Meshy decor: where each model stands, the size it is fitted to, and the solid footprint it adds to the walk area.                                                                                             |
| `boardwalkArcade.ts`                                     | The Boardwalk Arcade on Shore Boulevard: carpet with neon confetti, three Skee-Ball lanes along the back (the middle one is the player's; skeeBall.ts), a claw machine, a row of pinball tables and the prize counter by the door. |
| `lagoonLinks.ts` (+ `lagoonLinks.test.ts`)               | Lagoon Links: a mini golf course on Beachside's sand, through the gate on Shore Boulevard.                                                                                                                                         |
| `marina.ts` (+ `marina.test.ts`)                         | Starboard Marina, through its gate on Shore Boulevard: a T of floating docks with yachts moored either side, the yacht club's bar on the landing, and a fishing spot at the end of the long dock looking out to sea (-z).          |
| `mermaidCove.ts` (+ `mermaidCove.test.ts`)               | Mermaid Cove, through a gate on Shore Boulevard: a crescent of sand round a moonlit lagoon (to -z), rocks where the mermaids sit and swim, the sea cave's arch beyond, and four singing shells at the water's edge for Siren Song. |
| `openWater.ts` (+ `openWater.test.ts`)                   | Seaside Swim, through the gate at the beach end of Shore Boulevard: a strip of sand with the dive shack on it, then the sea (to -z).                                                                                               |
| `surfShack.ts`                                           | Swell Surf Co. on Shore Boulevard: the shack's deck and a strip of sand out back, then the break, where the player paddles out and rides a wave (surf.ts).                                                                         |
| `waterPark.ts` (+ `waterPark.test.ts`)                   | Water Park geometry shared by the room data, the 3D scene and the slide ride: the wave pool and slide tower placement, the three slides' paths, and sampling a rider's position along a path.                                      |
| `yacht.ts` (+ `yacht.test.ts`)                           | Pure route and timing logic for the Starlight yacht cruise: a loop around Starboard Bay, with waypoints, speed, progress and "board / return to dock" lifecycle.                                                                   |
