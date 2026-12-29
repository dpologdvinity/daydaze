// NPC fight clips are picked using the same clock and knockdown counts as the
// local fighter. The held street pose and gym trainer use this adapter; it only
// reads `fightHud` and the engine's `Fight` and holds no state of its own.
import {
  reactionSeconds,
  type ReactionId,
} from "../../game/social/reactions.ts";
import { fightHud } from "./state.ts";
/**
 * The reaction clip NPC `index` should play now, or null when it is not
 * the current bout's opponent or has nothing to show. Priority: knockdown
 * and get-up (the first, longer part of a knockdown is the fall, the last
 * `get-up` clip length is the rise), then a recent hit (450 ms), then the
 * fighter's own move while its clip is still playing. Times are the engine's ms.
 */
export function npcFightReaction(index: number): ReactionId | null {
  const bout = fightHud.get().bout;
  if (!bout || bout.opponent.kind !== "npc" || bout.opponent.index !== index)
    return null;
  // the NPC is the fighter that is not the local player
  const f = bout.fight.fighters[bout.self === 0 ? 1 : 0];
  if (f.downUntil > bout.fight.now)
    return f.downUntil - bout.fight.now > reactionSeconds("get-up") * 1000
      ? "trip-fall"
      : "get-up";
  if (bout.fight.now < f.hitAt + 450 && (!f.action || f.hitAt >= f.action.at))
    return "fight-hit"; // a hit shows unless the NPC began a newer move after it
  const action = f.action;
  if (
    !action ||
    bout.fight.now - action.at >= reactionSeconds(`fight-${action.move}`) * 1000
  )
    return null;
  return `fight-${action.move}`;
}
