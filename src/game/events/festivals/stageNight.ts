// Presentation for the annual costume gala and the ordinary weekly program.
// The resolver owns stage precedence; consumers share this presentation when
// selecting venue music, decor, dialogue and the current venue event.
import type { ContentTier } from "../../core/age.ts";
import type { RoomId } from "../../core/roomTypes.ts";
import type { ClubNight } from "../events.ts";
import { FESTIVALS } from "./registry.ts";
import {
  activeFestivals,
  eligibleSessions,
  type FestivalSession,
} from "./schedule.ts";
import { resolveStage } from "./stage.ts";

export type StageNight = Pick<
  ClubNight,
  "label" | "track" | "color" | "decor"
> & {
  id: ClubNight["id"] | "halloween-night";
  situation: ClubNight["situation"] | null;
  session?: FestivalSession;
};

// Halloween owns a single stage only. Keep the definition lookup out of room
// render loops; other annual programs can add their own presentation here.
const HALLOWEEN = FESTIVALS.filter((f) => f.id === "halloween-night");

/** A room's current stage presentation. The annual clock may be pinned for
 * visual preview, while the weekly clock remains independent. */
export function stageNight(
  room: RoomId,
  weeklyMs: number,
  festivalMs: number,
  tier: ContentTier,
): StageNight | null {
  const sessions =
    room === "velvet-room"
      ? activeFestivals(festivalMs, tier, HALLOWEEN).flatMap((occurrence) =>
          eligibleSessions(occurrence, tier, HALLOWEEN),
        )
      : [];
  const owner = resolveStage(room, weeklyMs, festivalMs, tier, sessions);
  if (owner.kind === "festival")
    return {
      id: "halloween-night",
      label: "Halloween costume gala",
      track: "warehouse-acid",
      color: "#ff7b24",
      decor: "lanterns",
      // Existing venue-specific tapped dialogue remains available until the
      // owner supplies the dedicated Halloween host situation's authored bank.
      situation: null,
      session: owner.session,
    };
  return owner.kind === "weekly" ? owner.night : null;
}

/** A festival reservation owns its dialogue context too. Ordinary Pride
 * dialogue retains its existing precedence over weekly nights elsewhere. */
export function stageSituation(
  program: StageNight | null,
  prideOn: boolean,
): ClubNight["situation"] | null {
  if (program?.session) return program.situation;
  return prideOn ? "event-pride-night" : (program?.situation ?? null);
}
