// Recorded footsteps by ground material and footwear, shared with preloading.
import type { WaterState } from "../game/venues/water/openWater.ts";
import type { Shoe } from "../game/avatar/look.ts";
import type { RoomId } from "../game/core/roomTypes.ts";
import { roomSurface, type Surface } from "../game/core/surface.ts";

const MATERIALS = [
  "pavement",
  "tile",
  "grass",
  "gravel",
  "wood",
  "sand",
  "metal",
  "puddle",
  "soft",
  "heel",
] as const;
type Material = (typeof MATERIALS)[number];
export type FootstepId = `footstep-${Material}` | `footstep-${Material}-alt`;

function variants(material: Material): readonly [FootstepId, FootstepId] {
  return [`footstep-${material}`, `footstep-${material}-alt`];
}
export const FOOTSTEP_SOUND_IDS = MATERIALS.flatMap(variants);

const SURFACE_MATERIAL: Record<Surface, Material> = {
  hard: "pavement",
  pavement: "pavement",
  tile: "tile",
  grass: "grass",
  gravel: "gravel",
  wood: "wood",
  sand: "sand",
  metal: "metal",
  puddle: "puddle",
  wet: "puddle",
  soft: "soft",
};
const HEELS = new Set<Shoe>([
  "stiletto-booties",
  "slingback-heels",
  "block-heel-boots",
]);
const hardFloor = (material: Material): boolean =>
  material === "pavement" || material === "tile";

export function footstepId(
  surface: Surface,
  shoe: Shoe,
  alternate: boolean,
): FootstepId {
  const material = SURFACE_MATERIAL[surface];
  const sound = hardFloor(material) && HEELS.has(shoe) ? "heel" : material;
  return alternate ? `footstep-${sound}-alt` : `footstep-${sound}`;
}

export function footstepsFor(room: RoomId): readonly FootstepId[] {
  if (room === "city") return FOOTSTEP_SOUND_IDS;
  const material = SURFACE_MATERIAL[roomSurface(room)];
  return hardFloor(material)
    ? [...variants(material), ...variants("heel")]
    : variants(material);
}

/** Strides require floor contact and stop while swimming. */
export function footstepContact(wet: WaterState, grounded: boolean): boolean {
  return wet !== "swim" && grounded;
}
