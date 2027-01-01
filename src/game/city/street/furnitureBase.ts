// The height a piece of street furniture stands at, shared by its model and
// its contact pad (the client adds the pad's lift to this same base, #1869).
// Every furniture GLB has its base at y = 0 (checked from the files' bounds),
// so the instance is placed at the ground height, not lifted inside the model.
// Pure.
import { surfaceHeightAt } from "../buildings/ground.ts";
import type { FurnitureSpot } from "./furniture.ts";

/** The ground height under a spot: its own `y` (the park's lawn), else the
 * rendered city surface at its foot (sidewalk, road, sand, ...). */
export function furnitureBaseY(f: FurnitureSpot): number {
  return f.y ?? surfaceHeightAt(f.x, f.z);
}
