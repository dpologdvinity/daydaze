// Parties over the room's game relay (rules and codec in src/game/social/party.ts):
// the store the UI reads, invites and answers, and the trip. When the leader
// goes through a door, useOnlineRoom calls `beforeTravel` while the session
// is still in the old copy: the leader picks the next copy and tells every
// member; a member who heads off alone leaves the party. Members follow with
// the same `joinCopy` a "Go to friend" uses. Messages arrive as the sender's
// `from` id (set by the server) plus a payload that `parsePartyMessage`
// validates; each handler then checks the sender's role (a join only counts
// from someone you asked, a go only from your leader) before acting. The
// panel is `PartyPanel.tsx`.

import { mayEnter } from "../../game/core/age.ts";
import {
  encodeParty,
  MAX_PARTY,
  parsePartyMessage,
  partyCanGo,
  type PartyMessage,
} from "../../game/social/party.ts";
import { ROOMS, type RoomId } from "../../game/rooms.ts";
import { ADULT_OK } from "../adult.ts";
import { createStore } from "../rooms/shared/store.ts";
import { friends, friendship, refreshFriends } from "./friends.ts";
import { joinCopy, onlineSession } from "./session.ts";
import { peerCard } from "./peerCard.ts";

/** A player as the party UI shows them: network id and display name. */
type Who = { id: string; name: string };

/** The party state both the panel and the room hook read. */
export const party = createStore<{
  leader: string | null;
  members: Who[];
  invite: Who | null;
  asked: Who[];
  going: { room: RoomId; copy: number } | null;
  note: string;
}>({
  /** The leader's id (yours when you lead); null outside a party. */
  leader: null,
  /** Everyone else in it: the members when you lead, the leader when not. */
  members: [],
  /** A friend asked you to join. */
  invite: null,
  /** Friends you asked, waiting on their answer. */
  asked: [],
  /** Where the leader just went, until you've followed. */
  going: null,
  note: "",
});

/** Sends a party message to one player in the room copy; false when it could
 * not be sent (offline, or they are gone). */
const send = (to: string, m: PartyMessage) =>
  onlineSession()?.sendGame(to, encodeParty(m)) ?? false;

/** The name of someone in the room copy, or "Guest" if they are not there. */
const nameOf = (id: string) =>
  onlineSession()?.remotePlayers.get(id)?.name ?? "Guest";

/** Your own network id, or null before the session has an identity. */
const myId = () => onlineSession()?.identity()?.id ?? null;

/** Whether you lead a party (`leader` is set only while it has members). */
const leading = () => {
  const s = party.get();
  return s.leader !== null && s.leader === myId();
};

/** Whether you are a member of someone else's party. */
const following = () => {
  const s = party.get();
  return s.leader !== null && s.leader !== myId();
};

/** Clears the party (pending invites stay) and shows `note`. */
const disband = (note: string) =>
  party.set({ leader: null, members: [], going: null, note });

/** `party-invite`: show it only for an unmuted friend while you are free;
 * everyone else gets a polite `party-leave` (a decline). */
async function onInvite(from: string) {
  const s = party.get();
  // a muted player's invites never show; someone in a party says no
  if (peerCard.get().mutes.includes(from) || s.leader !== null) {
    send(from, { k: "party-leave" });
    return;
  }
  // parties are for friends: check against a fresh list
  await refreshFriends();
  // re-read after the await: another party or mute may have started in flight
  const after = party.get();
  // already joined this sender's party while refreshing: do not send leave
  if (after.leader === from) return;
  if (
    peerCard.get().mutes.includes(from) ||
    after.leader !== null ||
    (after.invite !== null && after.invite.id !== from) ||
    friendship(friends.get().list, from) !== "friend"
  ) {
    send(from, { k: "party-leave" });
    return;
  }
  party.set({ invite: { id: from, name: nameOf(from) } });
}

/** `party-join`: counts only from someone you asked, while you lead or are
 * free, and while there is room (`MAX_PARTY` includes you). */
function onJoin(from: string) {
  const s = party.get();
  const asked = s.asked.find((a) => a.id === from);
  const me = myId();
  if (!asked || !me || (s.leader !== null && s.leader !== me)) {
    send(from, { k: "party-leave" });
    return;
  }
  if (s.members.length + 1 >= MAX_PARTY) {
    send(from, { k: "party-leave" });
    party.set({ asked: s.asked.filter((a) => a.id !== from) });
    return;
  }
  party.set({
    leader: me,
    members: [...s.members, asked],
    asked: s.asked.filter((a) => a.id !== from),
    note: `${asked.name} joined your party.`,
  });
}

/** `party-leave` (or that player left the room copy): withdraws their
 * invite, answers an ask with "not now", removes a member from your party, or
 * ends the party if your leader left. */
