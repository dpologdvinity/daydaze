// The popup for a city event that comes to you (src/game/city/cityEvents.ts):
// a heist or a police chase under way downtown, how far away it is, and a
// Join button once you are close enough. Joining pays that kind's ladder XP (Street or Fame) once per
// occurrence (rewardCityEvent). Polled twice a second; only the city shows it.

import { useEffect, useState } from "react";
import { CloseIcon } from "../icons.tsx";
import {
  loadDialogue,
  pickLine,
  seededRng,
} from "../../../game/dialogue/pick.ts";
import type { DialogueRole } from "../../../game/dialogue/types.ts";
import {
  CITY_EVENT_KINDS,
  CITY_EVENT_LADDER,
  CITY_EVENT_XP,
} from "../../../game/city/events/cityEventKinds.ts";
import {
  CITY_EVENTS,
  canJoin,
  cityEventAt,
  distanceTo,
  pickOffer,
  stillJoinable,
  type CityEvent,
} from "../../../game/city/events/cityEvents.ts";
import type { Progression } from "../../../game/progression/progression.ts";
import {
  celebrityClock,
  chaseClock,
  flashMobClock,
  heistClock,
  stormClock,
  blackoutClock,
} from "../../city/events/eventClocks.ts";
import { playerSpot } from "../../world/playerSpot.ts";

const CLOCKS = {
  heist: heistClock,
  chase: chaseClock,
  flashmob: flashMobClock,
  celebrity: celebrityClock,
  storm: stormClock,
  blackout: blackoutClock,
};
const LADDER_NAMES = { street: "Street", fame: "Fame", hustle: "Hustle" };

/** The crowd each event draws, whose handwritten lines the popup
 * overhears (one fixed line per occurrence, so it never flickers). */
const CROWD_ROLES: Partial<Record<CityEvent["kind"], DialogueRole>> = {
  flashmob: "flash-mobber",
  celebrity: "fan",
  storm: "storm-watcher",
  blackout: "grid-crew",
};

function CrowdLine({ kind, slot }: { kind: CityEvent["kind"]; slot: number }) {
  const role = CROWD_ROLES[kind];
  const [line, setLine] = useState("");
  useEffect(() => {
    if (!role) return undefined;
    let live = true;
    // the banks load lazily; if that fails the popup simply says nothing
    loadDialogue().then(
      () => {
        if (live)
          setLine(
            pickLine({ role, situation: "idle", rng: seededRng(slot) }).text,
          );
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [role, slot]);
  return line ? (
    <em className="city-event-crowd">&ldquo;{line}&rdquo;</em>
  ) : null;
}

/** What the popup shows: the event and how far it is, in whole 5 m steps so
 * the text re-renders only when it changes. */
type Offer = { event: CityEvent; meters: number; near: boolean };

function currentOffer(
  claimed: Progression["city"],
  dismissed: ReadonlySet<string>,
): Offer | null {
  const live: CityEvent[] = [];
  for (const kind of CITY_EVENT_KINDS) {
    const event = cityEventAt(kind, CLOCKS[kind]());
    if (
      event &&
      (claimed[kind] ?? -1) < event.slot &&
      !dismissed.has(`${kind}:${event.slot}`)
    )
      live.push(event);
  }
  const at: [number, number] = [playerSpot.x, playerSpot.z];
  // the nearest one you can join, else the nearest (cityEvents.ts pickOffer)
  const event = pickOffer(live, at);
  if (!event) return null;
  return {
    event,
    meters: Math.round(distanceTo(event, at) / 5) * 5,
    near: canJoin(event, at),
  };
}

/** Join only if the event is still live and the player still in range now;
 * the offer on screen can be up to half a second old. */
function joinIfStill(event: CityEvent, onJoin: (event: CityEvent) => void) {
  const at: [number, number] = [playerSpot.x, playerSpot.z];
  if (stillJoinable(event, at, CLOCKS[event.kind]())) onJoin(event);
}

export function CityEventPopup({
  inCity,
  claimed,
  onJoin,
}: {
  inCity: boolean;
  claimed: Progression["city"];
  onJoin: (event: CityEvent) => void;
}) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!inCity) {
      setOffer(null);
      return undefined;
    }
    const poll = () =>
      setOffer((was) => {
        const next = currentOffer(claimed, dismissed);
        return was &&
          next &&
          was.event.kind === next.event.kind &&
          was.event.slot === next.event.slot &&
          was.meters === next.meters &&
          was.near === next.near
          ? was
          : next;
      });
    poll();
    const timer = window.setInterval(poll, 500);
    return () => window.clearInterval(timer);
  }, [inCity, claimed, dismissed]);
  if (!offer) return null;
  const { event, meters, near } = offer;
  const def = CITY_EVENTS[event.kind];
  const dismiss = () =>
    setDismissed((d) => new Set(d).add(`${event.kind}:${event.slot}`));
  return (
    <section
      className="city-event"
      role="status"
      aria-label={def.title}
      data-kind={event.kind}
    >
      <div className="popup-head">
        <strong>{def.title}</strong>
        <button
          type="button"
          className="popup-close"
          aria-label="Close event"
          onClick={dismiss}
        >
          <CloseIcon />
        </button>
      </div>
      <span>{def.blurb}</span>
      <CrowdLine
        key={`${event.kind}:${event.slot}`}
        kind={event.kind}
        slot={event.slot}
      />
      <span>
        {near ? "You're right there." : `${meters} m away.`} Join for{" "}
        {CITY_EVENT_XP[event.kind]}{" "}
        {LADDER_NAMES[CITY_EVENT_LADDER[event.kind]]} XP.
      </span>
      <span className="city-event-actions">
        <button
          type="button"
          disabled={!near}
          onClick={() => joinIfStill(event, onJoin)}
        >
          {def.join ?? "Join"}
        </button>
        <button type="button" onClick={dismiss}>
          Not now
        </button>
      </span>
    </section>
  );
}
