// Emotes for two players: one invites over the `game` relay, the other
// accepts and steps to the spot by the inviter (the lead), and both play the
// pose with mirrored roles (see couple.ts). Two kinds differ: the kisses play
// one unmirrored move on both sides on a shared clock, and the piggyback has
// the lead carry while the follow rides on their back, each with a move of
// their own, the rider staying on wherever the lead walks. Pure.
import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";
import { allows, type ContentTier } from "../core/age.ts";
import type { RoomId } from "../core/roomTypes.ts";
import type { Vec2 } from "../core/walk.ts";
import type { CoupleRole } from "./couple.ts";
import type { DanceMoveId } from "./moves.ts";

// Shared fields of the plain paired emotes: the follow mirrors the lead (no
// own move), no lift, and stands face to face.
const PAIRED = { follow: null, lift: 0, behind: false } as const;

/** Every two-player emote, in menu order. Fields are documented in the
 * `satisfies` type at the end. */
export const TOGETHER = [
  { id: "hug", label: "Hug", move: "hug", gap: 0.46, side: false, ...PAIRED },
  {
    id: "hold-hands",
    label: "Hold hands",
    move: "hold-hands",
    gap: 0.55,
    side: true,
    ...PAIRED,
  },
  {
    id: "forehead-kiss",
    label: "Forehead kiss",
    move: "forehead-kiss",
    follow: "forehead-kiss",
    gap: 0.84,
    side: false,
    lift: 0,
    behind: false,
  },
  // the kisses play one move on both sides, unmirrored (the forehead kiss too,
  // so both lean in together): a mirror image would tilt both heads the same
  // way, nose into nose
  {
    id: "cheek-kiss",
    label: "Cheek kiss",
    move: "cheek-kiss",
    follow: "cheek-kiss",
    gap: 0.8,
    side: false,
    lift: 0,
    behind: false,
  },
  {
    id: "kiss",
    label: "Kiss",
    move: "kiss",
    follow: "kiss",
    gap: 0.84,
    side: false,
    lift: 0,
    behind: false,
  },
  // 18+, Green Haze only (see availableTogether): side by side on the couch,
  // the lead draws on the joint and holds it out, the follow takes it
  {
    id: "pass-joint",
    label: "Pass the joint",
    move: "pass-joint",
    follow: "take-joint",
    gap: 0.6,
    side: true,
    lift: 0,
    behind: false,
    adult: true,
  },
  {
    id: "slow-dance",
    label: "Slow dance",
    move: "slow-dance",
    gap: 0.45,
    side: false,
    ...PAIRED,
  },
  {
    id: "piggyback",
    label: "Piggyback",
    move: "piggyback-carry",
    follow: "piggyback-ride",
    gap: 0.24,
    side: false,
    lift: 0.22,
    behind: true,
  },
] as const satisfies readonly {
  id: string;
  label: string;
  /** The lead's move (and the follow's, mirrored, without `follow`). */
  move: DanceMoveId;
  /** The follow's own move, played as is instead of mirroring the lead. */
  follow: DanceMoveId | null;
  /** Meters between the two. */
  gap: number;
  /** Side by side, facing the same way, instead of face to face. */
  side: boolean;
  /** Meters the follow is raised (a rider up on the lead's back). */
  lift: number;
  /** The follow stands behind the lead, facing the same way. */
  behind: boolean;
  /** Drugs: offered at the adult tier, in Green Haze, and never accepted at 13+. */
  adult?: true;
}[];

/** One of the TOGETHER ids. */
export type TogetherId = (typeof TOGETHER)[number]["id"];

/** Type guard for ids read off the network. */
export function isTogetherId(value: unknown): value is TogetherId {
  return TOGETHER.some((e) => e.id === value);
}

/** The emote's row (the first one for an id that is not found, which the
 * type makes impossible). */
export function together(id: TogetherId) {
  return TOGETHER.find((e) => e.id === id) ?? TOGETHER[0];
}

/** Whether `tier` may do the emote at all (the joint is 18+). */
export function togetherAllowed(id: TogetherId, tier: ContentTier): boolean {
  return !("adult" in together(id)) || allows(tier, "drugs");
}

/** Whether `id` is a move of an 18+ emote (a peer's `dance:` action may name it). */
export const isAdultMove = (id: DanceMoveId): boolean =>
  TOGETHER.some((e) => "adult" in e && (e.move === id || e.follow === id));

/** The emotes the menu offers in `room` at `tier`: the 18+ ones only in the
 * lounge they belong to. */
export function availableTogether(tier: ContentTier, room: RoomId) {
  return TOGETHER.filter(
    (e) =>
      togetherAllowed(e.id, tier) && (!("adult" in e) || room === "green-haze"),
  );
}

/** The move one side of an emote plays. */
export function roleMove(id: TogetherId, role: CoupleRole): DanceMoveId {
  const e = together(id);
  return role === "follow" && e.follow ? e.follow : e.move;
}

/** Whether the follow mirrors the lead's move (no move of its own). */
export const mirrored = (id: TogetherId) => together(id).follow === null;

/** Meters the follow is raised off the ground. */
export const liftOf = (id: TogetherId) => together(id).lift;

/** What a player is doing with someone, as the action code carries it. */
export type Pair = { emote: TogetherId; role: CoupleRole };

/** Where the follower stands, and faces, given the lead's spot (yaw 0 faces +z). */
export function followSpot(
  id: TogetherId,
  lead: Vec2,
  yaw: number,
): { at: Vec2; yaw: number } {
  const { gap, side, behind } = together(id);
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  // on their back: behind the lead, facing the same way
  if (behind) return { at: [lead[0] - gap * sin, lead[1] - gap * cos], yaw };
  // side by side: on the lead's right (forward rotated a quarter turn clockwise)
  return side
    ? { at: [lead[0] - gap * cos, lead[1] + gap * sin], yaw }
    : { at: [lead[0] + gap * sin, lead[1] + gap * cos], yaw: yaw + Math.PI };
}

/** The `game`-relay messages: invite (lead to follow), accept, stop (either). */
export type PairMessage =
  | { k: "pair-invite"; e: TogetherId }
  | { k: "pair-accept"; e: TogetherId }
  | { k: "pair-stop" };

/** Serializes a message for the relay. */
export const encodePair = (m: PairMessage) => JSON.stringify(m);

/** A relayed message, if it's one of ours and well formed. */
export function parsePairMessage(data: string): PairMessage | null {
  if (data.length > MAX_GAME_DATA) return null;
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const k: unknown = Reflect.get(value, "k");
  if (k === "pair-stop") return { k };
  const e: unknown = Reflect.get(value, "e");
  if ((k === "pair-invite" || k === "pair-accept") && isTogetherId(e))
    return { k, e };
  return null;
}
