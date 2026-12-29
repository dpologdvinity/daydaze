// The Plaza's carnival gate to the Amusement Park: an `Arch` with its sign.
// Placed by `../Plaza.tsx` at the matching portal of `ROOMS.plaza`.
import { Arch } from "../../shared/Arch.tsx";

/** The carnival arch that leads to the Amusement Park. `at` is the portal's
 * [x, z] in room coordinates (on the east side of the street); the arch
 * stands on the ground there. */
export function AmusementGate({ at }: { at: readonly [number, number] }) {
  return (
    <Arch
      sign="AMUSEMENT PARK"
      position={[at[0], 0, at[1]]}
      color="#3fe0d0"
      accent="#ff2f9a"
    />
  );
}
