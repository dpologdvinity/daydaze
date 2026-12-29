// The Friends panel: account controls, room copies, the strict chat setting,
// and friend lists (incoming; friends with where they are, a way to go to
// them and a visit to their place; sent). Refreshes every 20 seconds while
// open; renders nothing offline.

import { Panel } from "../ui/kit/index.ts";
import { useEffect, type Dispatch, type JSX, type SetStateAction } from "react";
import type { SaveV1 } from "../../game/save.ts";
import { AccountPanel } from "./AccountPanel.tsx";
import { RoomCopies } from "./RoomCopies.tsx";
import { ReportsPanel } from "./ReportsPanel.tsx";
import { ROOMS, type RoomId } from "../../game/rooms.ts";
import { mayEnter } from "../../game/core/age.ts";
import type { Spawn } from "../../game/core/roomTypes.ts";
import { ADULT_OK } from "../adult.ts";
import { friends, refreshFriends } from "./friends.ts";
import { friendTrip } from "../../net/friends.ts";
import { joinCopy, onlineSession } from "./online.ts";
import { visitFriend } from "./home.ts";

/** Milliseconds between friend-list refreshes while the panel is open. */
const REFRESH_MS = 20_000;

/** Where to show a friend: their walk-in venue, except an 18+ one this
 * player's tier can't enter, which falls back to the city room it sits in. */
function shownVenue({ roomId, venue }: { roomId: RoomId; venue?: RoomId }) {
  return venue && mayEnter(venue, ADULT_OK) ? venue : roomId;
}

/** Your friends and where they are, with a way to go to them, and the
 * requests waiting on you or on them. `onGo` travels to a room (App's
 * travel); `strictChat`/`onStrictChat` are the chat filter setting; `save`
 * and `onSave` go on to the account form. Open state lives in the `friends`
 * store, so other buttons can open it. */
export function FriendsPanel({
  onGo,
  strictChat,
  onStrictChat,
  save,
  onSave,
}: {
  onGo: (room: RoomId, spawn?: Spawn) => void;
  /** Mask swearing in others' chat, not just slurs. */
  strictChat: boolean;
  onStrictChat: (on: boolean) => void;
  save: SaveV1;
  onSave: Dispatch<SetStateAction<SaveV1>>;
}): JSX.Element | null {
  const { open, list } = friends.use();
  useEffect(() => {
    if (!open) return;
    void refreshFriends();
    const id = window.setInterval(() => void refreshFriends(), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [open]);
  const session = onlineSession();
  if (!open || !session) return null;
  // click handlers can't await: refresh when the call settles, and a failed
  // call just leaves the list as it was
  const act = (done: Promise<boolean>): void => {
    void done.then(() => refreshFriends()).catch(() => undefined);
  };
  return (
    <Panel
      title="Friends"
      onClose={() => friends.set({ open: false })}
      closeLabel="Close"
      className="home-panel friends-panel"
      aria-label="Friends"
    >
      <AccountPanel save={save} onSave={onSave} />
      <RoomCopies />
      <ReportsPanel />
      <label className="friends-setting">
        <input
          type="checkbox"
          checked={strictChat}
          onChange={(e) => onStrictChat(e.target.checked)}
        />{" "}
        Strict chat filter: hide swearing too
      </label>
      {!list ? (
        <p>Looking for your friends…</p>
      ) : list.friends.length + list.incoming.length + list.sent.length ===
        0 ? (
        <p>
          No friends yet. Tap someone's name and choose Add friend: once you've
          both asked, you're friends.
        </p>
      ) : null}
      {list && list.incoming.length > 0 && (
        <ul aria-label="Friend requests">
          {list.incoming.map((p) => (
            <li key={p.id}>
              <span>{p.name} wants to be friends</span>
              <button type="button" onClick={() => act(session.friend(p.id))}>
                Accept
              </button>
              <button type="button" onClick={() => act(session.unfriend(p.id))}>
                Decline
              </button>
            </li>
          ))}
        </ul>
      )}
      {list && list.friends.length > 0 && (
        <ul aria-label="Your friends">
          {list.friends.map((f) => (
            <li key={f.id}>
              <span>
                {f.name}:{" "}
                {f.room
                  ? `${ROOMS[shownVenue(f.room)].name} #${f.room.copy}`
                  : "offline"}
              </span>
              {f.room && (
                <button
                  type="button"
                  onClick={() => {
                    const at = f.room;
                    if (!at) return;
                    friends.set({ open: false });
                    const trip = friendTrip(
                      session.room()?.roomId,
                      at,
                      shownVenue(at),
                    );
                    if (!trip.switchCopy) {
                      joinCopy.room = at.roomId;
                      joinCopy.copy = at.copy;
                    }
                    const { travel } = trip;
                    // a friend inside a walk-in lands inside its doorway
                    const go = () => travel && onGo(travel.room, travel.spawn);
                    if (trip.switchCopy)
                      void session
                        .switchCopy(at.copy)
                        .then((out) => out.ok && go());
                    else go();
                  }}
                >
                  Go to {f.name}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  friends.set({ open: false });
                  visitFriend({ id: f.id, name: f.name });
                }}
              >
                Visit {f.name}&apos;s place
              </button>
            </li>
          ))}
        </ul>
      )}
      {list && list.sent.length > 0 && (
        <ul aria-label="Requests you sent">
          {list.sent.map((p) => (
            <li key={p.id}>
              <span>Asked {p.name}</span>
              <button type="button" onClick={() => act(session.unfriend(p.id))}>
                Take back
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
