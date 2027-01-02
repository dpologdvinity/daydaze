// The popup for a city event that comes to you
// (src/game/city/events/cityEvents.ts): a heist, police chase, flash mob,
// celebrity sighting, storm or blackout under way, how far away it is, and a
// Join button once you are close enough. Joining pays that kind's ladder XP
// once per occurrence (rewardCityEvent, applied by the caller's `onJoin`).
// Polled twice a second; only the city shows it. Mounted by `App.tsx`.

import { useEffect, useState } from "react";
import { PopupPerformance } from "./PopupPerformance.tsx";
import {
  performanceKind,
  performanceInRange,
  type PerformanceMove,
} from "../../../game/city/events/popupPerformance.ts";
import { popupSite, isPopupKind } from "../../../game/city/events/popups.ts";
import { popupStock } from "../../../game/city/events/popupMerchant.ts";
import { itemLabel } from "../../../game/economy/shop.ts";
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
  popupClocks,
} from "../../city/events/eventClocks.ts";
import { playerSpot } from "../../world/playerSpot.ts";

// The shared event clock for each kind: its current time picks the live occurrence (`cityEventAt`).
const CLOCKS = {
  heist: heistClock,
  chase: chaseClock,
  flashmob: flashMobClock,
  celebrity: celebrityClock,
  storm: stormClock,
  blackout: blackoutClock,
  ...popupClocks,
};
// Display names for the ladder each event pays into.
const LADDER_NAMES = { street: "Street", fame: "Fame", hustle: "Hustle" };

/** The crowd each event draws, whose handwritten lines the popup
 * overhears (one fixed line per occurrence, so it never flickers). */
const CROWD_ROLES: Partial<Record<CityEvent["kind"], DialogueRole>> = {
  flashmob: "flash-mobber",
  celebrity: "fan",
  storm: "storm-watcher",
  blackout: "grid-crew",
};

/** One overheard line for the occurrence (seeded by `slot`, so it is stable); nothing for kinds without a crowd role. */
function CrowdLine({ kind, slot }: { kind: CityEvent["kind"]; slot: number }) {
  const role = CROWD_ROLES[kind];
  const [line, setLine] = useState("");
  useEffect(() => {
    if (!role) return undefined;
    // guards against setting state after the occurrence changed or unmounted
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

/**
 * The event to offer right now, or null: every kind's live occurrence that
 * the player has not already claimed (`claimed[kind]` holds the last claimed
 * slot) or dismissed, narrowed to one by `pickOffer`.
 */
function currentOffer(
  claimed: Progression["city"],
  dismissed: ReadonlySet<string>,
  wardrobe: readonly string[],
): Offer | null {
  const live: CityEvent[] = [];
  for (const kind of CITY_EVENT_KINDS) {
    const event = cityEventAt(kind, CLOCKS[kind]());
    if (
      event &&
      ((claimed[kind] ?? -1) < event.slot ||
        (performanceKind(kind) &&
          performanceInRange(
            event,
            [playerSpot.x, playerSpot.z],
            CLOCKS[kind](),
          )) ||
        (kind === "traveling-merchant" &&
          !wardrobe.includes(popupStock(event.slot).id))) &&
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
function joinIfStill(
  event: CityEvent,
  onJoin: (event: CityEvent) => void | Promise<void>,
) {
  const at: [number, number] = [playerSpot.x, playerSpot.z];
  if (stillJoinable(event, at, CLOCKS[event.kind]())) void onJoin(event);
}

const EMPTY_WARDROBE: readonly string[] = [];

/**
 * `inCity` gates everything; `claimed` is the save's per-kind last-claimed
 * slot; `onJoin` receives the joined event once (the caller pays the reward).
 * "Not now" and the close icon hide this occurrence until the next one.
 */
export function CityEventPopup({
  inCity,
  claimed,
  onJoin,
  wardrobe = EMPTY_WARDROBE,
  coins = 0,
  onBuy,
  onPerformanceMove,
  performanceConnected = false,
}: {
  inCity: boolean;
  claimed: Progression["city"];
  onJoin: (event: CityEvent) => void | Promise<void>;
  wardrobe?: readonly string[];
  coins?: number;
  onBuy?: (event: CityEvent, id: string) => void;
  onPerformanceMove?: (move: PerformanceMove | null) => void;
  performanceConnected?: boolean;
}) {
  // The offer on screen, refreshed every 500 ms.
  const [offer, setOffer] = useState<Offer | null>(null);
  // Occurrences ("kind:slot") the player closed this session.
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!inCity) {
      setOffer(null);
      return undefined;
    }
    // Keep the old object when nothing visible changed, so React skips the re-render.
    const poll = () =>
      setOffer((was) => {
        const next = currentOffer(claimed, dismissed, wardrobe);
        return was &&
          next &&
          was.event.kind === next.event.kind &&
          was.event.slot === next.event.slot &&
          was.meters === next.meters &&
          was.near === next.near &&
          Math.ceil(was.event.left / 15) === Math.ceil(next.event.left / 15)
          ? was
          : next;
      });
    poll();
    const timer = window.setInterval(poll, 500);
    return () => window.clearInterval(timer);
  }, [inCity, claimed, dismissed, wardrobe]);
  if (!offer) return null;
  const { event, meters, near } = offer;
  const def = CITY_EVENTS[event.kind];
  const stock =
    event.kind === "traveling-merchant" ? popupStock(event.slot) : null;
  const joined = (claimed[event.kind] ?? -1) >= event.slot;
  const owned = stock !== null && wardrobe.includes(stock.id);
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
      {isPopupKind(event.kind) && (
        <span>
          {popupSite(event.slot).name}. Ends in about{" "}
          {Math.ceil(event.left / 15) * 15}s.
        </span>
      )}
      {stock && (
        <span>
          {itemLabel(stock)} · {stock.price} coins {owned ? "· Owned" : ""}
        </span>
      )}
      <CrowdLine
        key={`${event.kind}:${event.slot}`}
        kind={event.kind}
        slot={event.slot}
      />
      <span>
        {near ? "You're right there." : `${meters} m away.`}{" "}
        {joined ? "Joined." : "Join for"}{" "}
        {!joined &&
          `${CITY_EVENT_XP[event.kind]} ${LADDER_NAMES[CITY_EVENT_LADDER[event.kind]]} XP.`}
      </span>
      {performanceKind(event.kind) && (
        <PopupPerformance
          key={`${event.kind}:${event.slot}:${performanceConnected}`}
          event={event}
          joined={joined}
          onJoin={onJoin}
          onMove={onPerformanceMove}
        />
      )}
      <span className="city-event-actions">
        {!performanceKind(event.kind) && (
          <button
            type="button"
            disabled={!near || joined}
            onClick={() => joinIfStill(event, onJoin)}
          >
            {joined ? "Joined" : (def.join ?? "Join")}
          </button>
        )}
        {stock && onBuy && (
          <button
            type="button"
            disabled={!near || owned || coins < stock.price}
            onClick={() => joinIfStill(event, () => onBuy(event, stock.id))}
          >
            {owned ? "Owned" : coins < stock.price ? "Need coins" : "Buy find"}
          </button>
        )}
        <button type="button" onClick={dismiss}>
          Not now
        </button>
      </span>
    </section>
  );
}
