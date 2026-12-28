// What a walk-in venue's streamed room costs the low tier (#666), and what
// follows from it: which rooms may mount for a view from the street, and the
// modeled frame at the pinned standing points (inside, doorway).
//
// ROOM_COST is each room scene measured standalone on the low tier
// (renderer draw calls and triangles with CI's software renderer): an upper
// bound on what the city mounts, since a standalone room also draws its sky
// and exit pads. One room was also measured in the city: kamayan-hall at its
// doorway added 79 calls and 180k triangles against 95 and 185k standalone.
// The seven Arts District rooms (#671) are not measured yet, so they are
// priced at the worst measured room.
// shortcut: measured once, by hand; re-measure when a room's contents change.
import type { RoomId } from "../roomTypes.ts";

/** Draw calls and triangles. */
export type Cost = { drawCalls: number; triangles: number };

/** Each measured room's standalone low-tier cost. */
const ROOM_COST: Readonly<Record<string, Cost>> = {
  "filipino-joint": { drawCalls: 57, triangles: 130821 },
  "ube-bakery": { drawCalls: 74, triangles: 151867 },
  "boba-matcha": { drawCalls: 52, triangles: 106575 },
  "ramen-shop": { drawCalls: 57, triangles: 164879 },
  "sushi-bar": { drawCalls: 59, triangles: 115868 },
  "kamayan-hall": { drawCalls: 95, triangles: 185461 },
  "halo-halo-cafe": { drawCalls: 70, triangles: 150438 },
  "velvet-room": { drawCalls: 81, triangles: 157618 },
  pulse: { drawCalls: 118, triangles: 111571 },
  "la-noche": { drawCalls: 175, triangles: 245657 },
  karaoke: { drawCalls: 70, triangles: 58086 },
  bowling: { drawCalls: 92, triangles: 91419 },
  warehouse: { drawCalls: 201, triangles: 270508 },
  "boxing-gym": { drawCalls: 48, triangles: 95000 },
};

/** The worst measured room, standing in for one nobody has measured. */
const WORST: Cost = {
  drawCalls: Math.max(...Object.values(ROOM_COST).map((c) => c.drawCalls)),
  triangles: Math.max(...Object.values(ROOM_COST).map((c) => c.triangles)),
};

/** A room's modeled cost; the worst measured room's if it has no entry. */
export function roomCost(venue: RoomId): Cost {
  return ROOM_COST[venue] ?? WORST;
}

/** Whether a venue has been measured. */
export function isMeasured(venue: RoomId): boolean {
  return venue in ROOM_COST;
}

/**
 * The rooms that fit the low tier's frame (250 draw calls, 600k triangles)
 * from the sidewalk, 3 and 8 m out from the door, on top of the city and the
 * shells. Every other room keeps its furnished proxy from the street and
 * mounts only for the room she is in and her doorway. interiorBudget.test.ts checks
 * this list against the model, so a re-measure that changes it fails there.
 */
export const STREET_ROOMS_LOW: ReadonlySet<RoomId> = new Set<RoomId>([
  "boba-matcha",
  "karaoke",
  "bowling",
]);

/** Whether a room may mount for a view from the street on the low tier. */
export function streetRoomFits(venue: RoomId): boolean {
  return STREET_ROOMS_LOW.has(venue);
}

/**
 * The modeled frame at the doorway (half a meter out from the door, where the
 * outside city view stays full) plus 15% so the city model can drift, per
 * venue. Tracked in #1091; remove a venue's row when it fits.
 */
export const PINNED_CEILING: Readonly<Record<string, Cost>> = {
  "boxing-gym": { drawCalls: 249, triangles: 599999 },
  "filipino-joint": { drawCalls: 200, triangles: 405000 },
  "ube-bakery": { drawCalls: 215, triangles: 435000 },
  "boba-matcha": { drawCalls: 205, triangles: 385000 },
  "ramen-shop": { drawCalls: 230, triangles: 505000 },
  "sushi-bar": { drawCalls: 230, triangles: 450000 },
  "kamayan-hall": { drawCalls: 245, triangles: 475000 },
  "halo-halo-cafe": { drawCalls: 230, triangles: 460000 },
  "velvet-room": { drawCalls: 270, triangles: 550000 },
  pulse: { drawCalls: 330, triangles: 515000 },
  "la-noche": { drawCalls: 385, triangles: 555000 },
  karaoke: { drawCalls: 210, triangles: 255000 },
  bowling: { drawCalls: 230, triangles: 380000 },
  warehouse: { drawCalls: 375, triangles: 525000 },
  salon: { drawCalls: 375, triangles: 430000 },
  pottery: { drawCalls: 400, triangles: 555000 },
  gallery: { drawCalls: 385, triangles: 585000 },
  bookshop: { drawCalls: 395, triangles: 485000 },
  dealership: { drawCalls: 365, triangles: 425000 },
  aquarium: { drawCalls: 490, triangles: 580000 },
  museum: { drawCalls: 380, triangles: 545000 },
};

/**
 * The modeled frame standing 3 m inside each venue on the low tier (with the
 * city culled to INDOOR_SIGHTLINE_RANGE on the front side of the facade, and
 * far stand-ins, ships, seasonal props, chat groups and park actors hidden),
 * plus ~5% headroom. The seven Arts District rooms are still priced at the
 * worst measured room (`warehouse`) until their standalone costs are updated.
 */
export const INSIDE_CEILING: Readonly<Record<string, Cost>> = {
  "boxing-gym": { drawCalls: 140, triangles: 210000 },
  "filipino-joint": { drawCalls: 145, triangles: 295000 },
  "ube-bakery": { drawCalls: 170, triangles: 320000 },
  "boba-matcha": { drawCalls: 140, triangles: 250000 },
  "ramen-shop": { drawCalls: 170, triangles: 375000 },
  "sushi-bar": { drawCalls: 175, triangles: 320000 },
  "kamayan-hall": { drawCalls: 185, triangles: 345000 },
  "halo-halo-cafe": { drawCalls: 160, triangles: 325000 },
  "velvet-room": { drawCalls: 200, triangles: 300000 },
  pulse: { drawCalls: 250, triangles: 290000 },
  "la-noche": { drawCalls: 285, triangles: 410000 },
  karaoke: { drawCalls: 160, triangles: 150000 },
  bowling: { drawCalls: 185, triangles: 250000 },
  warehouse: { drawCalls: 295, triangles: 380000 },
  salon: { drawCalls: 305, triangles: 385000 },
  pottery: { drawCalls: 320, triangles: 400000 },
  gallery: { drawCalls: 315, triangles: 420000 },
  bookshop: { drawCalls: 325, triangles: 405000 },
  dealership: { drawCalls: 310, triangles: 380000 },
  aquarium: { drawCalls: 325, triangles: 420000 },
  museum: { drawCalls: 310, triangles: 405000 },
};
