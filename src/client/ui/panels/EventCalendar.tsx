// The event calendar on screen: in a club that hosts a weekly night, the room
// card says when it's on (and glows the night's color while it is); on the
// city map, the week's club nights and fishing contests plus Pride night, the
// fireworks and the parade, each with its countdown, plus the separate annual
// festival program and its New York date previews. Weekly schedules come from
// src/game/events/events.ts, src/game/events/contests.ts and the quick cycles'
// own modules, on the shared event clocks (`../../city/events/eventClocks.ts`).
// `ClubNightTicker` is mounted by `hud/VenueCard.tsx`, `EventCalendar` by
// `CityMap.tsx`.

import { useEffect, useState } from "react";
import { nextShowIn } from "../../../game/city/events/fireworks.ts";
import { nextParadeIn } from "../../../game/city/events/parade.ts";
import { contestSchedule } from "../../../game/events/contests.ts";
import {
  CLUB_NIGHTS,
  formatWait,
  schedule,
} from "../../../game/events/events.ts";
import { nextPrideNightIn } from "../../../game/events/prideNight.ts";
import { ROOMS, type RoomId, type Spawn } from "../../../game/rooms.ts";
import { CITY_TIME_ZONE } from "../../../game/city/weather/cityClock.ts";
import type { ContentTier } from "../../../game/core/age.ts";
import {
  festivalLocationName,
  festivalRoute,
} from "../../../game/events/festivals/discovery.ts";
import {
  civilDateId,
  cityInstant,
  type CivilDate,
} from "../../../game/events/festivals/civilDate.ts";
import type { FestivalScheduleRow } from "../../../game/events/festivals/schedule.ts";
import type { CityDateSnapshot } from "../../city/weather/season.ts";
import { useFestivalDiscovery } from "../../city/events/festivalDiscovery.ts";
import {
  setFestivalReminder,
  useFestivalReminders,
} from "../../city/events/festivalReminders.ts";
import {
  contestClock,
  nightClock,
  paradeClock,
  prideClock,
  showClock,
} from "../../city/events/eventClocks.ts";

/** Re-renders the caller every `ms` milliseconds, so countdowns computed from the clocks stay fresh. */
function useTick(ms: number) {
  const [, setBeat] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setBeat((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}

/** On the room card in a club with a weekly night: when it's next, or that
 * it's on now with the night's glow round the card. */
export function ClubNightTicker({ room }: { room: RoomId }) {
  useTick(30_000);
  const row = schedule(nightClock()).find(
    (r) => r.clubs.includes(room) && (r.on || r.inMs > 0),
  );
  if (!row) return null;
  const color = CLUB_NIGHTS.find((n) => n.id === row.id)?.color ?? "#fff";
  return (
    <>
      <p className="venue-event" data-night={row.on ? row.id : undefined}>
        {row.on
          ? `${row.label} is on! ${formatWait(row.leftMs)} left`
          : `${row.label} in ${formatWait(row.inMs)}`}
      </p>
      {row.on && (
        <div
          className="night-glow"
          style={{
            borderColor: color,
            boxShadow: `0 0 18px 2px ${color}, inset 0 0 12px ${color}`,
          }}
          aria-hidden="true"
        />
      )}
    </>
  );
}

// Comma-separated room names for the "at ..." text of a night.
const clubNames = (clubs: readonly RoomId[]) =>
  clubs.map((c) => ROOMS[c].name).join(", ");

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CITY_TIME_ZONE,
  year: "numeric",
  month: "short",
  day: "numeric",
});
const sessionFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CITY_TIME_ZONE,
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function FestivalDate({ date }: { date: CivilDate }) {
  return (
    <time dateTime={civilDateId(date)}>
      {dateFormatter.format(cityInstant(date))}
    </time>
  );
}

