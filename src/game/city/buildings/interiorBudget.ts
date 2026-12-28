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
import type { RoomId } from "../../core/roomTypes.ts";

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
 * The rooms that fit the low tier's street-view ceiling (310 draw calls, 620k
 * triangles, per interiorBudget.test.ts; the frame target is 250 and 600k)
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
 * outside city view stays full) plus ~5% headroom. Re-baselined in #1611 after
 * lowTierCost replaced unrendered dream meshes with real-city chunks, walk-in
 * shells, signs, tree pits, curb ramps, outskirts, ground, and player doll.
 * Tracked in #1091; remove a venue's row when it fits.
 */
export const PINNED_CEILING: Readonly<Record<string, Cost>> = {
  "boxing-gym": { drawCalls: 275, triangles: 590000 },
  "filipino-joint": { drawCalls: 305, triangles: 570000 },
  "ube-bakery": { drawCalls: 320, triangles: 670000 },
  "boba-matcha": { drawCalls: 315, triangles: 635000 },
  "ramen-shop": { drawCalls: 320, triangles: 650000 },
  "sushi-bar": { drawCalls: 320, triangles: 595000 },
  "kamayan-hall": { drawCalls: 345, triangles: 700000 },
  "halo-halo-cafe": { drawCalls: 340, triangles: 690000 },
  "velvet-room": { drawCalls: 370, triangles: 860000 },
  pulse: { drawCalls: 420, triangles: 845000 },
  "la-noche": { drawCalls: 445, triangles: 880000 },
  karaoke: { drawCalls: 320, triangles: 590000 },
  bowling: { drawCalls: 325, triangles: 525000 },
  warehouse: { drawCalls: 455, triangles: 805000 },
  salon: { drawCalls: 475, triangles: 800000 },
  pottery: { drawCalls: 480, triangles: 835000 },
  gallery: { drawCalls: 455, triangles: 855000 },
  bookshop: { drawCalls: 450, triangles: 725000 },
  dealership: { drawCalls: 420, triangles: 620000 },
  aquarium: { drawCalls: 550, triangles: 905000 },
  museum: { drawCalls: 470, triangles: 750000 },
};

/**
 * The modeled frame standing 3 m inside each venue on the low tier (with the
 * city culled to INDOOR_SIGHTLINE_RANGE on the front side of the facade, and
 * far stand-ins, ships, seasonal props, chat groups and park actors hidden),
 * plus ~5% headroom. Re-baselined in #1611 with lowTierCost. The seven Arts
 * District rooms are still priced at the worst measured room (`warehouse`)
 * until their standalone costs are updated.
 */
export const INSIDE_CEILING: Readonly<Record<string, Cost>> = {
  "boxing-gym": { drawCalls: 240, triangles: 550000 },
  "filipino-joint": { drawCalls: 260, triangles: 495000 },
  "ube-bakery": { drawCalls: 290, triangles: 575000 },
  "boba-matcha": { drawCalls: 275, triangles: 555000 },
  "ramen-shop": { drawCalls: 270, triangles: 565000 },
  "sushi-bar": { drawCalls: 280, triangles: 510000 },
  "kamayan-hall": { drawCalls: 305, triangles: 615000 },
  "halo-halo-cafe": { drawCalls: 285, triangles: 580000 },
  "velvet-room": { drawCalls: 305, triangles: 645000 },
  pulse: { drawCalls: 360, triangles: 645000 },
  "la-noche": { drawCalls: 385, triangles: 780000 },
  karaoke: { drawCalls: 275, triangles: 490000 },
  bowling: { drawCalls: 300, triangles: 420000 },
  warehouse: { drawCalls: 410, triangles: 705000 },
  salon: { drawCalls: 425, triangles: 725000 },
  pottery: { drawCalls: 430, triangles: 740000 },
  gallery: { drawCalls: 415, triangles: 755000 },
  bookshop: { drawCalls: 420, triangles: 660000 },
  dealership: { drawCalls: 390, triangles: 585000 },
  aquarium: { drawCalls: 425, triangles: 715000 },
  museum: { drawCalls: 430, triangles: 655000 },
};
