// Recorded footsteps by ground material and footwear, shared with preloading.
import type { WaterState } from "../game/venues/water/openWater.ts";
import type { Shoe } from "../game/avatar/look.ts";
import type { RoomId } from "../game/core/roomTypes.ts";
import { roomSurface, type Surface } from "../game/core/surface.ts";

/** Footstep recording families. "heel" is a hard-floor click used only for
 * heeled shoes; every material has a base and an "-alt" clip so steps alternate. */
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
/** Every footstep id, for preloading in the open city. */
export const FOOTSTEP_SOUND_IDS = MATERIALS.flatMap(variants);

/** Collapses the game's finer ground surfaces onto the recorded families. */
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
/** Shoes that click on hard floors. */
const HEELS = new Set<Shoe>([
  "stiletto-booties",
  "slingback-heels",
  "block-heel-boots",
]);
const hardFloor = (material: Material): boolean =>
  material === "pavement" || material === "tile";

/** The clip for a step on `surface` in `shoe`; `alternate` flips between the
 * two variants. Heels only change the sound on pavement and tile. */
export function footstepId(
  surface: Surface,
  shoe: Shoe,
  alternate: boolean,
): FootstepId {
  const material = SURFACE_MATERIAL[surface];
  const sound = hardFloor(material) && HEELS.has(shoe) ? "heel" : material;
  return alternate ? `footstep-${sound}-alt` : `footstep-${sound}`;
}

/** Ids worth preloading for `room`: all of them in the city, otherwise the
 * room's floor material (plus heel clicks on hard floors). */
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
