// The party on screen: a friend's invite to answer, who's in your party (you
// follow the leader through doors), and a way out. Invites go out from a
// friend's card (PeerCard). App listens to the relay, so an invite that lands
// before this lazy chunk loads still shows.

import { Panel } from "../ui/kit/index.ts";
import type { JSX } from "react";
import { answerParty, leaveParty, party } from "./party.ts";

/** One of four views, first match wins: an invite to answer, your party
 * (`leader` set), invites you sent that are unanswered, or the last note.
 * `leading` is true when the leader is not among `members`. */
export function PartyPanel(): JSX.Element | null {
  const s = party.use();
  if (s.invite)
    return (
      <Panel
        title="Party invite"
        className="game-panel"
        aria-label="Party invite"
      >
        <p className="game-call">
          {s.invite.name} invited you to their party. You'll follow them through
          doors.
        </p>
        <div className="game-row">
          <button
            type="button"
            className="game-main"
            onClick={() => answerParty(true)}
          >
            Join
          </button>
          <button type="button" onClick={() => answerParty(false)}>
            Not now
          </button>
        </div>
      </Panel>
    );
  if (s.leader !== null) {
    const leading = s.members.every((m) => m.id !== s.leader);
    const names = s.members.map((m) => m.name).join(", ");
    return (
      <Panel title="Party" className="game-panel" aria-label="Party">
        <p className="game-call" role="status">
          {leading
            ? `Your party: ${names}. They follow you through doors.`
            : `In ${names}'s party: you follow them through doors.`}
        </p>
        {s.note && <p className="notice">{s.note}</p>}
        <button type="button" onClick={leaveParty}>
          Leave party
        </button>
      </Panel>
    );
  }
  if (s.asked.length)
    return (
      <p className="notice" role="status">
        Waiting for {s.asked.map((a) => a.name).join(", ")} to answer…
      </p>
    );
  return s.note ? (
    <p className="notice" role="status">
      {s.note}
    </p>
  ) : null;
}
