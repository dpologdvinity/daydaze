// The Pride night countdown shown in the clubs, re-rendered once a second, with
// a rainbow glow round the venue card (`.pride-glow`, styles/hud.css) while the
// event is on. The schedule comes from src/game/events/prideNight.ts on the
// shared event clock (`prideClock`). Rendered by `VenueCard.tsx` for the clubs
// in `PRIDE_CLUBS`.

import { useEffect, useState } from "react";
import { nextPrideNightIn } from "../../../game/events/prideNight.ts";
import { prideClock } from "../../city/events/eventClocks.ts";

// Whole seconds to "m:ss" (minutes are not capped at 59).
const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** In the clubs: when Pride night is on, and a rainbow glow round the
 * room card while it is. */
export function PrideTicker() {
  // The counter's value is unused: bumping it each second just forces a re-render,
  // because the countdown is read from the shared clock rather than stored.
  const [, setBeat] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setBeat((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  // Whole seconds until the next Pride night, rounded up; 0 while one is on.
  const next = Math.ceil(nextPrideNightIn(prideClock()));
  return (
    <>
      <p className="venue-event">
        {next === 0 ? "It's Pride night! 🏳️‍🌈" : `Pride night in ${mmss(next)}`}
      </p>
      {next === 0 && <div className="pride-glow" aria-hidden="true" />}
    </>
  );
}
