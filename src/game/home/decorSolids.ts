// 3D solid volumes for placed apartment furniture, kept separate from decor.ts
// so the initial bundle does not pull apartment collision specs into audioBus.
// The apartment room feeds the result to the player's collision (core/solids.ts).
// Positions are [x, z] meters in the room frame; yaw 0 faces +z.
import type { SolidVolume } from "../core/solids.ts";
import {
  FURNITURE_CATALOG,
  footprint,
  type Furniture,
  type FurnitureId,
} from "./decor.ts";

/** The grid's north-west corner; a copy of HOME_ORIGIN in seats.ts, kept local to avoid that import. */
const HOME_GRID_ORIGIN: readonly [number, number] = [-4, -3];

/** How one piece becomes solids (heights are meters above the floor). */
type FurnitureSolidSpec = {
  /** Height of the top surface. */
  readonly topY: number;
  /** Whether a player can step up onto the top. */
  readonly climbable: boolean;
  /** Height of a separate, never climbable backrest slab at the back (local -z) edge. */
  readonly backTopY?: number;
  /** Depth of that backrest slab, meters. */
  readonly backThickness?: number;
  /** Recessed local +z front face (m) so front/side auto-sit triggers fire first. */
  readonly frontZ?: number;
  /** Compact center-post half-extent (m) for single-seat chairs/stools open on multiple sides. */
  readonly pedestalHalf?: number;
};

// Measured solid heights (meters) for floor-standing apartment furniture.
// Flat rugs, lamps, and wall hangings are intentionally omitted.
const FURNITURE_SOLID_SPECS: Readonly<
  Partial<Record<FurnitureId, FurnitureSolidSpec>>
> = {
  // Recess sofa/armchair cushions to z=0.0 so both slot-aligned and dead-center
  // approaches hit role:"seat" (half-extent 0.30 m) before cushion MTV push-out.
  sofa: {
    topY: 0.46,
    climbable: true,
    backTopY: 0.88,
    backThickness: 0.16,
    frontZ: 0,
  },
  "sofa-small": {
    topY: 0.46,
    climbable: true,
    backTopY: 0.88,
    backThickness: 0.16,
    frontZ: 0,
  },
  "sofa-corner": { topY: 0.46, climbable: true },
  armchair: {
    topY: 0.48,
    climbable: true,
    backTopY: 0.86,
    backThickness: 0.14,
    frontZ: 0,
  },
  // Keep bed solids on the headboard end (z <= -0.45 m) so side approaches
  // reach the center lie-down trigger cleanly without hitting the mattress.
  bed: { topY: 0.55, climbable: true, frontZ: -0.45 },
  "bed-single": { topY: 0.55, climbable: true, frontZ: -0.45 },
  table: { topY: 0.75, climbable: true },
  "table-small": { topY: 0.65, climbable: true },
  "aquarium-tank": { topY: 1.25, climbable: false },
  "restored-natural-table": { topY: 0.75, climbable: true },
  "restored-walnut-table": { topY: 0.75, climbable: true },
  "coffee-table": { topY: 0.45, climbable: true },
  desk: { topY: 0.75, climbable: true },
  // Compact center pedestals keep chairs/stools solid from closed sides while
  // letting front or desk-side approaches reach role:"seat" first.
  "office-chair": { topY: 0.48, climbable: true, pedestalHalf: 0.18 },
  stool: { topY: 0.6, climbable: true, pedestalHalf: 0.18 },
  nightstand: { topY: 0.6, climbable: true },
  drawer: { topY: 0.9, climbable: true },
  tv: { topY: 0.7, climbable: true },
  "tv-flat": { topY: 0.95, climbable: true },
  bookshelf: { topY: 1.8, climbable: false },
  fireplace: { topY: 2.2, climbable: false },
  closet: { topY: 1.9, climbable: false },
  fridge: { topY: 1.9, climbable: false },
  oven: { topY: 0.9, climbable: true },
  "kitchen-sink": { topY: 0.9, climbable: true },
  "kitchen-cabinet": { topY: 0.9, climbable: true },
  bathtub: { topY: 0.62, climbable: true },
  shower: { topY: 2.0, climbable: false },
  toilet: { topY: 0.78, climbable: false },
  sink: { topY: 0.85, climbable: false },
  washer: { topY: 0.88, climbable: true },
  mirror: { topY: 1.4, climbable: false },
  plant: { topY: 1.0, climbable: false },
  "plant-tall": { topY: 1.4, climbable: false },
  vase: { topY: 0.45, climbable: false },
  trash: { topY: 0.5, climbable: false },
};

/**
 * Builds 3D solid volumes for placed apartment furniture with measured top
 * heights (tables 0.75 m, coffee table 0.45 m, beds 0.55 m, sofas 0.46 m plus
 * non-climbable backrests, tall shelves/appliances non-climbable). Seated
 * pieces recess their open edge behind the interactive `role: "seat"` trigger.
 * Rugs, lamps, and wall hangings are skipped.
 */
export function homeSolids(furniture: readonly Furniture[]): SolidVolume[] {
  const out: SolidVolume[] = [];
  for (let i = 0; i < furniture.length; i++) {
    const item = furniture[i];
    const catalog = FURNITURE_CATALOG[item.id];
    if (catalog.wall) continue;
    const spec = FURNITURE_SOLID_SPECS[item.id];
    if (!spec) continue;
    const size = footprint(item.id, item.rotation);
    const cx = HOME_GRID_ORIGIN[0] + item.cell[0] + size.w / 2;
    const cz = HOME_GRID_ORIGIN[1] + item.cell[1] + size.d / 2;
    // Quarter turns: yaw 0 faces +z, matching FACINGS in seats.ts.
    const yaw = (item.rotation * Math.PI) / 2;
    // Matches the 0.92 model fit scale used in Apartment.tsx.
    const hx = catalog.width * 0.46;
    const hz = catalog.depth * 0.46;
    const id = `home-${item.id}-${i}`;
    let solidCx = cx;
    let solidCz = cz;
    let solidHx = hx;
    let solidHz = hz;
    // Chairs and stools shrink to a center post; seats trim the front face back
    // to `frontZ` (shifting the box center) so the seat trigger is reached first.
    if (spec.pedestalHalf !== undefined) {
      solidHx = Math.min(hx, spec.pedestalHalf);
      solidHz = Math.min(hz, spec.pedestalHalf);
    } else if (spec.frontZ !== undefined) {
      const frontZ = Math.min(hz, spec.frontZ);
      solidHz = (hz + frontZ) / 2;
      const offsetZ = (frontZ - hz) / 2;
      solidCx = cx + Math.sin(yaw) * offsetZ;
      solidCz = cz + Math.cos(yaw) * offsetZ;
    }
    out.push({
      id,
      shape: {
        kind: "obb",
        cx: solidCx,
        cz: solidCz,
        hx: solidHx,
        hz: solidHz,
        yaw,
      },
      baseY: 0,
      topY: spec.topY,
      role: "solid",
      climbable: spec.climbable,
    });
    // The backrest is its own thin slab flush with the back edge.
    if (spec.backTopY !== undefined && spec.backThickness !== undefined) {
      const backHz = spec.backThickness / 2;
      const offset = hz - backHz;
      out.push({
        id: `${id}-back`,
        shape: {
          kind: "obb",
          cx: cx - Math.sin(yaw) * offset,
          cz: cz - Math.cos(yaw) * offset,
          hx,
          hz: backHz,
          yaw,
        },
        baseY: 0,
        topY: spec.backTopY,
        role: "solid",
        climbable: false,
      });
    }
  }
  return out;
}
