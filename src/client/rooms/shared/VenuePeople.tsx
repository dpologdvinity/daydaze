// The staff and patrons of a dressed venue (game/venuePeople.ts): each a
// tappable TalkingNpc speaking from its role's lines, so a quiet room has
// people at their posts, waiting, browsing and chatting.

import { VENUE_CONTEXT, VENUE_PEOPLE } from "../../../game/venuePeople.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { TalkingNpc } from "./TalkingNpc.tsx";

export function VenuePeople({ room }: { room: RoomId }) {
  const context = VENUE_CONTEXT[room] ?? {};
  return (
    <>
      {(VENUE_PEOPLE[room] ?? []).map((p) => (
        <TalkingNpc
          key={p.seed}
          name={p.name}
          role={p.role}
          look={p.look}
          mood={p.mood}
          hold={p.hold}
          dance={p.move}
          at={p.at}
          rot={p.rot}
          seed={p.seed}
          figure={p.figure}
          context={context}
        />
      ))}
    </>
  );
}
