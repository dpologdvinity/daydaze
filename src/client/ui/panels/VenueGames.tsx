// Keyboard-accessible shortcuts to venue activities: the room's minigame
// hotspots as plain buttons (the same games the player can walk up to in the
// 3D room), listed in the dock's right-hand nav by `hud/Overlay.tsx`. The
// hotspot data is in `src/game/hotspots.ts`.
import { hotspotsIn, type MinigameId } from "../../../game/hotspots.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { booth, requestBoothVisit } from "../../net/photoBoothStore.ts";
import { nightClock } from "../../city/events/eventClocks.ts";
import { useNight } from "../../rooms/nightlife/useNight.ts";

// Photo-booth shortcut, hidden while the booth sheet is already open.
function BoothVisitButton() {
  const { open } = booth.use();
  return open ? null : (
    <button type="button" onClick={requestBoothVisit}>
      Visit photo booth
    </button>
  );
}

/**
 * The keyboard route to each hotspot in this room, as plain buttons;
 * `onPlay` opens the game. Renders nothing when the room has no games right
 * now. Games tied to a club night appear only while that night is on.
 */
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
      {room === "amusement-park" && <BoothVisitButton />}
      {spots.map((spot) => (
        <button key={spot.id} type="button" onClick={() => onPlay(spot.game)}>
          {spot.label}
        </button>
      ))}
    </nav>
  );
}
