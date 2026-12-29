// The Plaza's measurements and shopfront list, shared by the scene and the
// shop pieces (`Storefronts.tsx`, `Street.tsx`, `StreetKit.tsx`,
// `StringLights.tsx`) so doors, glass and the curb line up with `ROOMS.plaza`
// (`src/game/rooms.ts`). Pure data: no React, safe to import from tests.
import { ROOMS } from "../../../../game/rooms.ts";

// Plaza coordinates match ROOMS.plaza.walkable: the sidewalk runs x -12..12
// and z -7..7 (+x east, +z south). Shopfronts face +z with their glass at
// z = SHOP_Z, the curb sits at z = CURB_Z and the road runs on south towards
// the camera.
/** z of the shopfront glass plane (the facades stand just north of it). */
export const SHOP_Z = -7.05;
/** z of the curb line between the sidewalk and the road. */
export const CURB_Z = 7;
/** The sidewalk's half width along x; the end blocks start here. */
export const HALF_WIDTH = 12;
/** Facade height in meters (the cornice sits on top). */
export const SHOP_HEIGHT = 5.6;

const [door] = ROOMS.plaza.portals;
/** The Velvet Room entrance, centered on its portal. */
export const VELVET_DOOR_X = door.position[0];

/** One shopfront on the north side of the street. */
export type Shop = {
  id: string;
  name: string;
  /** Center and width along x. */
  x: number;
  width: number;
  /** Main sign and window color (CSS hex). */
  color: string;
  /** Facade tint and neon outline color. */
  accent: string;
  /** Has a working door and portal; the rest are shuttered "coming soon". */
  open: boolean;
};

/** The five shopfronts, west to east. Neighboring facades leave 0.1 to 0.4 m gaps. */
export const SHOPS: readonly Shop[] = [
  {
    id: "arcade",
    name: "Arcade",
    x: -10.1,
    width: 3.8,
    color: "#3fe0d0",
    accent: "#7b4dff",
    open: false,
  },
  {
    id: "club",
    name: "AFTERGLOW",
    x: -5.4,
    width: 5.4,
    color: "#ff2f9a",
    accent: "#9b5cff",
    open: false,
  },
  {
    id: "velvet-room",
    name: "the velvet room",
    x: VELVET_DOOR_X,
    width: 4.6,
    color: "#ffb02e",
    accent: "#ff2f9a",
    open: true,
  },
  {
    id: "bar",
    name: "The Pit",
    x: 5.0,
    width: 4.6,
    color: "#ff7a1f",
    accent: "#3dff9a",
    open: false,
  },
  {
    id: "boutique",
    name: "Glaze",
    x: 9.7,
    width: 4.6,
    color: "#ff6ac8",
    accent: "#f7e7c6",
    open: false,
  },
];

/** Planter boxes cut into the curb: x range and the north (z0) edge; they
 * run south to the curb. They match the notches in the floor. */
export const PLANTERS: readonly { x0: number; x1: number; z0: number }[] = [
  { x0: -6, x1: -3, z0: 5.5 },
  { x0: 3, x1: 6, z0: 5.5 },
];

/** Lamp posts [x, z] along the curb (0.45 m south of it, on the road side);
 * the string lights hang from them. */
export const LAMPS: readonly [number, number][] = [
  [-10.5, CURB_Z + 0.45],
  [-1.5, CURB_Z + 0.45],
  [7.5, CURB_Z + 0.45],
];
/** Height of the lamp posts' tops in meters; the string lights hang here. */
export const LAMP_TOP = 4.6;
