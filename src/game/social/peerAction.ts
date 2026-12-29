// What a player is doing, in the 24 characters a move message's `action`
// carries (codec for both sides; pure, in src/game/social). The encoding:
// their mood; for a dance, the move, so everyone sees the same dance; on a
// seat or a ride, whether they sit, lie, stand or rise from a chair and the
// height they're at ("sit@38", in centimeters), since moves carry only x and
// z, and for a sitter what her hands do ("sit@38:seat-clap"); behind the
// wheel, the paint (6 hex digits), the rims, underglow, tint and wrap packed
// in two base-36 characters (with room for a courier activity flag), and the
// car id ("c:ff4fb30kpebble"); after a few drinks, how buzzed ("idle~2"); in an emote with someone, which and which
// side ("pair:hug:f"); riding in someone's car, just "ride"; mid-jump, just
// "jump" (a few seconds, so others see the hop too); flinching or tripping,
// "react:hit-left" (for as long as the clip runs); under a substance, its
// letter after the buzz ("dance:salsa~2^a"). A move id too
// long to fit goes as a plain "dance".
import { activeTier, allows, type ContentTier } from "../core/age.ts";
import { clipOf } from "../dance/clips.ts";
import { isReactionId, type ReactionId } from "./reactions.ts";
import { isDanceMoveId, type DanceMoveId } from "../dance/moves.ts";
import {
  RIMS,
  TINTS,
  UNDERGLOWS,
  WRAPS,
  type CarMods,
} from "../city/traffic/drive.ts";
import { carById } from "../driving/roster.ts";
import { MOODS, type Mood } from "../avatar/look.ts";
import { SUBSTANCES, type Substance } from "../effects/substances.ts";
import {
  isAdultMove,
  isTogetherId,
  roleMove,
  togetherAllowed,
  type Pair,
} from "../dance/together.ts";

/** The most characters an action may carry (the move message's limit). */
const LIMIT = 24;
const isMood = (a: string): a is Mood => MOODS.some((m) => m.id === a);

/** "rise": standing up from a chair, her root still easing off the seat, so
 * a watcher plays the stand-up clip instead of a walk. */
export type Held = {
  pose: "sit" | "lie" | "stand" | "rise";
  y: number;
  /** What a sitter does with her hands: the clip she holds (a seated clap,
   * typing, hands on the table, a sit pose she chose). Sitting only. */
  hold?: string | undefined;
};
/** The seat pose's prefix on the wire (sit@, lay@, up@, rise@). */
const CODE = { sit: "sit", lie: "lay", stand: "up", rise: "rise" } as const;

/** A car being driven: its roster id, paint ("#rrggbb"), mods and courier flag. */
export type Driven = {
  id: string;
  color: string;
  mods?: CarMods | undefined;
  /** Carrying a courier contract. Shares the car mod code's spare range. */
  courier?: true;
};

// The mod families packed into the two-character code, in packing order
// (first list varies fastest).
const MOD_LISTS = [
  ["rims", RIMS],
  ["glow", UNDERGLOWS],
  ["tint", TINTS],
  ["wrap", WRAPS],
] as const;

// every combination of mods, as one number written in two base-36 characters
const COMBOS = MOD_LISTS.reduce((n, [, list]) => n * list.length, 1);

// the one-letter tag for each substance a player can be under ("^a")
const UNDER_CODE = {
  high: "h",
  trip: "t",
  acid: "a",
  molly: "m",
  cocaine: "c",
} as const satisfies Record<Substance, string>;

/** A peer's decoded action: what their doll should be shown doing. */
export type Doing = {
  mood: Mood;
  dance?: DanceMoveId;
  /** On a seat or a ride: how they're held, at this height (m). */
  seat?: Held;
  /** Driving: which car, in which paint ("#rrggbb"), with which mods. */
  car?: Driven;
  /** How buzzed, 1 to 3, shown over their head; sober is none. */
  buzz?: Tier;
  /** The substance felt most: their doll stands the way it does. */
  under?: Substance;
  /** In an emote with another player. */
  pair?: Pair;
  /** A passenger in someone's car: out of sight, the name tag rides along. */
  ride?: true;
  /** Mid-jump: their doll plays the jump clip. */
  jump?: true;
  /** Flinching, tripping or landing hard: their doll plays that reaction. */
  react?: ReactionId;
};

