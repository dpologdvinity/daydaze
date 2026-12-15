// Which level of detail a road car or kerb car draws: its full body near the
// camera, a body's decimated distance twin (about 900 triangles, visibly
// faceted up close) beyond that. Every tier gets a full body within reach of
// the camera; the low tier's reach is shorter, and budget.ts prices it.

/** Meters from the player within which a car draws its full body, by tier. */
export const NEAR_BODY = { low: 8, high: 35 } as const;

/** Whether a car `distance` meters from the player draws its distance twin. */
export const carIsFar = (tier: "low" | "high", distance: number): boolean =>
  distance > NEAR_BODY[tier];
