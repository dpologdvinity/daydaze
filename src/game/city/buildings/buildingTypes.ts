// Building styles, neighborhood ids, and surface geometry types for the city.
import type { Vec2 } from "../../core/walk.ts";
import type { RoomId, Spawn } from "../../core/roomTypes.ts";

/** City districts; each has its own building mix and dressing. */
export type Neighborhood =
  | "downtown"
  | "nightlife-row"
  | "beachside"
  | "little-manila"
  | "arts-district"
  | "chinatown-koreatown"
  | "uptown"
  | "suburbia"
  | "fairground";

/** A road graph vertex at a junction. */
export type RoadNode = { id: string; position: Vec2 };
/** A road between two nodes, by node id. */
export type RoadEdge = {
  from: string;
  to: string;
  /** Meters of asphalt across the edge. */
  width: number;
  /** Lanes in both directions. */
  lanes: number;
  /** Meters per second. */
  speedLimit: number;
};

/** Facade/massing style; drives the models and colors used. */
export type BuildingStyle =
  | "tower"
  | "glass"
  | "billboard"
  | "storefront"
  | "deck"
  | "brick"
  | "club"
  | "warehouse"
  | "velvet"
  | "gate";

/** A walk-in door: trigger circle (radius in meters) and its room target. */
export type Door = {
  /** City (x, z) of the door's center, in meters. */
  position: Vec2;
  radius: number;
  label: string;
  target: RoomId;
  targetSpawn: Spawn;
};

/** A hand-placed building: footprint in city meters, height in meters. */
export type Building = {
  /** Stable id; a venue's building takes the venue's id. */
  id: string;
  neighborhood: Neighborhood;
  /** Corners of the (axis-aligned) footprint, in city meters. */
  footprint: readonly Vec2[];
  height: number;
  style: BuildingStyle;
  /** Paint over the style's own color (pastel beach houses). */
  color?: string;
  sign?: { text: string; color: string };
  /** A line of people waits on the forecourt. */
  queue?: boolean;
  door?: Door;
  /** Which wall carries the dressing, when not the one the street or door
   * picks: zmin is the north wall, zmax the south, xmin west, xmax east. */
  front?: "zmin" | "zmax" | "xmin" | "xmax";
};

/** A flat ground polygon (road, sidewalk, square, boardwalk, sand, lawn). */
export type Surface = {
  kind: "road" | "sidewalk" | "square" | "boardwalk" | "sand" | "lawn";
  polygon: readonly Vec2[];
};

/** Simple street props placed by position only. */
export type PropKind = "lamp" | "palm" | "tree";
/** A prop of `kind` standing at `position` (x, z in meters). */
export type Prop = { kind: PropKind; position: Vec2 };