/** Spell out the compact countdown for assistive technology. */
function readableWait(ms: number): string {
  return formatWait(ms).replace(
    /(\d+)([dhm])/g,
    (_match, count: string, unit: string) => {
      const word = unit === "d" ? "day" : unit === "h" ? "hour" : "minute";
      return `${count} ${word}${count === "1" ? "" : "s"}`;
    },
  );
}

/** The optional route action uses the ordinary map's travel callback, including taxi fares and cargo locks. */
export type FestivalCalendarActions = {
  onGo?: (spawn: Spawn) => void;
  fareTo?: ((spawn: Spawn) => number) | undefined;
  travelLocked?: boolean;
  onShowMap?: (() => void) | undefined;
};

function FestivalActions({
  row,
  tier,
  actions,
}: {
  row: FestivalScheduleRow;
  tier: ContentTier;
  actions: FestivalCalendarActions;
}) {
  const reminders = useFestivalReminders();
  const id = row.occurrence.id;
  const reminder = reminders[id];
  return (
    <>
      {row.on &&
        actions.onGo &&
        row.locations.map((location) => {
          const route = festivalRoute(location, tier);
          if (!route) return null;
          const fare = actions.fareTo
            ? ` · ${actions.fareTo(route.spawn)} coins`
            : "";
          return (
            <span key={route.name} className="festival-route">
              <button
                type="button"
                disabled={actions.travelLocked}
                onClick={() => actions.onGo?.(route.spawn)}
                aria-label={`Go to ${row.label} at ${route.name}${fare}`}
              >
                Go to {route.name}
                {fare}
              </button>
              <small>{route.directions}</small>
            </span>
          );
        })}
      {row.on && actions.onShowMap && (
        <button type="button" onClick={actions.onShowMap}>
          Find {row.label} on the city map
        </button>
      )}
      {!row.on && (
        <label className="festival-reminder-option">
          <input
            type="checkbox"
            checked={Boolean(reminder)}
            onChange={(e) => setFestivalReminder(id, e.target.checked)}
          />{" "}
          Remind me when {row.label} starts
        </label>
      )}
    </>
  );
}

/** Annual festivals are a separate calendar so the weekly schedule remains
 * on its ordinary clock. Rows supplied by either selector are already tier
 * filtered and sorted. Planned and provisional previews are visibly marked. */
