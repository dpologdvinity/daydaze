// Trivia night's team scoreboard over the room's game relay: a finished hosted
// round sends its points to everyone in the room, and the triviaBoard store
// holds the room's board for the night (game/events/triviaTeams.ts has the rules).
// Someone who just came in says hello and the others send their scores again.
// Scores from a muted player are ignored. Memory only: nothing is saved, and
// offline there is just you.

import {
  drop,
  encodeTrivia,
  keep,
  parseTrivia,
  record,
  teamOf,
  type Board,
  type TriviaMessage,
} from "../../game/events/triviaTeams.ts";
import { createStore } from "../rooms/shared/store.ts";
import { peerCard } from "./peerCard.ts";
import { onlineSession } from "./session.ts";

/** The room's board for tonight, and your own best round (to send again). */
export const triviaBoard = createStore<{
  board: Board;
  mine: number | null;
}>({ board: new Map(), mine: null });

/** You: your account id and name online, a stand-in offline. */
export const me = () => {
  const who = onlineSession()?.identity();
  return { id: who?.id ?? "you", name: who?.name ?? "You" };
};

/** Sends a trivia message to one player; falsy when it could not be sent. */
const tell = (to: string, m: TriviaMessage) =>
  onlineSession()?.sendGame(to, encodeTrivia(m));

/** Sends a trivia message to everyone else in the room copy. */
const tellAll = (m: TriviaMessage) => {
  for (const id of onlineSession()?.remotePlayers.keys() ?? []) tell(id, m);
};

/** Starts listening to the room's game relay; returns the unsubscribe, which
 * also clears the board (the night is per room). */
export function listenForTrivia(): () => void {
  const session = onlineSession();
  const clear = () => triviaBoard.set({ board: new Map(), mine: null });
  if (!session) return clear;
  // ask for everyone's scores and re-announce ours (peers dropped it if we left)
  const hello = () => {
    tellAll({ k: "tv-hi" });
    const { mine } = triviaBoard.get();
    if (mine !== null) tellAll({ k: "tv-score", points: mine });
  };
  hello();
  const offs = [
    // a (re)joined room: drop anyone no longer in it, then trade scores
    session.on("snapshot", () => {
      const you = me().id;
      triviaBoard.set({
        board: keep(
          triviaBoard.get().board,
          (id) => id === you || session.remotePlayers.has(id),
        ),
      });
      hello();
    }),
    // a player who left drops off, so a newcomer's rebuilt board matches ours
    session.on("leave", (id) =>
      triviaBoard.set({ board: drop(triviaBoard.get().board, id) }),
    ),
    session.on("game", ({ from, data }) => {
      const m = parseTrivia(data);
      if (!m || peerCard.get().mutes.includes(from)) return;
      if (m.k === "tv-hi") {
        const { mine } = triviaBoard.get();
        if (mine !== null) tell(from, { k: "tv-score", points: mine });
      } else {
        const name = session.remotePlayers.get(from)?.name ?? "Guest";
        const { board } = triviaBoard.get();
        triviaBoard.set({
          board: record(board, { id: from, name, points: m.points }),
        });
      }
    }),
  ];
  return () => {
    offs.forEach((off) => off());
    clear();
  };
}

/** Puts a finished hosted round on the board and tells the room. */
export function reportRound(points: number) {
  const { board, mine } = triviaBoard.get();
  const best = Math.max(points, mine ?? 0);
  triviaBoard.set({
    board: record(board, { ...me(), points: best }),
    mine: best,
  });
  tellAll({ k: "tv-score", points: best });
}

/** Your team's id (the scoreboard and result show it), derived from your id. */
export const myTeam = () => teamOf(me().id);
