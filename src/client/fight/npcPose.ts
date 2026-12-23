// NPC fight clips are picked using the same clock and knockdown counts as the
// local fighter. The held street pose and gym trainer use this adapter.
import { reactionSeconds, type ReactionId } from "../../game/reactions.ts";
import { opponentOf } from "../../game/fight/combat.ts";
import { fightHud } from "./session.ts";
export function npcFightReaction(index: number): ReactionId | null {
  const bout = fightHud.get().bout;
  if (!bout || bout.opponent.kind !== "npc" || bout.opponent.index !== index)
    return null;
  const f = bout.fight.fighters[opponentOf(bout.self)];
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
