// The friends list as GET /api/friends sends it: mutual friends with the room
// copy they're in (null when offline), requests waiting on you, and requests
// you've sent. Shared by the Worker, which builds it, and the client, which
// validates it. Pure; part of src/net, below the API in client/api.ts.
import { walkInArrival } from "../game/city/buildings/walkIns.ts";
import { isRoomId, type RoomId } from "../game/rooms.ts";
import type { Spawn } from "../game/core/roomTypes.ts";
import { isValidDisplayName } from "../game/save.ts";
import { isNetworkId } from "./networkProtocol.ts";

/** `venue` is the walk-in venue inside that room (the city), when in one. */
export type FriendRoom = { roomId: RoomId; copy: number; venue?: RoomId };
/** A mutual friend; `room` is null when they are offline. */
export type Friend = { id: string; name: string; room: FriendRoom | null };
/** The whole reply: mutual friends, requests to you, requests you sent. */
export type Friends = {
  friends: Friend[];
  incoming: { id: string; name: string }[];
  sent: { id: string; name: string }[];
};

/** What "Go to friend" does: switch room copy, then travel (with a spawn). */
export type FriendTrip = {
  /** The player is already in the friend's room, so a copy switch is enough to meet. */
  switchCopy: boolean;
  /** Where to travel, if anywhere: a walk-in's doorway when the friend is inside one. */
  travel?: { room: RoomId; spawn?: Spawn };
};

/**
 * The trip to a friend. `here` is the player's current room and `venue` the
 * place to show for the friend (their walk-in, or the room). In the same
 * room only the copy changes, unless the friend is inside a walk-in: then the
 * player is also put inside its doorway.
 */
export function friendTrip(
  here: RoomId | undefined,
  at: FriendRoom,
  venue: RoomId,
): FriendTrip {
  const spawn = walkInArrival(at.roomId, venue);
  const travel = spawn ? { room: at.roomId, spawn } : { room: at.roomId };
  if (here !== at.roomId) return { switchCopy: false, travel };
  return spawn ? { switchCopy: true, travel } : { switchCopy: true };
}

/** At most this many of each list go out, so one reply stays small. */
export const MAX_FRIENDS = 200;

/**
 * Sorts requests into mutual friends, incoming and sent. Players without a
 * name (a guest whose session ended) are gone and drop out.
 */
export function friendLists(
  sentTo: readonly string[],
  receivedFrom: readonly string[],
  names: ReadonlyMap<string, string>,
  rooms: ReadonlyMap<string, FriendRoom>,
): Friends {
  const sent = new Set(sentTo);
  const received = new Set(receivedFrom);
  const named = (id: string) => {
    const name = names.get(id);
    return name ? [{ id, name }] : [];
  };
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name);
  return {
    friends: [...sent]
      .filter((id) => received.has(id))
      .flatMap(named)
      .map((f) => ({ ...f, room: rooms.get(f.id) ?? null }))
      .sort(byName)
      .slice(0, MAX_FRIENDS),
    incoming: [...received]
      .filter((id) => !sent.has(id))
      .flatMap(named)
      .sort(byName)
      .slice(0, MAX_FRIENDS),
    sent: [...sent]
      .filter((id) => !received.has(id))
      .flatMap(named)
      .sort(byName)
      .slice(0, MAX_FRIENDS),
  };
}

/** An object's entries as a Map (empty for non-objects), so lookups stay typed unknown. */
function fields(value: unknown): Map<string, unknown> {
  return new Map(
    typeof value === "object" && value !== null ? Object.entries(value) : [],
  );
}

function person(value: unknown): { id: string; name: string } | null {
  const f = fields(value);
  const id = f.get("id");
  const name = f.get("name");
  return isNetworkId(id) && isValidDisplayName(name) ? { id, name } : null;
}

/** A friend's room: null (offline), a FriendRoom, or undefined when malformed. Copy numbers run 1-99. */
function room(value: unknown): FriendRoom | null | undefined {
  if (value === null) return null;
  const f = fields(value);
  const roomId = f.get("roomId");
  const copy = f.get("copy");
  const venue = f.get("venue");
  if (
    !isRoomId(roomId) ||
    !Number.isInteger(copy) ||
    Number(copy) < 1 ||
    Number(copy) > 99
  )
    return undefined;
  if (venue === undefined) return { roomId, copy: Number(copy) };
  return isRoomId(venue) ? { roomId, copy: Number(copy), venue } : undefined;
}

/** A bounded list of {id, name}; null if too long or any entry is malformed. */
function people(value: unknown): { id: string; name: string }[] | null {
  if (!Array.isArray(value) || value.length > MAX_FRIENDS) return null;
  const out = value.map(person);
  return out.every((p) => p !== null)
    ? out.flatMap((p) => (p ? [p] : []))
    : null;
}

/** A friends reply off the wire, or null if any part of it is off. */
export function parseFriends(value: unknown): Friends | null {
  const f = fields(value);
  const list = f.get("friends");
  const incoming = people(f.get("incoming"));
  const sent = people(f.get("sent"));
  if (!Array.isArray(list) || list.length > MAX_FRIENDS || !incoming || !sent)
    return null;
  const friends: Friend[] = [];
  for (const entry of list) {
    const p = person(entry);
    const at = room(fields(entry).get("room"));
    if (!p || at === undefined) return null;
    friends.push({ ...p, room: at });
  }
  return { friends, incoming, sent };
}
