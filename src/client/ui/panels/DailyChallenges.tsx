// The three rotating free activity goals below the city map. Each links to
// the same sidewalk arrival as the venue directory and ordinary map travel.
import { useEffect, useState } from "react";
import { VENUE_PLACES } from "../../../game/city/places.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import {
  CHALLENGE_PAY,
  CHALLENGES_PER_DAY,
  challengesFor,
  dayOf,
  type ChallengeSave,
} from "../../../game/economy/challenges.ts";
import { PRIZE_TABLES } from "../../../game/economy/prizes.ts";
import { CHALLENGE_XP } from "../../../game/progression/prizeRewards.ts";
import { ROOMS, type Spawn } from "../../../game/rooms.ts";

/** A map section with live rotation, claim status and standard travel. */
export function DailyChallenges({
  challenges,
  onGo,
  travelLocked,
  fareTo,
}: {
  challenges: ChallengeSave;
  onGo: (spawn: Spawn) => void;
  travelLocked: boolean;
  fareTo?: ((spawn: Spawn) => number) | undefined;
}) {
  // Follow the server-adjusted UTC day while the map remains open.
  const [day, setDay] = useState(() => dayOf(wallSeconds() * 1000));
  useEffect(() => {
    const refresh = () => setDay(dayOf(wallSeconds() * 1000));
    const timer = setInterval(refresh, 15_000);
    return () => clearInterval(timer);
  }, []);
  const done = challenges.day === day ? challenges.done : [];
  const count = Math.min(done.length, CHALLENGES_PER_DAY);
  return (
    <section className="challenges" aria-label="Today's challenges">
      <h3>
        Today&apos;s challenges · {count}/{CHALLENGES_PER_DAY} claimed
      </h3>
      <p className="challenge-reward">
        {CHALLENGE_PAY} coins and up to {CHALLENGE_XP} XP per completed goal ·
        rotates daily (UTC)
      </p>
      {challenges.day > day ? (
        <p>Daily rewards resume when the city clock catches up.</p>
      ) : (
        count === CHALLENGES_PER_DAY && (
          <p>Today&apos;s bonuses are claimed. Keep playing any activity.</p>
        )
      )}
      <ul>
        {challengesFor(day).map((c) => {
          const table = PRIZE_TABLES[c.game];
          const hit = done.includes(c.game);
          const place = VENUE_PLACES.find((v) => v.room === table.room);
          return (
            <li key={c.game} data-done={hit}>
              <div className="challenge-goal">
                <span aria-hidden="true">{hit ? "★" : "☆"}</span>
                <strong className="challenge-ladder">{c.ladder}</strong> ·{" "}
                {table.label}: {table.format(c.target)}
                {table.lower ? " or better" : " or more"} (Grade {c.grade})
                <small>
                  {" "}
                  · {c.session} · {ROOMS[table.room].name}
                </small>
                {hit && <span className="sr-only"> (done)</span>}
              </div>
              {place && (
                <button
                  type="button"
                  disabled={travelLocked}
                  onClick={() => onGo(place.spawn)}
                >
                  Go to {place.label}
                  {fareTo && ` · ${fareTo(place.spawn)} coins`}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
