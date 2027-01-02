// Locality bridge between the streamed festival overlay and the single
// RoomAudio owner. Scene unmount clears cues, and only the occupied venue
// supplies a walk-in cue. Mix existing loop files and tracks on the same bus.
import { createStore } from "../../rooms/shared/store.ts";
import {
  FESTIVAL_SITES,
  festivalDecor,
  festivalSound,
  type DecorClock,
  type FestivalSite,
} from "../../../game/events/festivals/decor.ts";
import { ambienceFor, type AmbienceId } from "../../../audio/ambience.ts";
import type { ContentTier } from "../../../game/core/age.ts";
import type { Neighborhood } from "../../../game/city/layout.ts";
import type { RoomId } from "../../../game/core/roomTypes.ts";
import type { TrackId } from "../../../audio/proceduralJukebox.ts";

type Sound = FestivalSite["sound"];
type RoomCue = { room: RoomId | null; sound: Sound };
type FestivalCue = { bed?: AmbienceId; gain?: number; track?: TrackId };

export const cityFestivalAudio = createStore<{ sound: Sound }>({
  sound: undefined,
});

/** Standalone trips publish a room-local proximity cue. For small walk-ins,
 * RoomAudio instead resolves the sound directly from the occupied venue. */
export const roomFestivalAudio = createStore<RoomCue>({
  room: null,
  sound: undefined,
});

/** Existing licensed/local audio only. */
export function festivalAudioCue(sound: Sound): FestivalCue {
  if (sound === "fair")
    return { bed: "boardwalk", gain: 0.18, track: "carnival-calliope" };
  if (sound === "market") return { track: "canopy-lofi" };
  return {};
}

/** A stale locality store from another transport room cannot leak its sound
 * into the new room. Walk-ins use the same dated eligibility as their decor. */
export function roomFestivalCue({
  room,
  transportRoom,
  citySound,
  roomCue,
  clock,
  tier,
}: {
  room: RoomId;
  transportRoom: RoomId;
  citySound: Sound;
  roomCue: RoomCue;
  clock: DecorClock;
  tier: ContentTier;
}): FestivalCue {
  if (room === "city") return festivalAudioCue(citySound);
  if (transportRoom !== "city")
    return festivalAudioCue(roomCue.room === room ? roomCue.sound : undefined);
  if (
    !FESTIVAL_SITES.some(
      (site) =>
        site.sound &&
        site.location.kind === "room" &&
        site.location.room === room,
    )
  )
    return {};
  const location = { kind: "room", room } as const;
  return festivalAudioCue(
    festivalSound(festivalDecor(clock, tier, location), location),
  );
}

/** Resolve one music winner before computing file levels. Player-selected
 * radio/records and weekly nights retain priority; submersion suppresses
 * festival cues, and an existing louder ambience bed is never attenuated. */
export function festivalRoomMix({
  room,
  neighborhood,
  hour,
  inPark,
  submerged,
  pick,
  nightTrack,
  cue,
}: {
  room: RoomId;
  neighborhood: Neighborhood;
  hour: number;
  inPark: boolean;
  submerged: boolean;
  pick: TrackId | null | undefined;
  nightTrack: TrackId | null | undefined;
  cue: FestivalCue;
}): {
  override: TrackId | undefined;
  fileLevels: Partial<Record<AmbienceId, number>>;
} {
  const override = pick ?? nightTrack ?? (submerged ? undefined : cue.track);
  const fileLevels = ambienceFor(
    room,
    neighborhood,
    hour,
    inPark,
    submerged,
    Boolean(override),
  );
  if (!submerged && cue.bed && cue.gain !== undefined)
    fileLevels[cue.bed] = Math.max(fileLevels[cue.bed] ?? 0, cue.gain);
  return { override, fileLevels };
}
