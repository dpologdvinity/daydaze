// Races with a friend on screen: their ask to answer, your wait, and the
// result once you've both crossed the line. Asks go out from a friend's card
// (PeerCard) in the Speedway. App listens to the relay, so
// an ask that lands before this lazy chunk loads still shows.

import { Panel } from "../ui/kit/index.ts";
import type { JSX } from "react";
import { TRACKS } from "../../game/speedway/track.ts";
import { answerRace, raceFriend, raceResult } from "./raceFriend.ts";

/** The track's display name for an ask; unknown ids read "the track". */
const trackName = (id: string) =>
  TRACKS.find((t) => t.id === id)?.name ?? "the track";

/** Views in order: an ask to answer, the race itself (with the result once
 * both times are in), your unanswered ask, or the last note. */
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
