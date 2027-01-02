// Locality bridge between the streamed city overlay and the single RoomAudio
// owner. A city scene unmount clears its cue; room cues use the actual venue.
import { createStore } from "../../rooms/shared/store.ts";
import type { FestivalSite } from "../../../game/events/festivals/decor.ts";
import type { AmbienceId } from "../../../audio/ambience.ts";
import type { RoomId } from "../../../game/core/roomTypes.ts";
import type { TrackId } from "../../../audio/proceduralJukebox.ts";

export const cityFestivalAudio = createStore<{ sound: FestivalSite["sound"] }>({
  sound: undefined,
});

/** Standalone trips publish a room-local proximity cue. For small walk-ins,
 * RoomAudio can instead resolve the sound directly from the occupied venue. */
export const roomFestivalAudio = createStore<{
  room: RoomId | null;
  sound: FestivalSite["sound"];
}>({ room: null, sound: undefined });

/** Existing licensed/local audio only. A cue can add a bed or supply a music
 * option; RoomAudio still owns mute, playback, crossfades and weekly priority. */
export function festivalAudioCue(sound: FestivalSite["sound"]): {
  bed?: AmbienceId;
  gain?: number;
  track?: TrackId;
} {
  if (sound === "fair")
    return { bed: "boardwalk", gain: 0.18, track: "carnival-calliope" };
  if (sound === "market") return { track: "canopy-lofi" };
  return {};
}