export function AnnualFestivalCalendar({
  rows,
  source,
  tier = "teen",
  actions = {},
}: {
  rows: readonly FestivalScheduleRow[];
  source: CityDateSnapshot["source"];
  tier?: ContentTier;
  actions?: FestivalCalendarActions;
}) {
  if (!rows.length) return null;
  return (
    <section
      className="event-calendar annual-festival-calendar"
      aria-label="Annual festivals"
    >
      <h3>Annual festivals</h3>
      <p className="festival-calendar-note">
        {source === "live"
          ? "New York dates and times"
          : "Preview · New York dates and times"}
      </p>
      {source === "live" && (
        <p role="status" className="sr-only">
          {rows.some((row) => row.on)
            ? `Active festivals: ${rows
                .filter((row) => row.on)
                .map((row) => row.label)
                .join(", ")}`
            : "No annual festivals active"}
        </p>
      )}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable scroll container */}
      <ul tabIndex={0} aria-label="Annual festival dates">
        {rows.map((row) => {
          const occurrence = row.occurrence;
          const multipleDays =
            civilDateId(occurrence.startDate) !==
            civilDateId(occurrence.lastDate);
          const wait = row.on ? row.leftMs : row.inMs;
          return (
            <li key={occurrence.id} data-on={row.on}>
              <strong>{row.label}</strong>
              {row.status === "planned" && <small>Planned</small>}
              {!occurrence.verified && <small>Provisional date</small>}
              <small>
                at {row.locations.map(festivalLocationName).join(", ")}
              </small>
              <time
                className="event-when"
                dateTime={new Date(
                  row.on ? occurrence.endMs : occurrence.startMs,
                ).toISOString()}
              >
                <span aria-hidden="true">
                  {row.on
                    ? `on now · ${formatWait(wait)} left`
                    : `in ${formatWait(wait)}`}
                </span>
                <span className="sr-only">
                  {row.on
                    ? `Active. Ends in ${readableWait(wait)}`
                    : `Starts in ${readableWait(wait)}`}
                </span>
              </time>
              <small className="festival-calendar-date">
                <FestivalDate date={occurrence.startDate} />
                {multipleDays && (
                  <>
                    {" "}
                    – <FestivalDate date={occurrence.lastDate} />
                  </>
                )}
              </small>
              {row.activities.length > 0 && (
                <small className="festival-calendar-date">
                  Activities:{" "}
                  {row.activities
                    .map((a) => a.id.replaceAll("-", " "))
                    .join(", ")}
                </small>
              )}
              {row.sessions.map((session) => (
                <small key={session.id} className="festival-calendar-date">
                  {session.title} ·{" "}
                  <time dateTime={new Date(session.startMs).toISOString()}>
                    {sessionFormatter.format(session.startMs)}
                  </time>{" "}
                  –{" "}
                  <time dateTime={new Date(session.endMs).toISOString()}>
                    {sessionFormatter.format(session.endMs)}
                  </time>
                </small>
              ))}
              {source === "live" &&
                row.status === "enabled" &&
                occurrence.verified && (
                  <FestivalActions row={row} tier={tier} actions={actions} />
                )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The city map's calendar: every event, those on now first, then soonest first. */
export function EventCalendar({
  actions = {},
  discovery,
}: {
  actions?: FestivalCalendarActions;
  discovery?: ReturnType<typeof useFestivalDiscovery>;
} = {}) {
  useTick(15_000);
  const current = useFestivalDiscovery();
  const festival = discovery ?? current;
  const nights = schedule(nightClock()).map((r) => ({
    key: r.id,
    label: r.label,
    where: `at ${clubNames(r.clubs)}`,
    on: r.on,
    quick: false,
    wait: r.on ? r.leftMs : r.inMs,
  }));
  // the quick cycles count in seconds on their own clocks; `in` is seconds
  // until the next one, 0 while it is on
  const quick = [
    {
      key: "pride",
      label: "Pride night",
      where: "in the clubs",
      in: nextPrideNightIn(prideClock()),
    },
    {
      key: "fireworks",
      label: "Fireworks",
      where: "over the beach",
      in: nextShowIn(showClock()),
    },
    {
      key: "parade",
      label: "Pride parade",
      where: "along the boardwalk",
      in: nextParadeIn(paradeClock()),
    },
  ].map((q) => ({
    key: q.key,
    label: q.label,
    where: q.where,
    on: q.in === 0,
    // a quick cycle has no "left" to count: just on
    quick: true,
    wait: q.in * 1000,
  }));
  const contests = contestSchedule(contestClock()).map((r) => ({
    key: r.id,
    label: r.label,
    where: r.where,
    on: r.on,
    quick: false,
    wait: r.on ? r.leftMs : r.inMs,
  }));
  const rows = [...quick, ...nights, ...contests].sort(
    (a, b) => Number(b.on) - Number(a.on) || a.wait - b.wait,
  );
  return (
    <>
      <section className="event-calendar" aria-label="Events">
        <h3>Events this week</h3>
        {/* thirty-odd nights: the list scrolls, so it must take focus for the
          keyboard to scroll it (axe: scrollable-region-focusable) */}
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable scroll container */}
        <ul tabIndex={0} aria-label="Upcoming events">
          {rows.map((r) => (
            <li key={r.key} data-on={r.on}>
              <strong>{r.label}</strong> <small>{r.where}</small>
              <span className="event-when">
                {r.on
                  ? r.quick
                    ? "on now"
                    : `on now · ${formatWait(r.wait)} left`
                  : `in ${formatWait(r.wait)}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <AnnualFestivalCalendar
        rows={festival.rows}
        source={festival.source}
        tier={festival.tier}
        actions={actions}
      />
    </>
  );
}
