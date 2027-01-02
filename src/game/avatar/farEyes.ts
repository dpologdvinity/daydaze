// Render cost of the two low-detail eyeball spheres, combined into one draw.
// The client builds the same 8 by 6 segments on the original eyes' bones.
export const FAR_EYE_SEGMENTS = [8, 6] as const;
export const FAR_EYE_TRIANGLES =
  2 * 2 * FAR_EYE_SEGMENTS[0] * (FAR_EYE_SEGMENTS[1] - 1);
export const FAR_EYE_CALLS = 1;
