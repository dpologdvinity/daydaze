// Game-show night's host and floor pad: while the night is on in the venue
// that runs it, a host stands on the deck (tap for a line from the night's
// host bank) with a glowing pad in front that opens Buzzer & Wheel. The layout
// is in src/game/events/gameShowNight.ts.

import { hotspotsIn, type MinigameId } from "../../../game/hotspots.ts";
import { GAME_SHOW_HOSTS } from "../../../game/events/gameShowNight.ts";
import type { Look } from "../../../game/avatar/look.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { nightClock } from "../../city/events/eventClocks.ts";
import { useNight } from "../nightlife/useNight.ts";
import { GamePad } from "./GamePad.tsx";
import { TalkingNpc } from "./TalkingNpc.tsx";

/** The host's fixed look, the same in every venue. */
const HOST_LOOK: Look = {
  skin: "#94603f",
  hairStyle: "waves",
  hairColor: "#1c1210",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#e0334c",
  shadow: "#5e3a24",
};

/**
 * The game-show host and pad for `room`, or nothing when the night is off or
 * the room does not run it (no entry in `GAME_SHOW_HOSTS`). Host `at` is [x, z]
 * and `rot` a yaw, per `gameShowNight.ts`. `onGame` is called with the pad's
 * minigame.
 */
export function GameShowHost({
  room,
  onGame,
}: {
  room: RoomId;
  onGame: (game: MinigameId) => void;
}) {
  const night = useNight(room);
  const host = GAME_SHOW_HOSTS[room];
  if (!host || night?.id !== "game-show-night") return null;
  return (
    <>
      <TalkingNpc
        name="Game-show host"
        role="dj"
        afterHours
        look={HOST_LOOK}
        mood="idle"
        at={[host.at[0], 0, host.at[1]]}
        rot={host.rot}
        seed={702}
        context={{ venue: room }}
      />
      {hotspotsIn(room, nightClock()).map((spot) => (
        <GamePad key={spot.id} spot={spot} onGame={onGame} />
      ))}
    </>
  );
}
