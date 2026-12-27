// Bridge collision events and the saved injury owned by App.
import type { Injury } from "../../game/social/injury.ts";

export const injuryDesk: {
  injury: Injury;
  onImpact: (() => void) | null;
} = { injury: { endsAt: null }, onImpact: null };
