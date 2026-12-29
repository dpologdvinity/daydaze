// The venue card, top-left: the place's name in the display serif (an aria-live
// region), up to two dim lines (the room's hint and the next club night or
// Pride countdown), then a coin chip and a level chip. On a phone the card is
// one line (name and coins); a tap on it shows the rest for four seconds, and
// a second tap hides it at once. The name stays live while collapsed.
import { useEffect, useState } from "react";
import { PRIDE_CLUBS } from "../../../game/events/prideNight.ts";
import type { Progression } from "../../../game/progression/progression.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { ClubNightTicker } from "../panels/EventCalendar.tsx";
import { PrideTicker } from "./PrideTicker.tsx";
import { Chip } from "../kit/index.ts";
import { ProgressionHud } from "../panels/Progression.tsx";
import { toggleExpiry } from "./venueCard.ts";

/**
 * `room` keys the hint line so it re-mounts on a room change;
 * `name` and `hint` come from the room's data, `coins` and `progression` from
 * the save. Mounted by `Overlay.tsx`.
 */
export function VenueCard({
  room,
  name,
  hint,
  coins,
  progression,
}: {
  room: RoomId;
  name: string;
  hint: string;
  coins: number;
  progression: Progression;
}) {
  // Epoch ms when a phone tap's expansion ends; null while the card is collapsed.
  // (On desktop the CSS ignores `data-expanded`: the card is always full.)
  const [expiry, setExpiry] = useState<number | null>(null);
  useEffect(() => {
    if (expiry === null) return;
    const timer = window.setTimeout(
      () => setExpiry(null),
      Math.max(0, expiry - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [expiry]);
  const expanded = expiry !== null;
  return (
    <header className="venue" data-expanded={expanded}>
      <div aria-live="polite" aria-atomic="true">
        <h1 className="venue-name">{name}</h1>
      </div>
      <p className="venue-sub" key={room}>
        {hint}
      </p>
      {PRIDE_CLUBS.has(room) && <PrideTicker />}
      <ClubNightTicker room={room} />
      <Chip className="coins" tone="coin" dot aria-label={`${coins} coins`}>
        {coins} coins
      </Chip>
      <ProgressionHud progression={progression} />
      {/* phone only: the whole card is the tap target (hidden on desktop) */}
      <button
        type="button"
        className="venue-toggle"
        aria-label="Venue details"
        aria-expanded={expanded}
        onClick={() => setExpiry((e) => toggleExpiry(e, Date.now()))}
      />
    </header>
  );
}
