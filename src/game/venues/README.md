# src/game/venues

Venue layouts and their rules as pure data, one module per venue, shared by each room's floor and blockers in [`core/rooms.ts`](../core/rooms.ts) and its 3D scene in `src/client/rooms/`.

| Folder                              | What's in it                                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`nightlife/`](nightlife/README.md) | Bars, clubs and music rooms: each venue's layout and decor as pure data, shared by its room in `core/rooms.ts` and its 3D scene.                                         |
| [`water/`](water/README.md)         | The boardwalk and the water: the amusement park, the boardwalk arcade, the marina, Mermaid Cove, open water, the surf shack, the water park, the yacht and Lagoon Links. |
| [`dining/`](dining/README.md)       | Food and shops: cafes, bakeries, diners, the market, the salon and the retail venues, each a layout (and its rules) as pure data.                                        |
| [`outdoors/`](outdoors/README.md)   | Sports, culture and outdoor places: gyms and stadiums, the museum and galleries, the zoo, the farm, the garden, the forest and the creatures that live there.            |
