// Required physical venue for venue-gated `game`-relay messages. Used by
// RoomCore on the server so a client cannot initiate or accept a shared
// venue activity from outside that venue (or with a spoofed position), while
// leaving declines, cancels, in-progress messages, and room-wide invites open.
// Pure; imports only `src/game/` codecs.

import { parseBooth } from "../avatar/photoBooth.ts";
import { parsePairMessage, together } from "../dance/together.ts";
import { parseGalleryPot } from "../economy/consignSync.ts";
import { parseFightMessage } from "../fight/consent.ts";
import { parseDuetMessage } from "../karaoke/karaokeDuet.ts";
import type { RoomId } from "../core/roomTypes.ts";
import { parseRaceMessage } from "../speedway/friendRace.ts";
import { parseRideMessage } from "../travel/passenger.ts";

/**
 * The physical venue both players must occupy for a `game`-relay payload, or
 * null when the message is unrestricted (room-wide invites, non-venue emotes,
 * declines, cancels, in-progress updates, or unknown payloads).
 */
export function requiredGameVenue(data: string): RoomId | null {
  const duet = parseDuetMessage(data);
  if (duet) {
    return duet.k === "duet-ask" || duet.k === "duet-yes" ? "karaoke" : null;
  }
  const pair = parsePairMessage(data);
  if (pair) {
    if (
      (pair.k === "pair-invite" || pair.k === "pair-accept") &&
      "adult" in together(pair.e)
    )
      return "green-haze";
    return null;
  }
  const fight = parseFightMessage(data);
  if (fight) {
    return fight.k === "fight-invite" || fight.k === "fight-accept"
      ? "boxing-gym"
      : null;
  }
  if (parseGalleryPot(data)) return "gallery";
  const race = parseRaceMessage(data);
  if (race) {
    return race.k === "race-ask" ||
      race.k === "race-yes" ||
      race.k === "race-go"
      ? "speedway"
      : null;
  }
  const booth = parseBooth(data);
  if (booth) {
    return booth.k === "booth-invite" || booth.k === "booth-accept"
      ? "amusement-park"
      : null;
  }
  const ride = parseRideMessage(data);
  if (ride) {
    return ride.k === "ride-offer" || ride.k === "ride-accept" ? "city" : null;
  }
  return null;
}
