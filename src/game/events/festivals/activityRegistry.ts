// Festival challenges use the permanent venue's minigame rules. This registry
// describes entry, target, time and result validation independently of UI,
// the calendar and the later passport/reward transaction.
import type { ContentTier } from "../../core/age.ts";
import type { RoomId } from "../../core/roomTypes.ts";
import { BALLS, RINGS, total, type Ring } from "../../minigames/skeeBall.ts";
import type { FestivalId, FestivalReference } from "./ids.ts";

/** Local score validation does not authorize a competitive server result. */
export type FestivalActivityDefinition = Readonly<{
  id: string;
  festivalId: FestivalId;
  title: string;
  room: RoomId;
  minimumTier: ContentTier;
  /** When specified, admission is limited to this reserved session. */
  sessionId?: string;
  round: {
    kind: "score";
    target: number;
    validate: (result: unknown) => number | null;
  };
  maximumRoundMs: number;
  rewardPolicy: "first-qualified";
}>;

/** Require the existing game to have all nine legitimate ring scores. */
function skeeScore(result: unknown): number | null {
  if (
    typeof result !== "object" ||
    result === null ||
    !("rolls" in result) ||
    !Array.isArray(result.rolls) ||
    result.rolls.length !== BALLS
  )
    return null;
  const rolls: readonly unknown[] = result.rolls;
  const valid: Ring[] = [];
  for (const value of rolls) {
    const ring = RINGS.find((candidate) => candidate === value);
    if (ring === undefined) return null;
    valid.push(ring);
  }
  return total({ rolls: valid });
}

/** First challenge uses the existing arcade lane, controls and sound cues. */
export const FESTIVAL_ACTIVITIES: readonly FestivalActivityDefinition[] = [
  {
    id: "fair-skee-ball",
    festivalId: "boardwalk-fair",
    title: "Summer fair Skee-Ball challenge",
    room: "boardwalk-arcade",
    minimumTier: "teen",
    round: { kind: "score", target: 180, validate: skeeScore },
    maximumRoundMs: 120_000,
    rewardPolicy: "first-qualified",
  },
];

/** Calendar references come from the activity registry so IDs/tier gates agree. */
export function activityReferencesFor(
  festivalId: FestivalId,
): FestivalReference[] {
  return FESTIVAL_ACTIVITIES.filter((a) => a.festivalId === festivalId).map(
    (a) => ({ id: a.id, minimumTier: a.minimumTier }),
  );
}
