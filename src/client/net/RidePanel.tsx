// Rides on screen: a friend's offer to answer, who you're riding with (and
// the way out), who rides with you while you drive. Offers go out from a
// friend's card (PeerCard) while you're behind the wheel. App listens to the
// relay, so an offer that lands before this lazy chunk loads still shows.

import { Panel } from "../ui/kit/index.ts";
import type { JSX } from "react";
import { answerRide, endRide, ride } from "./ride.ts";

/** Views in order: an offer to answer, the running ride (as rider or driver),
 * your unanswered offer, or the last note. */
export function RidePanel(): JSX.Element | null {
  const s = ride.use();
  if (s.offer)
    return (
      <Panel title="Ride offer" className="game-panel" aria-label="Ride offer">
        <p className="game-call">{s.offer.name} offers you a ride.</p>
        <div className="game-row">
          <button
            type="button"
            className="game-main"
            onClick={() => answerRide(true)}
          >
            Get in
          </button>
          <button type="button" onClick={() => answerRide(false)}>
            Not now
          </button>
        </div>
      </Panel>
    );
  if (s.driver || s.passenger)
    return (
      <Panel title="Ride" className="game-panel" aria-label="Ride">
        <p className="game-call" role="status">
          {s.driver
            ? `Riding with ${s.driver.name}.`
            : `${s.passenger?.name} is riding with you.`}
        </p>
        <button type="button" onClick={endRide}>
          {s.driver ? "Get out" : "Let them out"}
        </button>
      </Panel>
    );
  if (s.offered)
    return (
      <p className="notice" role="status">
        Waiting for {s.offered.name} to answer…
      </p>
    );
  return s.note ? (
    <p className="notice" role="status">
      {s.note}
    </p>
  ) : null;
}
