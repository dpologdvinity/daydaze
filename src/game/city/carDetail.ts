// Which level of detail a road car or kerb car draws: its full body near the
// camera, a body's decimated distance twin (about 900 triangles, visibly
// faceted up close) beyond that. Every tier gets a full body within reach of
// the camera; the low tier's reach is shorter, and budget.ts prices it.

/** Meters from the camera within which a car draws its full body, by tier
 * (balanced defaults). On low tier 80 m matches traffic's draw range so traffic
 * renders from one full-body pool instead of splitting into near + -lo pools,
 * which avoids extra draw calls while staying well under the 580k-tri cap. */
export const NEAR_BODY = { low: 80, high: 110 } as const;

/** Whether a car `distance` meters from the player draws its distance twin. */
export const carIsFar = (tier: "low" | "high", distance: number): boolean =>
  distance > NEAR_BODY[tier];
