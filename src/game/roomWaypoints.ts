// Local waypoints in the aisles around two-sided seating. The same points
// are used by standalone rooms and transformed into their walk-in floors.
import { BENCH } from "./venues/outdoors/gallery.ts";
import { CARVING, PROSCENIUM, TABLE } from "./venues/outdoors/kamayanHall.ts";
import type { RoomId } from "./core/roomTypes.ts";
import { BODY_RADIUS } from "./world/areaTypes.ts";
import type { Vec2 } from "./world/walk.ts";

const margin = BODY_RADIUS + 0.15;
// The table footprint extends 0.1 m beyond each end of the table.
const west = (CARVING.x1 + TABLE.x0 - 0.1) / 2;
const east = (TABLE.x1 + 0.1 + PROSCENIUM.x - PROSCENIUM.half) / 2;

export const ROOM_WAYPOINTS: Partial<Record<RoomId, readonly Vec2[]>> = {
  gallery: [
    [BENCH.x0 - margin, BENCH.z0 - margin],
    [BENCH.x0 - margin, BENCH.z1 + margin],
    [BENCH.x1 + margin, BENCH.z0 - margin],
    [BENCH.x1 + margin, BENCH.z1 + margin],
  ],
  "kamayan-hall": [
    [west, TABLE.z - TABLE.half - margin],
    [west, TABLE.z + TABLE.half + margin],
    [east, TABLE.z - TABLE.half - margin],
    [east, TABLE.z + TABLE.half + margin],
  ],
};
