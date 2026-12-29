// Kamayan Hall's cook-off shift: eight Filipino tickets on the shared order
// session, read by the panel (./CookOffPanel.tsx) and the kitchen scene
// (../../activities/kamayan/Stove.tsx). Module-level, so a shift survives the
// panel closing. Part of the shops rooms (see ../README.md).

import { cookOff } from "../../../net/cookOff.ts";
import { COOKOFF } from "../../../../game/minigames/cookOff.ts";
import { createOrderSession } from "../../shared/orderSession.ts";

/**
 * The cook-off's order session (station `COOKOFF`, prize game "cook-off",
 * venue "kamayan-hall"). Its seed-admission check lets a shift started from a
 * net match count only while `cookOff.get().match` carries the same seed.
 */
export const cookOffSession = createOrderSession(
  COOKOFF,
  "cook-off",
  "kamayan-hall",
  (seed) => cookOff.get().match?.seed === seed,
);
