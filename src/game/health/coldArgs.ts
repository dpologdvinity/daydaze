// Branching sneeze arguments between the player and an NPC. Handwritten lines
// only (no AI-generated dialogue). Conversations can calm down, end in an
// apology, escalate into a heated back-and-forth, or lead to a hit. Pure: the
// client shows `npcLine` and `choices`, and feeds the picked tone and a random
// roll (0..1, injected so tests are deterministic) to `stepSneezeArg`.

import type { ColdSeverity } from "./cold.ts";
import type { Vec2 } from "../core/walk.ts";

/** Who sneezed: the player at the NPC (the NPC is upset) or the NPC at the player. */
export type ArgSide = "player-sneezed" | "npc-sneezed";
/** How a reply comes across: calm usually ends it, firm may end or escalate,
 * heated tends to escalate or end in a hit. */
export type ArgChoiceTone = "calm" | "firm" | "heated";

/** One reply the player can pick. */
export type ArgChoice = {
  label: string;
  tone: ArgChoiceTone;
};

/** One argument in progress. `stage` is 1 for the opener, 2 once it escalated;
 * `npcLine` is what the NPC says now; `fromPos` is where the sneeze came from
 * (x, z) and the NPC's cold state is kept for the outcome. */
export type SneezeArg = {
  side: ArgSide;
  stage: 1 | 2;
  npcLine: string;
  choices: readonly ArgChoice[];
  fromPos: Vec2;
  npcHasCold: boolean;
  npcSeverity: ColdSeverity;
  /** Outcome once the conversation finishes, or null while open. */
  done: "calm" | "walk" | "hit" | null;
};

/** Handwritten NPC lines by moment; a roll in 0..1 picks one (pickLine). */
export const NPC_UPSET_OPENERS: readonly string[] = [
  "Whoa! Did you just sneeze right at me?",
  "Seriously? Cover your mouth next time!",
  "Hey! I don't want whatever you've got.",
  "Ew, turn away when you sneeze!",
  "You couldn't use your elbow or a tissue?",
  "Come on, man, right near my face?!",
  "Thanks a lot. Real considerate.",
  "Do you mind? Back up if you're sick!",
  "Ugh, keep your germs to yourself!",
  "Watch it! Some of us don't want a cold.",
];

export const NPC_DEFENSIVE_OPENERS: readonly string[] = [
  "Oh! Sorry—that snuck up on me.",
  "Bless me... oops, my bad.",
  "Hey, it happens, I couldn't stop it.",
  "Ugh, allergies, don't freak out.",
  "Sorry, I was trying to hold it in.",
  "Relax, it's just a sneeze.",
  "My bad, I didn't have a tissue on me.",
  "Whoa, sorry! Didn't see you there.",
  "You walked right in front of me!",
  "Chill, I'm not even that sick.",
];

export const NPC_CALM_REPLIES: readonly string[] = [
  "Alright, fine. Just cover it next time.",
  "Okay, fair enough. Hope you feel better.",
  "No hard feelings. Grab some water and rest.",
  "Yeah, okay. Let's just drop it.",
  "Cool, appreciate you saying something.",
  "Fine, we're good.",
  "Take care of yourself, alright?",
  "Alright, I'm over it.",
  "Fair. Stay healthy.",
  "Okay, thanks. Moving on.",
];

export const NPC_ESCALATE_REPLIES: readonly string[] = [
  "Oh, so now it's MY fault?!",
  "Watch your tone before this gets ugly.",
  "Say that again, I dare you.",
  "You really want to test me right now?",
  "Unbelievable. Are you seriously arguing with me?",
  "Keep talking and see what happens.",
  "I'm not the one walking around spreading germs!",
  "Don't start something you can't finish.",
  "You've got some nerve saying that.",
  "Try me. Seriously, try me.",
];

export const NPC_WALK_REPLIES: readonly string[] = [
  "Whatever. I'm out of here.",
  "Not worth my time. Bye.",
  "Forget it. Have a nice day.",
  "I'm done talking to you.",
  "Yeah, sure. I'm walking away.",
  "Good grief. Later.",
  "Not dealing with this today.",
  "Stay over there, then.",
  "Whatever you say. Moving on.",
  "Ugh, I'm leaving.",
];

