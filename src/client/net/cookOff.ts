// The two-player cook-off over the room's game relay: invites, acceptance with
// a shared seed, and score exchange, kept in the cookOff store. A muted
// player's invite, one during a match, or one while Kamayan Hall is closed is
// turned down automatically. Accepts must echo the invite's seed. The panels
// are `CookOffInvite.tsx` and, in the kitchen, `rooms/shops/food/`.

import { serviceIsOpen } from "../city/weather/daylight.ts";
import {
  encodeCook,
  parseCook,
  type CookMessage,
} from "../../game/minigames/cookOff.ts";
import type { OnlineSession } from "../../net/client/OnlineSession.ts";
import { createStore } from "../rooms/shared/store.ts";
import { onlineSession } from "./online.ts";
import { peerCard } from "./peerCard.ts";

/** The other cook and the seed both kitchens use (a 31-bit integer). */
type Ask = { id: string; name: string; seed: number };

/** A cook-off with another player: an invite either way, then a match both
 * cook at Kamayan Hall with the same seed, swapping final scores. */
export const cookOff = createStore<{
  invite: Ask | null;
  asked: Ask | null;
  match: (Ask & { theirs: number | null }) | null;
  note: string;
}>({
  invite: null,
  asked: null,
  /** `theirs` is their final score, once it comes in. */
  match: null,
  note: "",
});

/** The only part of the session the senders use; tests pass a stub. */
type CookRelay = Pick<OnlineSession, "sendGame">;
/** Sends a cook-off message through `session` (default: the shared one);
 * falsy when it could not be sent. */
const send = (
  to: string,
  m: CookMessage,
  session: CookRelay | null = onlineSession(),
) => session?.sendGame(to, encodeCook(m));

/** The name of someone in the room copy, or "Guest". */
const nameOf = (id: string) =>
  onlineSession()?.remotePlayers.get(id)?.name ?? "Guest";

/** Starts listening to the room's game relay; returns the unsubscribe. */
export function listenForCookOffs(): () => void {
  const session = onlineSession();
  if (!session) return () => {};
  const offs = [
    session.on("game", ({ from, data }) => {
      const m = parseCook(data);
      if (!m) return;
      const s = cookOff.get();
      if (m.k === "cook-invite") {
        if (
          peerCard.get().mutes.includes(from) ||
          s.match ||
          !serviceIsOpen("kamayan-hall")
        ) {
          send(from, { k: "cook-stop" });
          return;
        }
        cookOff.set({ invite: { id: from, name: nameOf(from), seed: m.seed } });
      } else if (
        m.k === "cook-accept" &&
        s.asked?.id === from &&
        s.asked.seed === m.seed
      ) {
        cookOff.set({
          asked: null,
          note: `${s.asked.name} is in. Head to Kamayan Hall's kitchen.`,
          match: { ...s.asked, theirs: null },
        });
      } else if (m.k === "cook-score" && s.match?.id === from) {
        cookOff.set({ match: { ...s.match, theirs: m.score } });
      } else if (m.k === "cook-stop") {
        if (s.asked?.id === from)
          cookOff.set({ asked: null, note: `${s.asked.name} said not now.` });
        if (s.invite?.id === from) cookOff.set({ invite: null });
        if (s.match?.id === from)
          cookOff.set({
            match: null,
            note: `${s.match.name} left the cook-off.`,
          });
      }
    }),
    session.on("leave", (id) => {
      const s = cookOff.get();
      if (s.invite?.id === id) cookOff.set({ invite: null });
      if (s.asked?.id === id) cookOff.set({ asked: null });
      if (s.match?.id === id && s.match.theirs === null)
        cookOff.set({ match: null, note: `${s.match.name} left the room.` });
    }),
  ];
  return () => offs.forEach((off) => off());
}

/**
 * Invites a player to a cook-off with a fresh seed; marked asked only if the
 * message was sent.
 */
export function askToCook(id: string, name: string, relay?: CookRelay) {
  if (!serviceIsOpen("kamayan-hall")) return;
  const seed = Math.floor(Math.random() * 2 ** 31);
  if (send(id, { k: "cook-invite", seed }, relay))
    cookOff.set({ asked: { id, name, seed }, note: "" });
}

/**
 * Answers the open cook-off invite: yes starts the match, no turns it down.
 * Does nothing without an invite.
 */
export function answerCook(yes: boolean, relay?: CookRelay) {
  const { invite } = cookOff.get();
  if (!invite) return;
  if (!yes || !serviceIsOpen("kamayan-hall")) {
    send(invite.id, { k: "cook-stop" }, relay);
    cookOff.set({ invite: null });
    return;
  }
  if (!send(invite.id, { k: "cook-accept", seed: invite.seed }, relay)) {
    cookOff.set({ note: "Could not accept the cook-off right now." });
    return;
  }
  cookOff.set({
    invite: null,
    note: "You're in. Head to Kamayan Hall's kitchen.",
    match: { ...invite, theirs: null },
  });
}

/** Sends your final cook-off score to your opponent, if a match is on. */
export function sendScore(score: number) {
  const { match } = cookOff.get();
  if (match) send(match.id, { k: "cook-score", score });
}

/**
 * Leaves the match or takes back your invite, telling the other player, and
 * clears the store.
 */
export function endCookOff() {
  const { match, asked } = cookOff.get();
  if (match) send(match.id, { k: "cook-stop" });
  if (asked) send(asked.id, { k: "cook-stop" });
  cookOff.set({ match: null, asked: null, note: "" });
}
