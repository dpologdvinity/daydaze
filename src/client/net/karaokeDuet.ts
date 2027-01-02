// Karaoke duets over the room's game relay (rules and codec in
// src/game/karaoke/karaokeDuet.ts): ask another singer from their card, they say
// yes, and both sing the asker's chart, trading lines; each part's score
// goes over the relay when the song ends. The session itself (phases, chart,
// scoring) lives in `rooms/nightlife/karaoke/session.ts`; this file is only the
// handshake and the score hand-off.

import {
  encodeDuet,
  parseDuetMessage,
  type DuetMessage,
} from "../../game/karaoke/karaokeDuet.ts";
import {
  duetHooks,
  karaoke,
  partnerScored,
  songPick,
  startDuet,
} from "../rooms/nightlife/karaoke/session.ts";
import { createStore } from "../rooms/shared/store.ts";
import { onlineSession } from "./online.ts";
import { peerCard } from "./peerCard.ts";
import { bothInVenue } from "./peerVenue.ts";

/** The other singer (network id and display name). */
type Who = { id: string; name: string };

/** The duet invite state; `song` is the asker's chosen chart id. */
export const duetAsk = createStore<{
  ask: (Who & { song: string }) | null;
  asked: (Who & { song: string }) | null;
  note: string;
}>({
  /** Someone asked you to sing with them. */
  ask: null,
  /** You asked; waiting for an answer, with the song you picked. */
  asked: null,
  note: "",
});

/** Sends a duet message to one player; false when it could not be sent. */
const send = (to: string, m: DuetMessage) =>
  onlineSession()?.sendGame(to, encodeDuet(m)) ?? false;

/** The name of someone in the room copy, or "Guest". */
const nameOf = (id: string) =>
  onlineSession()?.remotePlayers.get(id)?.name ?? "Guest";

/** Whether both singers physically occupy the Karaoke Loft (walk-in or standalone). */
const canDuetWith = (id: string) => bothInVenue(onlineSession(), id, "karaoke");

/** Starts listening for duets; returns the unsubscribe (which also removes
 * the score hook and clears pending invites when leaving the Loft). Asks while
 * you are mid-song, from a muted player, or when either singer is outside
 * Karaoke Loft are declined. */
export function listenForDuets(): () => void {
  const session = onlineSession();
  if (!session) return () => {};
  // your part goes to your partner when the song ends
  duetHooks.done = (score) => {
    const partner = karaoke.get().duet?.partner;
    if (partner) send(partner.id, { k: "duet-done", score });
  };
  const offs = [
    session.on("game", ({ from, data }) => {
      const m = parseDuetMessage(data);
      if (!m) return;
      const s = duetAsk.get();
      if (m.k === "duet-ask") {
        const busy =
          karaoke.get().phase !== "off" && karaoke.get().phase !== "over";
        if (peerCard.get().mutes.includes(from) || busy || !canDuetWith(from)) {
          send(from, { k: "duet-no" });
          return;
        }
        duetAsk.set({ ask: { id: from, name: nameOf(from), song: m.song } });
      } else if (m.k === "duet-yes" && s.asked?.id === from) {
        const busy =
          karaoke.get().phase !== "off" && karaoke.get().phase !== "over";
        duetAsk.set({ asked: null, note: "" });
        if (busy || !canDuetWith(from)) {
          send(from, { k: "duet-no" });
          return;
        }
        startDuet("lead", { id: from, name: s.asked.name }, s.asked.song);
      } else if (m.k === "duet-no") {
        if (s.asked?.id === from)
          duetAsk.set({ asked: null, note: `${s.asked.name} said not now.` });
        if (s.ask?.id === from) duetAsk.set({ ask: null });
      } else if (m.k === "duet-done" && karaoke.get().duet?.partner.id === from)
        partnerScored(m.score);
    }),
    session.on("delta", ({ id }) => {
      const s = duetAsk.get();
      if ((s.ask?.id === id || s.asked?.id === id) && !canDuetWith(id)) {
        send(id, { k: "duet-no" });
        duetAsk.set({
          ...(s.ask?.id === id ? { ask: null } : {}),
          ...(s.asked?.id === id ? { asked: null } : {}),
        });
      }
    }),
    session.on("leave", (id) => {
      const s = duetAsk.get();
      if (s.ask?.id === id) duetAsk.set({ ask: null });
      if (s.asked?.id === id) duetAsk.set({ asked: null });
    }),
  ];
  return () => {
    duetHooks.done = null;
    offs.forEach((off) => off());
    const s = duetAsk.get();
    if (s.ask || s.asked) {
      if (s.ask) send(s.ask.id, { k: "duet-no" });
      if (s.asked) send(s.asked.id, { k: "duet-no" });
      duetAsk.set({ ask: null, asked: null });
    }
  };
}

/** Asks another singer physically in the Karaoke Loft to sing a duet. */
export function askToDuet(id: string, name: string): void {
  if (!canDuetWith(id)) return;
  const song = songPick.get().id;
  if (send(id, { k: "duet-ask", song }))
    duetAsk.set({ asked: { id, name, song }, note: "" });
}

/** Answers the ask on screen: yes starts the song, on their chart. */
export function answerDuet(yes: boolean): void {
  const ask = duetAsk.get().ask;
  if (!ask) return;
  duetAsk.set({ ask: null });
  if (!yes || !canDuetWith(ask.id)) {
    send(ask.id, { k: "duet-no" });
    return;
  }
  if (send(ask.id, { k: "duet-yes" }))
    startDuet("follow", { id: ask.id, name: ask.name }, ask.song);
}
