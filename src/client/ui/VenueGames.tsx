// Keyboard-accessible shortcuts to the current venue’s minigames.
import { hotspotsIn, type MinigameId } from "../../game/hotspots.ts";
import type { RoomId } from "../../game/rooms.ts";
import { nightClock } from "../city/eventClocks.ts";
import { useNight } from "../rooms/useNight.ts";

/** The keyboard route to each hotspot in this room, as plain buttons. */
export function VenueGames({
  room,
  onPlay,
}: {
  room: RoomId;
  onPlay: (game: MinigameId) => void;
}) {
  // a night's games show while it is on (the hook re-draws as it starts)
  useNight(room);
  const spots = hotspotsIn(room, nightClock());
  if (spots.length === 0) return null;
  return (
    <nav className="venue-games" aria-label="Games in this room">
      {spots.map((spot) => (
        <button key={spot.id} type="button" onClick={() => onPlay(spot.game)}>
          {spot.label}
        </button>
      ))}
    </nav>
  );
}
