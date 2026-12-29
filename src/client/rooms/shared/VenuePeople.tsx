// The staff and patrons of a dressed venue (game/social/venuePeople.ts): each a
// tappable TalkingNpc speaking from its role's lines, so a quiet room has
// people at their posts, waiting, browsing and chatting. Unlike `VenueFolk`
// (silent background) these talk when tapped.

import {
  VENUE_CONTEXT,
  VENUE_PEOPLE,
  type VenuePerson,
} from "../../../game/social/venuePeople.ts";
import type { DialogueContext } from "../../../game/dialogue/types.ts";
import type { RoomId } from "../../../game/rooms.ts";
import type { JSX } from "react";
import { TalkingNpc } from "./TalkingNpc.tsx";

/**
 * Draws every person `VENUE_PEOPLE` lists for `room`, each a tappable
 * TalkingNpc (full doll up front, cheap figure behind) that speaks as their
 * role in the room's context. Renders nothing for a room with no entry.
 */
export function VenuePeople({ room }: { room: RoomId }): JSX.Element {
  const context: DialogueContext = VENUE_CONTEXT[room] ?? {};
  const people: readonly VenuePerson[] = VENUE_PEOPLE[room] ?? [];
  return (
    <>
      {people.map((p): JSX.Element => (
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
