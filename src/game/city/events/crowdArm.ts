// The one place that decides which side of a crowd figure its two arm
// instances hang on (CrowdEvents.tsx draws them; #1867). Pure.

/** Meters from a crowd figure's centerline to each shoulder. */
export const ARM_SPREAD = 0.3;

/**
 * Which way arm `side` points outward along the figure's local x axis: +1 for
 * arm 0 and -1 for arm 1. Figures face +z (yaw 0) with +y up, so +x is the
 * figure's left: arm 0 is the left arm, arm 1 the right. The shoulder sits at
 * `outward * ARM_SPREAD` and a raised arm rotates about z by
 * `outward * angle`, which swings it away from the body.
 */
export function armOutward(side: 0 | 1): 1 | -1 {
  return side === 0 ? 1 : -1;
}