function onLeave(from: string) {
  const s = party.get();
  if (s.invite?.id === from) party.set({ invite: null });
  const asked = s.asked.find((a) => a.id === from);
  if (asked)
    party.set({
      asked: s.asked.filter((a) => a.id !== from),
      note: `${asked.name} said not now.`,
    });
  if (leading() && s.members.some((m) => m.id === from)) {
    const left = s.members.find((m) => m.id === from)?.name ?? "Someone";
    const members = s.members.filter((m) => m.id !== from);
    party.set({
      members,
      leader: members.length ? s.leader : null,
      note: `${left} left the party.`,
    });
  } else if (following() && s.leader === from) disband("The party broke up.");
}

/** `party-go` from your leader: follow into `room` copy `copy`. Refused (and
 * the party left) if you may not enter that room; the same room in another
 * copy is a plain copy switch, anything else a trip via `go`. */
function onGo(
  from: string,
  room: RoomId,
  copy: number,
  go: (room: RoomId) => void,
) {
  const s = party.get();
  if (!following() || s.leader !== from) return;
  if (!mayEnter(room, ADULT_OK)) {
    send(from, { k: "party-leave" });
    disband(`You couldn't follow into ${ROOMS[room].name}.`);
    return;
  }
  party.set({ going: { room, copy } });
  const session = onlineSession();
  // the same room, another copy: no trip, just a switch
  if (session?.room()?.roomId === room) {
    party.set({ going: null });
    void session.switchCopy(copy);
    return;
  }
  joinCopy.room = room;
  joinCopy.copy = copy;
  go(room);
}

/**
 * Starts listening to the room's game relay for party messages; `go` takes
 * the player to a room (App's travel). Returns the unsubscribe.
 */
export function listenForParty(go: (room: RoomId) => void): () => void {
  const session = onlineSession();
  if (!session) return () => {};
  const offs = [
    session.on("game", ({ from, data }) => {
      const m = parsePartyMessage(data);
      if (!m) return;
      if (m.k === "party-invite") void onInvite(from);
      else if (m.k === "party-join") onJoin(from);
      else if (m.k === "party-leave") onLeave(from);
      else onGo(from, m.room, m.copy, go);
    }),
    // someone who leaves the copy is gone from the party, unless it's the
    // leader on the way to where you're following
    session.on("leave", (id) => {
      const s = party.get();
      if (following() && s.leader === id && s.going) return;
      onLeave(id);
    }),
  ];
  return () => offs.forEach((off) => off());
}

/** Asks a friend in this room copy to join your party. */
export function inviteToParty(id: string, name: string): void {
  const s = party.get();
  if (following()) {
    party.set({ note: "Only the party's leader can invite." });
    return;
  }
  if (s.members.length + 1 >= MAX_PARTY) {
    party.set({ note: "Your party is full." });
    return;
  }
  if (s.asked.some((a) => a.id === id) || s.members.some((m) => m.id === id))
    return;
  if (send(id, { k: "party-invite" }))
    party.set({ asked: [...s.asked, { id, name }], note: "" });
}

/** Answers the invite on screen. */
export function answerParty(yes: boolean): void {
  const invite = party.get().invite;
  if (!invite) return;
  if (!yes) {
    send(invite.id, { k: "party-leave" });
    party.set({ invite: null });
    return;
  }
  if (!send(invite.id, { k: "party-join" })) return;
  party.set({
    invite: null,
    leader: invite.id,
    members: [invite],
    note: `You're in ${invite.name}'s party.`,
  });
}

/** Leaves the party (a leader leaving ends it for everyone). */
export function leaveParty(): void {
  for (const m of party.get().members) send(m.id, { k: "party-leave" });
  disband("You left the party.");
}

/**
 * Called by useOnlineRoom before joining `room`, while still in the old
 * copy. Returns the copy to join, if the party decided it: a member returns
 * the copy their leader announced, a leader returns the copy it picked (after
 * telling every member). Undefined means no party decision. A member heading
 * somewhere else leaves the party.
 */
export async function beforeTravel(room: RoomId): Promise<number | undefined> {
  const s = party.get();
  if (following()) {
    if (s.going?.room === room) {
      party.set({ going: null });
      return s.going.copy;
    }
    // heading off alone: leave the party on the way out
    leaveParty();
    return undefined;
  }
  if (!leading() || !s.members.length) return undefined;
  if (!partyCanGo(room)) {
    party.set({ note: "Your party waits outside." });
    return undefined;
  }
  const copy = await onlineSession()?.pickCopy(room);
  if (!copy) return undefined;
  // Re-read the party list after awaiting pickCopy so joins/leaves are respected.
  for (const m of party.get().members)
    send(m.id, { k: "party-go", room, copy });
  return copy;
}
