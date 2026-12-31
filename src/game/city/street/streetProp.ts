// The shape of one street prop: a model, its height and the spots it stands
// on. It lives apart from meshyStreet.ts (which builds the table of every
// prop) so a module that contributes rows to that table, like cuteProps.ts,
// can name the type without importing the table back (a circular import the
// dependency-cruiser layer rules reject). meshyStreet.ts re-exports it, so
// existing imports keep working. Pure types, no runtime code.
import type { Vec2 } from "../../core/walk.ts";
import type { Spot } from "./streetPoles.ts";

export type Prop = {
  file: string;
  /** The folder of the GLB when it is not the street's (the models with their own, registered in meshyModels.ts). */
  dir?: string;
  /** Solid footprints the walker meets: a plain slab shows in their place while the model loads or if it fails. */
  footings?: readonly (readonly Vec2[])[];
  height: number;
  spots: readonly Spot[];
  /** Hung on the facades as their chunks build (RealBuildings.facadeProps). */
  live?: "ac" | "escape";
  /** The lift of a live prop's base above its spot (a landing's stair hangs below it). */
  lift?: number;
  /** A color and roughness over the model's own (the bags came out brown). */
  tint?: { color: string; roughness: number };
  /** Draw only the spots within this many meters of the player (many spots). */
  range?: number;
  /** Load the close model only when its street spot is within range. */
  stream?: boolean;
  /** Skip on the low tier (its budget is spent on the walls themselves). */
  highOnly?: boolean;
};
