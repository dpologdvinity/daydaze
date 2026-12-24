// Silent background people who make a venue feel lived in: a customer waiting
// at the counter, two friends on bar stools, a family at a fence. Each is
// placed with a home pose (a STILL_CLIPS id); a seated one also has the height of
// the seat. Their looks come from the sidewalk wardrobe (client/rooms/shared/
// VenueFolk.tsx). Standing huddles live in chatSpots.ts. Data only; the test
// keeps everyone on open floor (or on a seat) and the poses real.

import { SQUARE_BENCHES } from "./city/layout.ts";
import type { RoomId } from "./rooms.ts";
import type { Vec2 } from "./walk.ts";

/** The standing holds venue folk use, all STILL_CLIPS ids. */
export const STANDING_HOLDS = [
  "pose-waiting",
  "pose-phone",
  "pose-thinking",
  "pose-looking-away",
  "pose-lean-back",
  "pose-relaxed",
] as const;

/** The seated holds venue folk use, all STILL_CLIPS ids. */
export const SEATED_HOLDS = [
  "sit-chatting",
  "sit-at-table",
  "sit-upright",
  "sit-lean-back",
  "sit-reclined",
  "sit-elbows",
] as const;

type Placed = {
  at: Vec2;
  /** Yaw in radians: 0 faces +z (south, toward the camera), PI faces north. */
  rot: number;
  seed: number;
  /** Out of reach, such as behind the studio's glass: skips the floor checks. */
  beyond?: true;
};

/** Someone on her feet, held in a standing pose. */
export type StandingFolk = Placed & {
  hold: (typeof STANDING_HOLDS)[number];
  seat?: undefined;
};

/** Someone on a seat `seat` meters high, held in a sitting pose. */
export type SeatedFolk = Placed & {
  hold: (typeof SEATED_HOLDS)[number];
  seat: number;
};

export type Folk = StandingFolk | SeatedFolk;

const STOOL = 0.8;
const BENCH = 0.45;

/** One pair on the plaza's north side. The other benches remain available. */
const squareBench = SQUARE_BENCHES[2];
export const SQUARE_FOLK: readonly Folk[] = [-0.5, 0.5].map(
  (along, i): Folk => ({
    at: [
      squareBench.at[0] + Math.cos(squareBench.yaw) * along,
      squareBench.at[1] - Math.sin(squareBench.yaw) * along,
    ],
    rot: squareBench.yaw + (i ? -0.16 : 0.16),
    seat: BENCH,
    hold: "sit-chatting",
    seed: 80 + i,
  }),
);

export function squareFolkNear(x: number, z: number): boolean {
  return Math.hypot(x - squareBench.at[0], z - squareBench.at[1]) <= 24;
}

/** A home pose interspersed with appropriate movement. Seated conversations
 * alternate speakers by seed parity, and a waiting person shifts or looks
 * around. The position and seat remain reserved throughout their routine. */
export function folkHoldAt(f: Folk, time: number): string | undefined {
  const slot = Math.floor(time / 7);
  if (f.hold === "sit-chatting")
    return (slot + f.seed) % 2 === 0 ? "seat-talk" : "seat-hands-thighs";
  if ((slot + f.seed) % 3 !== 0) return f.hold;
  if (f.seat !== undefined)
    return f.hold === "sit-at-table" || f.hold === "sit-reclined"
      ? f.hold
      : "seat-looking";
  // A leaning NPC stays aligned to the support, and the phone stays at her ear.
  return f.hold === "pose-lean-back" || f.hold === "pose-phone"
    ? f.hold
    : undefined;
}

export const VENUE_FOLK: Partial<Record<RoomId, readonly Folk[]>> = {
  city: SQUARE_FOLK,
  "back-room": [
    // two on the bar stools, one chatting, one alone with her thoughts
    {
      at: [-2.8, -3.7],
      rot: Math.PI,
      seed: 11,
      hold: "sit-chatting",
      seat: STOOL,
    },
    {
      at: [2.6, -3.7],
      rot: Math.PI,
      seed: 12,
      hold: "sit-upright",
      seat: STOOL,
    },
    // the first booth, facing across the table
    {
      at: [5.4, -3.0],
      rot: Math.PI / 2,
      seed: 13,
      hold: "sit-chatting",
      seat: BENCH,
    },
    {
      at: [7.5, -3.0],
      rot: -Math.PI / 2,
      seed: 14,
      hold: "sit-at-table",
      seat: BENCH,
    },
    {
      at: [7.5, 1.0],
      rot: -Math.PI / 2,
      seed: 15,
      hold: "sit-lean-back",
      seat: BENCH,
    },
  ],
  "surf-shack": [
    // in the beach chair, facing the sea
    {
      at: [-2.8, -0.35],
      rot: Math.PI,
      seed: 21,
      hold: "sit-reclined",
      seat: 0.35,
    },
    // waiting at the rental counter
    { at: [3.8, 3.5], rot: Math.PI / 2, seed: 22, hold: "pose-waiting" },
    { at: [3.9, 4.6], rot: Math.PI / 2, seed: 23, hold: "pose-phone" },
  ],
  zoo: [
    // at the fences, watching
    { at: [-12, 10.2], rot: Math.PI, seed: 31, hold: "pose-lean-back" },
    { at: [12.5, 10.2], rot: Math.PI, seed: 32, hold: "pose-phone" },
    { at: [1.6, -2.0], rot: Math.PI, seed: 33, hold: "pose-thinking" },
    // on the plaza benches, facing the farm
    {
      at: [-4.4, 11.4],
      rot: Math.PI,
      seed: 34,
      hold: "sit-chatting",
      seat: BENCH,
    },
    {
      at: [-3.6, 11.4],
      rot: Math.PI,
      seed: 35,
      hold: "sit-at-table",
      seat: BENCH,
    },
  ],
  "music-studio": [
    // in the control room: the producer on the sofa
    {
      at: [-0.7, -9.35],
      rot: 0,
      seed: 41,
      hold: "sit-lean-back",
      seat: BENCH,
      beyond: true,
    },
    // a bandmate on the stool by the drums, talking to the drummer
    { at: [5.6, -1.7], rot: 2.77, seed: 42, hold: "sit-chatting", seat: 0.65 },
    // reading her phone in the lounge chair
    {
      at: [-6.3, 2.2],
      rot: Math.PI / 2 + 0.4,
      seed: 43,
      hold: "sit-reclined",
      seat: BENCH,
    },
  ],
  "video-store": [
    // browsing the aisles
    {
      at: [-0.8, -1.0],
      rot: -Math.PI / 2,
      seed: 51,
      hold: "pose-looking-away",
    },
    // waiting at the end of the counter
    { at: [3.2, 0.1], rot: Math.PI / 2, seed: 53, hold: "pose-waiting" },
  ],
};