/** A buzz tier shown over a head: 1 (tipsy) to 3 (very buzzed). */
export type Tier = 1 | 2 | 3;

/** A buzz level (0..1) as the tier others see: 0 is sober. */
export function buzzTier(level: number): 0 | Tier {
  return level >= 0.75 ? 3 : level >= 0.45 ? 2 : level >= 0.2 ? 1 : 0;
}

/**
 * The action string for what the local player is doing. Precedence, highest
 * first: ride, jump, react, pair, driving, then seat, dance or mood. The buzz
 * (`~n`) and substance (`^x`) tags go on the end, and everything is kept to
 * LIMIT characters by dropping optional parts (the held clip, the dance move
 * id, then the buzz tag for a long car id).
 */
export function encodeAction(
  mood: Mood,
  dance: DanceMoveId,
  seat?: Held,
  car?: Driven,
  buzz: 0 | Tier = 0,
  pair?: Pair,
  ride = false,
  jump = false,
  react?: ReactionId,
  under?: Substance,
): string {
  const substanceTag = under ? `^${UNDER_CODE[under]}` : "";
  const tag = (buzz ? `~${buzz}` : "") + substanceTag;
  if (ride) return "ride" + tag;
  if (jump) return "jump" + tag;
  if (react) return `react:${react}` + tag;
  if (pair)
    return `pair:${pair.emote}:${pair.role === "lead" ? "l" : "f"}` + tag;

  const driven = describeCar(car);
  if (driven) {
    if (driven.length + tag.length <= LIMIT) return driven + tag;
    // The longest car ID needs one fewer effect tag. Preserve its identity,
    // paint, mods and courier flag, as well as the substance pose.
    if (buzz && under && driven.length + substanceTag.length <= LIMIT)
      return driven + substanceTag;
  }
  return describe(mood, dance, LIMIT - tag.length, seat) + tag;
}

// "c:<paint><mods><id>", or undefined when there is no car or the paint is not
// a "#rrggbb" color. An unknown mod id packs as the first (default) one.
function describeCar(car?: Driven): string | undefined {
  if (!car) return;
  const paint = /^#([0-9a-f]{6})$/i.exec(car.color)?.[1];
  if (!paint) return;
  const code = MOD_LISTS.reduceRight(
    (n, [key, list]) =>
      n * list.length +
      Math.max(
        0,
        list.findIndex((m) => m.id === car.mods?.[key]),
      ),
    0,
  );
  const mods = (code + (car.courier ? COMBOS : 0))
    .toString(36)
    .padStart(2, "0");
  return `c:${paint.toLowerCase()}${mods}${car.id}`;
}

// A seat's, dance's or mood's text within `limit` characters. The seat height
// is clamped to -200..2000 cm.
function describe(
  mood: Mood,
  dance: DanceMoveId,
  limit: number,
  seat?: Held,
): string {
  if (seat) {
    const cm = Math.max(-200, Math.min(2000, Math.round(seat.y * 100)));
    const base = `${CODE[seat.pose]}@${cm}`;
    // the held clip rides along when it fits
    const held = seat.pose === "sit" && seat.hold ? `${base}:${seat.hold}` : "";
    return held && held.length <= limit ? held : base;
  }
  const full = `dance:${dance}`;
  return mood === "dance" && full.length <= limit ? full : mood;
}

/** Whether an action carries a seat (`sit@38`), without decoding it: safe to
 * call every frame, as it allocates nothing. */
export function isSeatedAction(action: string): boolean {
  return action.includes("@");
}

/** Whether an action keeps a player out of the road: seated, riding in
 * someone's car (`ride`, maybe tagged `~2` or `^a`) or driving (`c:...`).
 * Allocates nothing, so traffic can ask every frame. */
export function isOffFootAction(action: string): boolean {
  return (
    isSeatedAction(action) ||
    action.startsWith("c:") ||
    action === "ride" ||
    action.startsWith("ride~") ||
    action.startsWith("ride^")
  );
}

