// Stage ownership during explicitly reserved annual festival sessions. The
// ordinary UTC weekly clock stays independent of the annual city date clock.
import { mayEnter, type ContentTier } from "../../core/age.ts";
import type { RoomId } from "../../core/roomTypes.ts";
import { nightsAt, type ClubNight } from "../events.ts";
import type { FestivalSession } from "./schedule.ts";

export type StageOwner =
  | { kind: "festival"; session: FestivalSession }
  | { kind: "weekly"; night: ClubNight }
  | { kind: "ordinary" };

/** An eligible active reservation wins for the same room and stage resource.
 * Priority, then session ID, resolves multiple reservations. When the festival
 * ends (or a preview resets), evaluate the existing weekly winner afresh. */
export function resolveStage(
  room: RoomId,
  weeklyNowMs: number,
  festivalNowMs: number,
  tier: ContentTier,
  activeSessions: readonly FestivalSession[],
): StageOwner {
  const session = activeSessions
    .filter(
      (s) =>
        s.status === "enabled" &&
        s.verified &&
        s.channel === "stage" &&
        s.location.kind === "room" &&
        s.location.room === room &&
        mayEnter(room, tier === "adult") &&
        (s.minimumTier === "teen" || tier === "adult") &&
        festivalNowMs >= s.startMs &&
        festivalNowMs < s.endMs,
    )
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))[0];
  if (session) return { kind: "festival", session };
  const night = nightsAt(room, weeklyNowMs)[0];
  return night ? { kind: "weekly", night } : { kind: "ordinary" };
}
