// Which level of detail a road car or curb car draws: its full body near the
// camera, a body's decimated distance twin (about 900 triangles, visibly
// faceted up close) beyond that. Values are derived from lod.ts (balanced
// defaults) so budget.ts and runtime cannot drift.
import { CAR_NEAR_RANGE, carFarAt } from "../lod.ts";

/** Meters from the camera within which a car draws its full body, as a
 * record by detail tier (`low` and `high`; balanced defaults). On low tier
 * 96 m covers the 80 m traffic range plus chase-camera offset so traffic
 * renders from one full-body pool instead of splitting into near + -lo
 * pools, avoiding extra draw calls while staying under the triangle cap. */
export const NEAR_BODY = CAR_NEAR_RANGE.balanced;

/** Whether a car `distance` meters from the camera draws its distance twin
 * (strictly beyond NEAR_BODY for `tier`). */
export const carIsFar = (tier: "low" | "high", distance: number): boolean =>
  carFarAt(tier, "balanced", distance);
