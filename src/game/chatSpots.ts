// Standing conversations inside venues: where a huddle of two to four stands
// in a room (ChatGroup.tsx draws it; game/dance/conversation.ts moves it).
// The city's sidewalk groups are in city/chatGroups.ts. A spot is the middle
// of the ring; its people stand a little round it, and the test keeps all of
// them on open floor.

import type { RoomId } from "./rooms.ts";
import type { Vec2 } from "./core/walk.ts";

/**
 * One huddle: `at` is the ring's center (room meters), `seed` varies who
 * stands there and how they face, `size` is the head count.
 */
export type ChatSpot = { at: Vec2; seed: number; size: 2 | 3 | 4 };

/** The ring's radius (m) for a group of `size`: wider for more people. */
export const CHAT_RING: Readonly<Record<2 | 3 | 4, number>> = {
  2: 0.55,
  3: 0.65,
  4: 0.75,
};

/** Standing conversations per room; a room with no entry has none. */
export const CHAT_SPOTS: Partial<Record<RoomId, readonly ChatSpot[]>> = {
  // by the entrance, clear of the shoppers' laps round the fountain
  galleria: [{ at: [3.4, 5.2], seed: 31, size: 3 }],
  // on the landing, between the benches and the bar
  marina: [{ at: [-1.6, 5.4], seed: 17, size: 2 }],
  // visitors in the ward corridor, shoppers by the front racks, players by the door
  hospital: [{ at: [-1.8, 0.2], seed: 51, size: 2 }],
  dealership: [{ at: [5.8, -2.2], seed: 52, size: 2 }],
  "thrift-temple": [{ at: [0.3, -0.6], seed: 53, size: 2 }],
  "laser-tag": [{ at: [5.2, 6.0], seed: 54, size: 3 }],
  // two by the piano, clear of the stools
  "back-room": [{ at: [-4.4, 1.4], seed: 61, size: 2 }],
  // friends on the sand, and a pair comparing boards
  "surf-shack": [
    { at: [-0.8, 2.0], seed: 62, size: 2 },
    { at: [1.8, 3.6], seed: 63, size: 2 },
  ],
  // a family at the savanna fence and a couple at the elephants'
  zoo: [
    { at: [-11, -2], seed: 68, size: 3 },
    { at: [11.5, -2], seed: 65, size: 2 },
  ],
  // the band between takes
  "music-studio": [{ at: [4.6, 3.4], seed: 66, size: 3 }],
  // two friends picking a movie, by the west wall
  "video-store": [{ at: [-6.5, 1.0], seed: 67, size: 2 }],
};
