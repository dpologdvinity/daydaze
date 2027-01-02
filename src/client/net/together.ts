// Paired emotes with another online player (slow dance and friends): the
// invite, answer and stop handshake over the room's game relay, and the pairUp
// store the UI reads. The asker leads and the one who accepts follows. Invites
// from muted players, or while already paired, are answered with an automatic
// pair-stop.

import { activeTier } from "../../game/core/age.ts";
import type { CoupleRole } from "../../game/dance/couple.ts";
import {
  encodePair,
  parsePairMessage,
  availableTogether,
  together,
  type PairMessage,
  type TogetherId,
} from "../../game/dance/together.ts";
import { take } from "../effects/high.ts";
import { triggerSmoke } from "../effects/smokeEffect.ts";
import { createStore } from "../rooms/shared/store.ts";
import { onlineSession } from "./session.ts";
import { peerCard } from "./peerCard.ts";
import { localVenue, peerVenue } from "./peerVenue.ts";

/** A pending or running pairing: the other player and the emote. */
type Ask = { id: string; name: string; e: TogetherId };

/** An emote with another player: an invite either way, then the pose. */
export const pairUp = createStore<{
  invite: Ask | null;
  asked: Ask | null;
  pair: (Ask & { role: CoupleRole; placed: boolean }) | null;
  note: string;
}>({
  /** Someone asked you. */
  invite: null,
  /** You asked someone, and they haven't answered. */
  asked: null,
  /** Doing it now. `placed` is set once the follow has stepped into place. */
  pair: null,
  note: "",
});

/** Sends a pair message to one player; falsy when it could not be sent. */
const send = (to: string, m: PairMessage) =>
  onlineSession()?.sendGame(to, encodePair(m));

/** The name of someone in the room copy, or "Guest". */
const nameOf = (id: string) =>
  onlineSession()?.remotePlayers.get(id)?.name ?? "Guest";

/** Whether emote `e` is on offer here: at this tier and in this physical
 * venue (the 18+ joint pass requires both players in Green Haze). */
const offered = (e: TogetherId, peerId?: string) => {
  const session = onlineSession();
  const here = localVenue(session) ?? "city";
  if (!availableTogether(activeTier(), here).some((x) => x.id === e))
    return false;
  if (
    peerId !== undefined &&
    "adult" in together(e) &&
    peerVenue(session, peerId) !== "green-haze"
  )
    return false;
  return true;
};

/** Passing the joint: each of the two takes a puff when it starts (`take` does
 * nothing at 13+, and the smoke is theirs alone). */
function puff(e: TogetherId) {
  if (e === "pass-joint" && take("joint")) triggerSmoke("joint");
}

/** Starts listening to the room's game relay; returns the unsubscribe. */
export function listenForPairs(): () => void {
  const session = onlineSession();
  if (!session) return () => {};
  const offs = [
    session.on("game", ({ from, data }) => {
      const m = parsePairMessage(data);
      if (!m) return;
      const s = pairUp.get();
      if (m.k === "pair-invite") {
        // a muted player's invites never show; someone already with you, or
        // waiting on your own ask, says busy (crossed invites would pair them
        // twice); an 18+ emote is never accepted at 13+ or outside its room
        if (
          peerCard.get().mutes.includes(from) ||
          s.pair ||
          s.asked ||
          !offered(m.e, from)
        ) {
          send(from, { k: "pair-stop" });
          return;
        }
        pairUp.set({ invite: { id: from, name: nameOf(from), e: m.e } });
      } else if (m.k === "pair-accept" && s.asked?.id === from) {
        // the ask may outlive the room it was made in; a late accept is refused
        if (!offered(s.asked.e, from)) {
          send(from, { k: "pair-stop" });
          pairUp.set({ asked: null });
          return;
        }
        pairUp.set({
          asked: null,
          note: "",
          pair: { ...s.asked, role: "lead", placed: true },
        });
        puff(s.asked.e);
      } else if (m.k === "pair-stop") {
        if (s.asked?.id === from)
          pairUp.set({ asked: null, note: `${s.asked.name} said not now.` });
        if (s.invite?.id === from) pairUp.set({ invite: null });
        if (s.pair?.id === from) pairUp.set({ pair: null, note: "" });
      }
    }),
    session.on("leave", (id) => {
      const s = pairUp.get();
      if (s.invite?.id === id) pairUp.set({ invite: null });
      if (s.asked?.id === id) pairUp.set({ asked: null });
      if (s.pair?.id === id) pairUp.set({ pair: null });
    }),
  ];
  return () => offs.forEach((off) => off());
}

/**
 * Invites player `id` to emote `e`, ending any current pair or invite first.
 * Records the invite as `asked` only when the relay send succeeded (offline
 * sends do nothing).
 */
export function askTogether(id: string, name: string, e: TogetherId) {
  if (!offered(e, id)) return;
  stopTogether();
  if (send(id, { k: "pair-invite", e }))
    pairUp.set({ asked: { id, name, e }, note: "" });
}

/**
 * Answers the pending invite: no sends pair-stop and clears it; yes sends pair-
 * accept and starts the pair as the follow, not yet placed. Does nothing
 * without an invite.
 */
export function answerTogether(yes: boolean) {
  const { invite } = pairUp.get();
  if (!invite) return;
  // an invite held while you left the room (or the tier) can't be taken
  if (!yes || !offered(invite.e, invite.id)) {
    send(invite.id, { k: "pair-stop" });
    pairUp.set({ invite: null });
    return;
  }
  send(invite.id, { k: "pair-accept", e: invite.e });
  pairUp.set({
    invite: null,
    note: "",
    pair: { ...invite, role: "follow", placed: false },
  });
  puff(invite.e);
}

/** Ends whatever's on: the emote, or your invite. */
export function stopTogether() {
  const { pair, asked } = pairUp.get();
  if (pair) send(pair.id, { k: "pair-stop" });
  if (asked) send(asked.id, { k: "pair-stop" });
  pairUp.set({ pair: null, asked: null, note: "" });
}
