// The standing conversations of a venue (game/chatSpots.ts): each spot a
// ChatGroup of street-looking people, dressed from the street wardrobe.

import { isServiceId } from "../../../game/city/crowd/schedules.ts";
import { useServiceStatus } from "../../city/weather/daylight.ts";
import { CHAT_SPOTS } from "../../../game/chatSpots.ts";
import { ambientLook } from "../../../game/city/crowd/streetLook.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { ChatGroup } from "./ChatGroup.tsx";

export function VenueChats({ room }: { room: RoomId }) {
  const closed = useServiceStatus(isServiceId(room) ? room : null);
  if (closed) return <></>;
  return (
    <>
      {(CHAT_SPOTS[room] ?? []).map((spot) => (
        <ChatGroup
          key={`${spot.at}`}
          at={spot.at}
          seed={spot.seed}
          looks={Array.from({ length: spot.size }, (_, m) =>
            ambientLook(spot.seed, m),
          )}
          turn={(spot.seed % 7) * 0.9}
        />
      ))}
    </>
  );
}
