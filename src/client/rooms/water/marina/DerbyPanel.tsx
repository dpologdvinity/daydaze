// Marina Derby board panel: shows the harbormaster's line, the next derby
// window (in local time) when closed, the entry button (disabled in last call
// or when coins < DERBY_FEE, hidden once entered), the live seeded NPC field
// leaderboard, and a result card after a finished trip. Pure contest rules
// live in `src/game/events/contests.ts`; save state flows through `./derbyDesk.ts`.
import { useMemo, type JSX } from "react";
import {
  DERBY_FEE,
  DERBY_LAST_CALL_MS,
  DERBY_PRIZES,
  DERBY_SHOWED_UP,
  activeWindow,
  contestSchedule,
  fieldFor,
  placing,
  type AnglerEntry,
} from "../../../../game/events/contests.ts";
import { pickLine, seededRng } from "../../../../game/dialogue/pick.ts";
import type {
  DialogueContext,
  DialogueSituation,
} from "../../../../game/dialogue/types.ts";
import { contestClock } from "../../../city/events/eventClocks.ts";
import { Card, Panel } from "../../../ui/kit/index.ts";
import { derbyDesk } from "./derbyDesk.ts";

// Dialogue context for the harbormaster lines at Starboard Marina.
const MARINA_CONTEXT: DialogueContext = {
  venue: "marina",
  neighborhood: "beachside",
};

/** 1st, 2nd, 3rd, 4th... ordinal formatting for podium results. */
function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** Short local HH:MM time (e.g. "11:00") for the entry cutoff label. */
function formatLocalTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Local weekday + time for the next derby window when closed. */
function formatNextWindow(ms: number): string {
  return new Date(ms).toLocaleString([], {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Small deterministic hash so dialogue lines stay stable for a given state. */
function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Leaderboard row including a flag for the player's own entry. */
type BoardRow = AnglerEntry & { isPlayer: boolean };

/**
 * Marina Derby board shown in the marina room's `Derby` panel tab.
 * Optional `now` prop allows tests to pin the clock deterministically.
 */
export function DerbyPanel({ now: nowProp }: { now?: number }): JSX.Element {
  const { contests, coins, enter } = derbyDesk.use();
  const now = nowProp ?? contestClock();
  const win = activeWindow("marina-derby", now);
  const record =
    win && Object.hasOwn(contests.windows, win.id)
      ? contests.windows[win.id]
      : undefined;

  const status: "closed" | "open" | "entered" | "done" = !win
    ? "closed"
    : !record
      ? "open"
      : record.kg === null
        ? "entered"
        : "done";

  const winId = win?.id ?? null;
  const field = useMemo(() => (winId ? fieldFor(winId) : []), [winId]);
  const playerKg = status === "done" && record ? record.kg : null;
  const place = playerKg !== null ? placing(playerKg, field) : null;
  const payout =
    place !== null ? (DERBY_PRIZES[place - 1] ?? 0) + DERBY_SHOWED_UP : 0;

  const nextRow = contestSchedule(now).find((r) => r.id === "marina-derby");
  const nextStartMs = nextRow && !nextRow.on ? now + nextRow.inMs : now;
  const nextText = formatNextWindow(nextStartMs);
  const lastCall = win ? win.endMs - now <= DERBY_LAST_CALL_MS : false;
  const closeText = win ? formatLocalTime(win.endMs) : "";

  const situation: DialogueSituation =
    status === "closed"
      ? "tapped"
      : status === "done" && place !== null
        ? place === 1
          ? "contest-won"
          : place <= 3
            ? "contest-placed"
            : "contest-lost"
        : "event-marina-derby";

  const line = useMemo(
    () =>
      pickLine({
        role: "harbormaster",
        situation,
        context: { ...MARINA_CONTEXT, item: nextText },
        rng: seededRng(seedOf(`${winId ?? "closed"}:${status}:${place ?? 0}`)),
      }).text,
    [situation, winId, status, place, nextText],
  );

  const rows: BoardRow[] = useMemo(() => {
    const list: BoardRow[] = field.map((a) => ({ ...a, isPlayer: false }));
    if (playerKg !== null) {
      list.push({ name: "You", kg: playerKg, isPlayer: true });
      list.sort(
        (a, b) =>
          b.kg - a.kg ||
          Number(b.isPlayer) - Number(a.isPlayer) ||
          a.name.localeCompare(b.name),
      );
    }
    return list;
  }, [field, playerKg]);

  const enterDisabled = lastCall || coins < DERBY_FEE || !enter;

  return (
    <Panel
      title="Marina Derby"
      className="game-panel"
      aria-label="Marina Derby"
      data-derby={status}
      data-derby-place={place !== null ? String(place) : undefined}
    >
      <p className="game-call">{line}</p>

      {status === "closed" && (
        <p className="game-call" role="status">
          Next derby: {nextText}
        </p>
      )}

      {status === "open" && win && (
        <>
          <button
            type="button"
            className="game-main"
            disabled={enterDisabled}
            onClick={() => enter?.(win.id)}
          >
            Enter ({DERBY_FEE} coins, fish before {closeText})
          </button>
          {lastCall && (
            <p className="game-call" role="status">
              Last call — entry closed for this window.
            </p>
          )}
          {!lastCall && coins < DERBY_FEE && (
            <p className="game-call" role="status">
              Need {DERBY_FEE} coins to enter.
            </p>
          )}
        </>
      )}

      {status === "entered" && (
        <p className="game-call" role="status">
          You&apos;re in — cast off the long dock before {closeText}.
        </p>
      )}

      {status === "done" && place !== null && playerKg !== null && (
        <Card title="Derby result" role="status">
          <p className="game-call">
            {ordinal(place)} of {field.length + 1}, {playerKg.toFixed(1)} kg, +
            {payout} coins
          </p>
        </Card>
      )}

      {win && rows.length > 0 && (
        <ol aria-label="Derby standings">
          {rows.map((row) => (
            <li
              key={row.isPlayer ? "player" : row.name}
              data-player={row.isPlayer ? "true" : undefined}
            >
              <span>{row.name}</span> — <span>{row.kg.toFixed(1)} kg</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
