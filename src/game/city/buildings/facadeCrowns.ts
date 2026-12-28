// Meshy crowns over the walk-in storefronts' doors (#905): a shaped fascia
// piece standing on the facade above the shop sign, centered over the door.
// The registry says which model crowns which venue and how big it is fitted;
// `crownPose` turns that and the venue's walk-in aperture (walkIns.ts) into a
// world position and yaw, so the piece follows the door wherever the lot is.
// Pure data and math; src/client/city/buildings/FacadeCrowns.tsx draws them.
import type { MeshyProp } from "../street/meshyModels.ts";
import type { RoomId } from "../../core/roomTypes.ts";
import { WALK_INS, type WalkIn } from "./walkIns.ts";

/** One crown: the model, the box it is fitted into and where it starts. */
export type FacadeCrown = {
  venue: RoomId;
  model: MeshyProp;
  /** Fitted width along the facade, then the most it stands out and rises, in meters. */
  width: number;
  depth: number;
  height: number;
  /** The height of its foot above the sidewalk: over the sign band's top. */
  bottom: number;
};

/** The fascia clear of the 4.1 m ground floor's sign band (realFacade.ts ends
 * the band 0.15 m under the ground floor's top), so the shop's name and door stay in view. */
export const FACADE_CROWNS: readonly FacadeCrown[] = [
  {
    venue: "halo-halo-cafe",
    model: "halo-halo-haus-sundae-pediment",
    width: 2.4,
    depth: 0.5,
    height: 2.32,
    bottom: 4.15,
  },
];

/** A crown's world pose: the center of its foot and the yaw that turns its front to the street. */
export type CrownPose = {
  position: readonly [number, number, number];
  yaw: number;
};

/** A gap between the facade and the crown's back so they never share a plane. */
const GAP = 0.01;

/**
 * Where `crown` stands over `walkIn`'s door: on the facade plane at the door's
 * center, its back `GAP` out from the wall, facing along the door's outward
 * normal (three.js yaw, as realFacade.ts turns a face).
 */
export function crownPose(walkIn: WalkIn, crown: FacadeCrown): CrownPose {
  const { center, normal } = walkIn.aperture;
  const out = crown.depth / 2 + GAP;
  return {
    position: [
      center[0] + normal[0] * out,
      crown.bottom,
      center[1] + normal[1] * out,
    ],
    yaw: Math.atan2(normal[0], normal[1]),
  };
}

/** Every crown whose venue is a walk-in, with its pose. */
export const PLACED_CROWNS: readonly {
  crown: FacadeCrown;
  walkIn: WalkIn;
  pose: CrownPose;
}[] = FACADE_CROWNS.flatMap((crown) => {
  const walkIn = WALK_INS.find((w) => w.venue === crown.venue);
  return walkIn ? [{ crown, walkIn, pose: crownPose(walkIn, crown) }] : [];
});
