// Bridge collision events and the saved injury owned by App.
import type { Injury } from "../../game/social/injury.ts";

/** `injury` mirrors App's saved value; `onImpact` is App's crash handler. */
export const injuryDesk: {
  injury: Injury;
  onImpact: (() => void) | null;
} = { injury: { endsAt: null }, onImpact: null };
