# Open City Design

Status: partly implemented (city layout in `src/game/city/`, walk-in interiors shipped; joining the gated grounds to the city map is open as [#673](https://github.com/dpologdvinity/daydaze/issues/673)).

Approved by the user on 2026-10-14. The walk-in design and the outdoor grounds decision supersede the original door and gate routing. [Walk-in Interiors Design](2026-12-04-walk-in-interiors-design.md)

## Intent

The pitch is "GTA meets IMVU meets Fantage". The GTA part needs a continuous outdoor city that players walk and drive through. The IMVU and Fantage parts need dressed-up interiors and minigames. The original city was built around separate rooms joined by portals (`src/game/rooms.ts`). The target world joins those interiors and their surrounding streets in one continuous city.

## The model: one city, many interiors

- **City.** One continuous outdoor map made of streets, sidewalks, plazas, parks and building shells. Players walk it, and drive it once cars exist. There are no loading screens between neighborhoods.
- **Interiors.** Storefronts, clubs and homes fit into their buildings. Walk through a real door opening from sidewalk to interior and back. Local room data supplies the contents and layout.
- **Outdoor venues.** Gated grounds such as the Water Park, Amusement Park and Speedway join the city map through walkable gates. Large grounds sit on the city's edges.
- **Trips.** Separate destinations include the legacy Plaza from the Velvet Room, boarding the yacht, open water and custody at the jail. Their doors and arrival points use trip routing. [Walk-in Interiors Design](2026-12-04-walk-in-interiors-design.md)

## Map

- **First slice.** Downtown plus a stretch of Nightlife Row, about 400 m by 400 m, with a main avenue, two cross streets, a city square on the current Plaza, and about 20 building shells. Six of the shells have doors into rooms.
- **Growth.** Each later neighborhood from the world content spec is a new tile block bolted onto the road network: Little Manila, Chinatown and Koreatown, the Arts District, Beachside, Uptown, Suburbia, Fairground and Hillside Winter Town. The target for the full city is about 2 km by 2 km.
- **Layout as data.** The city is a pure data file in `src/game/city/`. It holds:
  - the road graph: nodes, lanes and speed limits
  - building footprints, with height, style and door positions
  - walkable sidewalk polygons
  - spawn points
  - the neighborhood each cell belongs to

  The renderer and the rules both read this file, and Node tests check it. Examples of checks: every door leads to a real room, roads connect, and no footprint overlaps a road.

## Streaming and performance

- The city is split into 64 m square cells. The client renders the cells within about 160 m of the camera (a 5 by 5 block) and drops the rest.
- Buildings are built from a small kit of modular facade pieces. Each piece is drawn once per cell as an `InstancedMesh`. Neon signs and windows use emissive textures, not real lights.
- Far cells use flat impostor boxes with the same silhouette and color. Fog hides the edge of the map.
- **Budgets on the low quality tier:**
  - 30 fps on a mid-range phone
  - under 250 draw calls
  - under 300k triangles on screen
  - no more than 4 real lights

  On the high tier, bloom and more lights are allowed. The existing `?quality=` flag picks the tier.

- Walk-in interiors and converted outdoor grounds render with the city. The low-tier budget applies to the whole view. Stream venue contents near occupied floors and visible openings. Separate trips may unload the city.

## Moving around

- **Walking.** Tap or click to walk. WASD or arrow keys and an on-screen joystick also move the player. Collision uses the same polygon rules as `src/game/core/walk.ts`, extended to building footprints.
- **Cars.** An arcade kinematic model with a bicycle steering model, acceleration, braking, drift and a top speed per car class. It is pure TypeScript in `src/game/` and Node-tested, with no physics engine. Cars collide with footprints, other cars and the curb. Each class's handling numbers come from the car roster in the world content spec.
- **Camera.**
  - On foot: the current orbit camera.
  - In a car: a chase camera behind and above the car, with gentle smoothing.
  - With reduced motion: a steadier, higher camera and no camera shake.
- **Fast travel.** Bus stops and taxi ranks open the world map and move the player to another stop instantly, so walking far is never required.

## Life on the streets

- **Traffic.** Simple cars drive the road graph at lane speed, stop at intersections and yield to the player. The number of cars scales with the quality tier.
- **Pedestrians.** Diverse dolls walk sidewalk loops and idle at benches and storefronts. They say lines from the situational line bank in the world content spec when tapped or bumped. No AI dialogue.
- **Day and night.** A day–night clock drives the sky, street lights and neon, and neighborhood moods. Clubs get busy at night; cafes get busy by day.

## Multiplayer and regional scaling

Online play currently uses numbered copies of the whole city with distance-based player visibility. Public walk-in venues stay on the same city connection. Regional handoffs are a future scaling option:

- Each city region is a group of cells with its own Durable Object, its own cap and its own numbered copies, exactly like rooms.
- Players crossing into a new region hand over to that region's object, and players near a border also receive the neighboring region's players (interest management).
- Movement messages gain a vehicle state: on foot, or driving a given car at a given speed.

The cell layout leaves room for this regional split. Walk-in venues build on the current city copies.

## Build phases

1. **City core.** Add the city data module, cells, streaming and the facade kit. Turn the Plaza into the city square, and make the Velvet Room and Water Park doors work from the street. Add walking, WASD and the joystick. Ship screenshots and Playwright checks.
2. **Streets alive.** Add pedestrians with lines, a day–night clock, bus stops and the world map.
3. **Driving.** Add the car model, the chase camera, three starter cars (beater, everyday, Y2K hatchback), traffic and parking.
4. **More neighborhoods.** Add one neighborhood per batch, alongside the districts in the world content spec's build order.

These phases record the original city build order. The gated grounds join the city map through [#673](https://github.com/dpologdvinity/daydaze/issues/673).

## Decisions (user, 2026-10-14)

1. Big venues originally loaded as gated scenes. The 2026-12-01 decision joins their grounds to the city. [#673](https://github.com/dpologdvinity/daydaze/issues/673)
2. The first slice is Downtown plus Nightlife Row.
3. The city core comes next, after the Water Park and Amusement Park. The Speedway and Nightlife Row follow it.
