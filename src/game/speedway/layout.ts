// Where the Speedway's bumper arena and race tracks sit in the room.
import type { Vec2 } from "../world/walk.ts";

/** Where the bumper arena sits in the Speedway room. */
export const ARENA_ORIGIN: Vec2 = [36, -2];

/**
 * Where each race track sits in the Speedway room, behind the grandstand. The
 * Boardwalk Loop's walls reach 69 m from its origin, so it sits 7 m clear of
 * the oval's far wall (origin z -84 + 50) on the far side.
 */
export const TRACK_ORIGINS: Readonly<
  Record<"neon-oval" | "boardwalk-loop", Vec2>
> = {
  "neon-oval": [0, -84],
  "boardwalk-loop": [0, -210],
};

/** A track's world origin by its id, or null for an unknown id. */
export function trackOrigin(id: string): Vec2 | null {
  return id === "neon-oval" || id === "boardwalk-loop"
    ? TRACK_ORIGINS[id]
    : null;
}

/**
 * The Comet Cup trophy's plinth on the pit apron, between the race spots and
 * the grandstand: `x`, `z` at its center, `half` its half-width. The client
 * builds the plinth from this and the room's blockers use the same square, so
 * the two cannot drift apart.
 */
export const TROPHY_DISPLAY = { x: 2.6, z: -4.6, half: 0.5 } as const;

/** The plinth's footprint as a blocker polygon. */
export const TROPHY_BLOCKER: readonly Vec2[] = [
  [
    TROPHY_DISPLAY.x - TROPHY_DISPLAY.half,
    TROPHY_DISPLAY.z - TROPHY_DISPLAY.half,
  ],
  [
    TROPHY_DISPLAY.x + TROPHY_DISPLAY.half,
    TROPHY_DISPLAY.z - TROPHY_DISPLAY.half,
  ],
  [
    TROPHY_DISPLAY.x + TROPHY_DISPLAY.half,
    TROPHY_DISPLAY.z + TROPHY_DISPLAY.half,
  ],
  [
    TROPHY_DISPLAY.x - TROPHY_DISPLAY.half,
    TROPHY_DISPLAY.z + TROPHY_DISPLAY.half,
  ],
];