export const NPC_HIT_REPLIES: readonly string[] = [
  "That's it—get out of my face!",
  "I warned you! Back off!",
  "Learn some respect!",
  "Don't ever talk to me like that again!",
  "Oh, you asked for that!",
  "Step back right now!",
  "Done being polite!",
  "Get away from me!",
  "You really pushed it!",
  "Move!",
];

// The line a 0..1 roll picks (out-of-range rolls clamp to the first or last).
function pickLine(lines: readonly string[], roll: number): string {
  const i = Math.min(
    lines.length - 1,
    Math.max(0, Math.floor(roll * lines.length)),
  );
  return lines[i] ?? lines[0];
}

// The player's replies: when they sneezed, when the NPC did, and at stage 2.
const CHOICES_PLAYER_SNEEZED: readonly ArgChoice[] = [
  { label: "Sorry! My bad.", tone: "calm" },
  { label: "You were standing too close.", tone: "firm" },
  { label: "Chill out, it's just a sneeze.", tone: "heated" },
];

const CHOICES_NPC_SNEEZED: readonly ArgChoice[] = [
  { label: "Bless you, just cover it next time.", tone: "calm" },
  { label: "Ew, seriously? Watch where you sneeze.", tone: "firm" },
  { label: "Get out of my face!", tone: "heated" },
];

const CHOICES_STAGE_2: readonly ArgChoice[] = [
  { label: "Forget it, I'm dropping it.", tone: "calm" },
  { label: "Just back off.", tone: "firm" },
  { label: "Try me then!", tone: "heated" },
];

/** Opens an argument at stage 1: the NPC's opener (upset when the player
 * sneezed, defensive when the NPC did) and the matching replies. */
export function startSneezeArg(
  side: ArgSide,
  fromPos: Vec2,
  npcHasCold: boolean,
  npcSeverity: ColdSeverity,
  roll: number,
): SneezeArg {
  return {
    side,
    stage: 1,
    npcLine: pickLine(
      side === "player-sneezed" ? NPC_UPSET_OPENERS : NPC_DEFENSIVE_OPENERS,
      roll,
    ),
    choices:
      side === "player-sneezed" ? CHOICES_PLAYER_SNEEZED : CHOICES_NPC_SNEEZED,
    fromPos,
    npcHasCold,
    npcSeverity,
    done: null,
  };
}

/**
 * The argument after the player picks `tone`; `arg` itself once it is done.
 * `roll` (0..1) decides the outcome: calm ends calm below 0.75, else the NPC
 * walks off; at stage 1 heated hits below 0.25 and firm walks off below 0.45,
 * and anything else escalates to stage 2; at stage 2 heated hits below 0.8 and
 * firm below 0.35, else the NPC walks off. `lineRoll` picks the NPC's line
 * (default: derived from `roll`).
 */
export function stepSneezeArg(
  arg: SneezeArg,
  tone: ArgChoiceTone,
  roll: number,
  lineRoll?: number,
): SneezeArg {
  if (arg.done) return arg;
  const replyRoll = lineRoll ?? (((roll * 997.3) % 1) + 1) % 1;
  if (tone === "calm") {
    return {
      ...arg,
      npcLine: pickLine(
        roll < 0.75 ? NPC_CALM_REPLIES : NPC_WALK_REPLIES,
        replyRoll,
      ),
      done: roll < 0.75 ? "calm" : "walk",
    };
  }
  if (arg.stage === 1) {
    const goHit = tone === "heated" && roll < 0.25;
    if (goHit) {
      return {
        ...arg,
        npcLine: pickLine(NPC_HIT_REPLIES, replyRoll),
        done: "hit",
      };
    }
    if (tone === "firm" && roll < 0.45) {
      return {
        ...arg,
        npcLine: pickLine(NPC_WALK_REPLIES, replyRoll),
        done: "walk",
      };
    }
    return {
      ...arg,
      stage: 2,
      npcLine: pickLine(NPC_ESCALATE_REPLIES, replyRoll),
      choices: CHOICES_STAGE_2,
    };
  }
  // Stage 2 resolution: heated almost always leads to a hit; firm may walk or hit.
  if (tone === "heated" ? roll < 0.8 : roll < 0.35) {
    return {
      ...arg,
      npcLine: pickLine(NPC_HIT_REPLIES, replyRoll),
      done: "hit",
    };
  }
  return {
    ...arg,
    npcLine: pickLine(NPC_WALK_REPLIES, replyRoll),
    done: "walk",
  };
}
