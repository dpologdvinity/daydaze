// The floor spots inside the Speedway room where the player taps to start a
// race or ride the bumper cars (room-local x/z, meters). Read by the room UI.
import type { Vec2 } from "../core/walk.ts";

/**
 * Where the player taps to start a race or ride the bumper cars: each spot is
 * a circle on the floor (room-local [x, z] center and `radius`, meters) with the
 * prompt `label`. All three sit in a row along z 0, west to east.
 */
export const SPEEDWAY_SPOTS: readonly {
  id: "race-oval" | "race-boardwalk" | "bumper-cars";
  position: Vec2;
  radius: number;
  label: string;
}[] = [
  {
    id: "race-oval",
    position: [-5, 0],
    radius: 1.2,
    label: "Race the Neon Oval",
  },
  {
    id: "race-boardwalk",
    position: [-1.5, 0],
    radius: 1.2,
    label: "Race the Boardwalk Loop",
  },
  { id: "bumper-cars", position: [5.5, 0], radius: 1.2, label: "Bumper cars" },
];
