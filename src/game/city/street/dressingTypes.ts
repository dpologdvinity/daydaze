// Dressing types: instance buckets, fronts and placed props for the city.
// Split from dressing.ts so files that only need the shapes (and the many
// modules that dress a front) do not import all of its data. World
// coordinates are meters, x east and z south.
import type { Vec2 } from "../../core/walk.ts";
import type { Instance, Kind } from "../instanceTypes.ts";

/** One dressing instance with the ground spot it stands at (for culling and streaming). */
export type Placed = { at: Vec2; kind: Kind; instance: Instance };
/** Dressing instances grouped by kind, ready to upload as instanced meshes. */
export type Buckets = Record<Kind, Instance[]>;

/** Where a building faces the avenue, and which way is out of it. The front
 * is described as if it faced north or south (along x): `faceZ` is the z of
 * the face and `out1` is which way is out of the building from it. */
export type Front = {
  /** The footprint's x and z extents (in the facing's frame, see facingOf). */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** The footprint's center. */
  cx: number;
  cz: number;
  /** Width of the face along x, in meters. */
  w: number;
  /** The building's height, in meters (not its depth). */
  h: number;
  /** World z of the face. */
  faceZ: number;
  /** +1 when out of the building is toward +z (south), -1 toward -z (north). */
  out1: number;
};
