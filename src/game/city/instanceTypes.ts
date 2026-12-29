// Instanced mesh kinds and instance placement types for the city renderer.
// Pure types shared by the planners (plan.ts, buildings/, street/) and the
// client's instanced meshes (src/client/city/meshes.ts).

/** Every instanced mesh kind: one InstancedMesh (one draw call) each. */

export const KINDS = [
  "road",
  "sidewalk",
  "ground",
  "lawn",
  "planks",
  "lane",
  "brick",
  "stucco",
  "concrete",
  "siding",
  "curtain",
  "band",
  "roof",
  "roofGravel",
  "roofSkin",
  "ledge",
  "glow",
  "awning",
  "sign",
  "tube",
  "pole",
  "lamp",
  "palmTrunk",
  "palmFrond",
  "treeTrunk",
  "treeCanopy",
  "window",
  "label",
  "panel",
  "arch",
  "bulb",
  "furniture",
  "glass",
  "puddle",
  "steam",
] as const;
/** One of the instanced mesh kinds listed in KINDS above. */
export type Kind = (typeof KINDS)[number];

/** The materials a building's walls come in, one instanced mesh each. */
export const FACADE_KINDS = [
  "brick",
  "stucco",
  "concrete",
  "siding",
  "curtain",
] as const satisfies readonly Kind[];
/** One of the wall materials in FACADE_KINDS. */
export type FacadeKind = (typeof FACADE_KINDS)[number];

/** A unit mesh placed and scaled. `x`/`y`/`z` are the world position in
 * meters (+z south), `sx`/`sy`/`sz` the scale in meters (the mesh is 1 m), `rot`
 * Euler angles (x, y, z) in radians applied in YXZ order (yaw first), and
 * `color` an optional CSS tint. */
export type Instance = {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rot?: readonly [number, number, number];
  color?: string;
  /** Atlas rectangle for a label: u, v, width and height. */
  uv?: readonly [number, number, number, number];
};

/** A neon point light the renderer may promote to a real light: world
 * position and CSS color. */
export type Light = { x: number; y: number; z: number; color: string };

/** A street tree: the client draws one of the tree models here
 * (src/client/city/street/CityTrees.tsx); `variant` picks the model, `scale` and
 * `yaw` keep a row of them from looking cloned. */
export type TreeSpot = {
  x: number;
  z: number;
  variant: number;
  scale: number;
  yaw: number;
};
