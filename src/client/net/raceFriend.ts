// Racing a friend at the Speedway over the room's game relay (rules, codec
// and the shared start in src/game/speedway/friendRace.ts): ask from their
// card, they say yes, and the asker sends `race-go` with a start a few
// seconds ahead; both drive the same track and see each other's kart. Each
// sends their total time on finishing; the store shows who won. The times are
// self-reported over the relay, so a result is for fun, not a ranked score.
// The panel is `RacePanel.tsx`; the Speedway reads `driving.friendRace`.

import {
  encodeRace,
  LEAD_MS,
  parseRaceMessage,
  verdict,
  type FriendTrack,
  type RaceMessage,
} from "../../game/speedway/friendRace.ts";
import { createStore } from "../rooms/shared/store.ts";
import { driving } from "../world/driving.ts";
import { onlineSession } from "./online.ts";
import { peerCard } from "./peerCard.ts";

/** The other racer (network id and display name). */
type Who = { id: string; name: string };

/** The friend-race state; times are total race milliseconds. */
export const raceFriend = createStore<{
  ask: (Who & { track: FriendTrack }) | null;
  asked: Who | null;
  rival: Who | null;
  mine: number | null;
  theirs: number | null;
  note: string;
}>({
  /** A friend asked you to race. */
  ask: null,
  /** You asked a friend, waiting on their answer. */
  asked: null,
  /** Racing them now (or just did). */
  rival: null,
  /** Total race times, once each of you finishes. */
  mine: null,
  theirs: null,
  note: "",
});

/** The track you asked to race on, until they answer. */
let asking: FriendTrack | null = null;
/** Who you said yes to, until their `race-go` arrives. */
let accepted: string | null = null;

/** Sends a race message to one player; false when it could not be sent. */
const send = (to: string, m: RaceMessage) =>
  onlineSession()?.sendGame(to, encodeRace(m)) ?? false;

/** The name of someone in the room copy, or "Guest". */
const nameOf = (id: string) =>
  onlineSession()?.remotePlayers.get(id)?.name ?? "Guest";

/** Puts both of you on the grid: the Speedway starts it on its next frame, and
 * the light goes green at `startAt` (epoch ms, from the asker's clock). */
function begin(rival: Who, track: FriendTrack, startAt: number) {
  driving.friendRace = { track, startAt };
  driving.request = "race-friend";
  raceFriend.set({
    ask: null,
    asked: null,
    rival,
    mine: null,
    theirs: null,
    note: "",
  });
}

/** Starts listening to the room's game relay for races; returns the
 * unsubscribe. */
export function listenForRaces(): () => void {
  const session = onlineSession();
  if (!session) return () => {};
  const offs = [
    session.on("game", ({ from, data }) => {
      const m = parseRaceMessage(data);
      if (!m) return;
      const s = raceFriend.get();
      if (m.k === "race-ask") {
        // a muted player's asks never show; mid-race, say no
        if (peerCard.get().mutes.includes(from) || driving.session) {
          send(from, { k: "race-no" });
          return;
        }
        raceFriend.set({
          ask: { id: from, name: nameOf(from), track: m.track },
        });
      } else if (m.k === "race-yes" && s.asked?.id === from) {
        // you asked: you set the start, a few seconds out, and send it
        const track = asking ?? "neon-oval";
        const startAt = Date.now() + LEAD_MS;
        if (send(from, { k: "race-go", track, startAt }))
          begin(s.asked, track, startAt);
      } else if (m.k === "race-go" && s.rival === null && accepted === from) {
        accepted = null;
        begin({ id: from, name: nameOf(from) }, m.track, m.startAt);
      } else if (m.k === "race-no") {
        if (s.asked?.id === from)
          raceFriend.set({
            asked: null,
            note: `${s.asked.name} said not now.`,
          });
        if (s.ask?.id === from) raceFriend.set({ ask: null });
      } else if (m.k === "race-done" && s.rival?.id === from)
        raceFriend.set({ theirs: m.ms });
    }),
    session.on("leave", (id) => {
      const s = raceFriend.get();
      const next: Partial<ReturnType<typeof raceFriend.get>> = {};
      if (s.ask?.id === id) next.ask = null;
      if (s.asked?.id === id) {
        next.asked = null;
        asking = null;
      }
      if (accepted === id) {
        accepted = null;
        if (!s.rival) next.note = "";
      }
      if (s.rival?.id === id) {
        driving.friendRace = null;
        next.rival = null;
        next.mine = null;
        next.theirs = null;
        next.note = `${s.rival.name} left the race.`;
      }
      if (Object.keys(next).length > 0) raceFriend.set(next);
    }),
  ];
  return () => offs.forEach((off) => off());
}

/** Asks a friend in this room copy to race on `track`. */
export function askToRace(id: string, name: string, track: FriendTrack): void {
  if (driving.session) {
    raceFriend.set({ note: "Finish this drive first." });
    return;
  }
  if (send(id, { k: "race-ask", track })) {
    asking = track;
    raceFriend.set({ asked: { id, name }, note: "" });
  }
}

/** Answers the ask on screen. */
export function answerRace(yes: boolean): void {
  const ask = raceFriend.get().ask;
  if (!ask) return;
  raceFriend.set({ ask: null });
  if (!yes) {
    send(ask.id, { k: "race-no" });
    return;
  }
  if (send(ask.id, { k: "race-yes" })) {
    accepted = ask.id;
    raceFriend.set({ note: `Waiting for ${ask.name} to start the race…` });
  }
}

/** Called by the Speedway when you cross the line in a friend race, with your
 * total time in ms; also sent to the rival. */
export function finishedFriendRace(ms: number): void {
  const s = raceFriend.get();
  driving.friendRace = null;
  raceFriend.set({ mine: ms });
  if (s.rival) send(s.rival.id, { k: "race-done", ms });
}

/** The result line once both of you have finished, else null. `s` is the
 * store state (passed in so the panel can call it during render). */
export function raceResult(
  s: ReturnType<typeof raceFriend.get>,
): string | null {
  if (s.mine === null || s.theirs === null || !s.rival) return null;
  const gap = (Math.abs(s.mine - s.theirs) / 1000).toFixed(2);
  const v = verdict(s.mine, s.theirs);
  return v === "won"
    ? `You beat ${s.rival.name} by ${gap} s!`
    : v === "lost"
      ? `${s.rival.name} won by ${gap} s.`
      : `A dead heat with ${s.rival.name}!`;
}
