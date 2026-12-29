// NPC fight clips are picked using the same clock and knockdown counts as the
// local fighter. The held street pose and gym trainer use this adapter.
import {
  reactionSeconds,
  type ReactionId,
} from "../../game/social/reactions.ts";
import { fightHud } from "./state.ts";
/**
 * The reaction clip NPC `index` should play now, or null when it is not
 * the current bout's opponent or has nothing to show. Priority: knockdown
 * and get-up, then a recent hit (450 ms), then the fighter's own move.
 */
export function npcFightReaction(index: number): ReactionId | null {
  const bout = fightHud.get().bout;
  if (!bout || bout.opponent.kind !== "npc" || bout.opponent.index !== index)
    return null;
  const f = bout.fight.fighters[bout.self === 0 ? 1 : 0];
  if (f.downUntil > bout.fight.now)
    return f.downUntil - bout.fight.now > reactionSeconds("get-up") * 1000
      ? "trip-fall"
      : "get-up";
  if (bout.fight.now < f.hitAt + 450 && (!f.action || f.hitAt >= f.action.at))
    return "fight-hit";
  const action = f.action;
  if (
    !action ||
    bout.fight.now - action.at >= reactionSeconds(`fight-${action.move}`) * 1000
  )
    return null;
  return `fight-${action.move}`;
}
