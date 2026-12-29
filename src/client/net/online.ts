// Creates the one `OnlineSession` and keeps it joined to the player's current
// room; everything else in `net/` reaches the server through it.
import { useEffect, useRef } from "react";
import { refreshAccount } from "./account.ts";
import type { Look } from "../../game/avatar/look.ts";
import { SOLO_ROOMS, type RoomId } from "../../game/rooms.ts";
import { beforeTravel } from "./party.ts";
import { enterApartment, homeVisit } from "./home.ts";
import type { HomeSave } from "../../game/home/home.ts";
import { onlineSession, joinCopy, startSession } from "./session.ts";

export { ONLINE, onlineSession, joinCopy } from "./session.ts";

/** Serializes async room transitions so fast room changes cannot finish out
 * of order, and runs `onUnmount` only when no newer transition replaced it. */
export function createRoomTransitionRunner() {
  let queue: Promise<void> = Promise.resolve();
  let generation = 0;
  return {
    start(
      task: (isLive: () => boolean) => Promise<void>,
      onUnmount: () => void,
    ): () => void {
      const id = ++generation;
      const isLive = () => generation === id;
      queue = queue
        .then(() => {
          if (!isLive()) return;
          return task(isLive);
        })
        .catch(() => {
          // Keep later transitions running even if one attempt rejects.
        });
      return () => {
        if (generation !== id) return;
        const cleanupGen = ++generation;
        queue = queue
          .then(() => {
            // Skip leaving when a newer room change or StrictMode remount ran.
            if (generation === cleanupGen) onUnmount();
          })
          .catch(() => {
            // Keep the queue alive for future mounts.
          });
      };
    },
  };
}

const roomTransitions = createRoomTransitionRunner();

/** Keeps the session in the room the player is in, wearing their look; at
 * home, it also keeps the apartment's layout (`home`) current online.
 *
 * Does nothing when offline (`onlineSession()` is null). Rooms in
 * `SOLO_ROOMS` leave the session's room instead of joining a copy. A look
 * change updates the look in place and never rejoins. Joining is async (it
 * waits for the session to start and for any party to announce the move), so
 * each run checks `live` after every await and bails once the room changed or
 * the component unmounted. */
export function useOnlineRoom(room: RoomId, look: Look, home: HomeSave) {
  const session = onlineSession();
  // the look and layout as of now, for joining; a change alone never rejoins
  const latestLook = useRef(look);
  const latestHome = useRef(home);
  // a new visit (or the end of one) while in the apartment re-enters it
  const visitingId = homeVisit.use().owner?.id ?? null;
  useEffect(() => {
    latestLook.current = look;
    latestHome.current = home;
  }, [look, home]);
  // join (and rejoin on each room change) once the session has an identity
  useEffect(() => {
    if (!session) return;
    return roomTransitions.start(
      async (isLive) => {
        await startSession(session);
        if (!isLive()) return;
        refreshAccount();
        // only the live run takes the friend's copy: StrictMode's first,
        // discarded run must not use it up
        if (!isLive() || !session.identity()) return;
        const copy = joinCopy.room === room ? joinCopy.copy : undefined;
        joinCopy.room = null;
        // still in the old copy: a party leader tells the members where to
        // follow, and a member heading off alone leaves the party
        const partyCopy = await beforeTravel(room);
        if (!isLive()) return;
        // an apartment is its owner's own copy: yours, or a friend's you visit
        if (room === "apartment")
          await enterApartment(latestHome.current, latestLook.current);
        // the cells: nobody else's copy to join
        else if (SOLO_ROOMS.has(room)) session.leaveRoom();
        else
          await session.joinRoom(room, latestLook.current, partyCopy ?? copy);
      },
      () => {
        session.leaveRoom();
      },
    );
  }, [session, room, visitingId]);
  useEffect(() => {
    session?.setLook(look);
  }, [session, look]);
  // at your own place, every change to the layout (the door, a new chair)
  // goes out to your apartment copy
  useEffect(() => {
    if (room === "apartment" && !homeVisit.get().owner) session?.sendHome(home);
  }, [session, room, home]);
}
