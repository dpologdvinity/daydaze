// Races with a friend on screen: their ask to answer, your wait, and the
// result once you've both crossed the line. Asks go out from a friend's card
// (PeerCard) in the Speedway. App listens to the relay, so
// an ask that lands before this lazy chunk loads still shows.

import { Panel } from "../ui/kit/index.ts";
import type { JSX } from "react";
import { TRACKS } from "../../game/speedway/track.ts";
import { answerRace, raceFriend, raceResult } from "./raceFriend.ts";

const trackName = (id: string) =>
  TRACKS.find((t) => t.id === id)?.name ?? "the track";

export function RacePanel(): JSX.Element | null {
  const s = raceFriend.use();
  if (s.ask)
    return (
      <Panel
        title="Race invite"
        className="game-panel"
        aria-label="Race invite"
      >
        <p className="game-call">
          {s.ask.name} wants to race you on {trackName(s.ask.track)}.
        </p>
        <div className="game-row">
          <button
            type="button"
            className="game-main"
            onClick={() => answerRace(true)}
          >
            Race!
          </button>
          <button type="button" onClick={() => answerRace(false)}>
            Not now
          </button>
        </div>
      </Panel>
    );
  const result = raceResult(s);
  if (s.rival)
    return (
      <p className="notice" role="status">
        {result ??
          (s.mine !== null
            ? `Finished! Waiting for ${s.rival.name}…`
            : `Racing ${s.rival.name}: three laps, fastest wins.`)}
      </p>
    );
  if (s.asked)
    return (
      <p className="notice" role="status">
        Waiting for {s.asked.name} to answer…
      </p>
    );
  return s.note ? (
    <p className="notice" role="status">
      {s.note}
    </p>
  ) : null;
}