/** A received action: an unknown mood is idle, an unknown move no move. */
export function decodeAction(action: string): Doing {
  // tags peel off the end: the substance letter, then the buzz tier
  const code = /\^([a-z])$/.exec(action)?.[1];
  const under = SUBSTANCES.find((s) => UNDER_CODE[s] === code);
  const rest = code ? action.slice(0, -2) : action;
  const tier = /~([1-3])$/.exec(rest)?.[1];
  const doing = tier ? decodeBody(rest.slice(0, -2)) : decodeBody(rest);
  if (tier) doing.buzz = tier === "3" ? 3 : tier === "2" ? 2 : 1;
  if (under) doing.under = under;
  return doing;
}

// The action without its buzz and substance tags. Every unknown or malformed
// part of a peer's string falls back to the plainest doing (idle, or a dance
// with no move).
function decodeBody(action: string): Doing {
  if (action === "ride") return { mood: "sit", ride: true };
  if (action === "jump") return { mood: "idle", jump: true };
  const react = /^react:([a-z-]{1,14})$/.exec(action)?.[1];
  if (react)
    return isReactionId(react) ? { mood: "idle", react } : { mood: "idle" };
  const pair = /^pair:([a-z-]{1,14}):([lf])$/.exec(action);
  if (pair) {
    const emote = pair[1];
    // an 18+ emote from a peer plays nothing at 13+
    if (!isTogetherId(emote) || !togetherAllowed(emote, activeTier()))
      return { mood: "idle" };
    const role = pair[2] === "l" ? "lead" : "follow";
    return {
      mood: "dance",
      dance: roleMove(emote, role),
      pair: { emote, role },
    };
  }
  const car = /^c:([0-9a-f]{6})([0-9a-z]{2})([a-z0-9-]{1,14})$/.exec(action);
  if (car) {
    const mods: CarMods = {};
    let code = parseInt(car[2], 36);
    const courier = code >= COMBOS && code < COMBOS * 2;
    if (courier) code -= COMBOS;
    if (code < COMBOS)
      for (const [key, list] of MOD_LISTS) {
        const mod = list[code % list.length];
        code = Math.floor(code / list.length);
        if (mod && mod !== list[0]) mods[key] = mod.id;
      }
    return carById(car[3])
      ? {
          mood: "idle",
          car: {
            id: car[3],
            color: `#${car[1]}`,
            mods,
            ...(courier ? { courier: true } : {}),
          },
        }
      : { mood: "idle" };
  }
  const held = /^(sit|lay|up|rise)@(-?\d{1,4})(?::([a-z0-9-]{1,16}))?$/.exec(
    action,
  );
  if (held) {
    const pose =
      held[1] === "up"
        ? "stand"
        : held[1] === "rise"
          ? "rise"
          : held[1] === "lay"
            ? "lie"
            : "sit";
    const y = Number(held[2]) / 100;
    // a held clip counts only for a sitter, and only a seated one: anything
    // else a peer sends is ignored
    const kind = clipOf(held[3])?.kind;
    const hold =
      pose === "sit" && (kind === "seat" || kind === "sit")
        ? held[3]
        : undefined;
    return {
      mood: pose === "stand" || pose === "rise" ? "idle" : "sit",
      seat: hold ? { pose, y, hold } : { pose, y },
    };
  }
  if (action.startsWith("dance:")) {
    const move = action.slice(6);
    // the moves of an 18+ emote play nothing at 13+, named or not
    return isDanceMoveId(move) &&
      (!isAdultMove(move) || allows(activeTier(), "drugs"))
      ? { mood: "dance", dance: move }
      : { mood: "dance" };
  }
  return { mood: isMood(action) ? action : "idle" };
}

/** The buzz tier to show over a peer: a 13+ client never shows one, whatever the peer sends. */
export function shownBuzz(
  buzz: Tier | undefined,
  tier: ContentTier,
): Tier | undefined {
  return allows(tier, "alcohol") ? buzz : undefined;
}

/** The substance to show on a peer: a 13+ client never shows one, whatever the peer sends. */
export function shownUnder(
  under: Substance | undefined,
  tier: ContentTier,
): Substance | undefined {
  return allows(tier, "drugs") ? under : undefined;
}
