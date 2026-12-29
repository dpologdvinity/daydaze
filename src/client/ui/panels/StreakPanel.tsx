// The daily streak on screen: the panel and celebration. The panel is the
// 30-day calendar, the milestone ladder and the weekly freeze; the celebration
// is a card with a burst and a chime on days 3, 7, 14 and 30. Loaded on demand
// (`App.tsx`); the menu's Daily streak button opens it; the store is
// `../hud/Streak.tsx` and the rules are in `src/game/economy/streak.ts` and
// `streakCalendar.ts`. With prefers-reduced-motion the burst is left out
// (`../styles/motion.css` stills the rest). Days are UTC days since the epoch.

import { Sheet } from "../kit/index.ts";
import { useEffect, useRef, type CSSProperties, type JSX } from "react";
import { playStreakMilestone } from "../../../audio/streakSound.ts";
import { dayOf } from "../../../game/economy/challenges.ts";
import {
  flameTier,
  liveStreak,
  STREAK_REWARDS,
  type StreakReward,
  type StreakSave,
} from "../../../game/economy/streak.ts";
import {
  calendar,
  freezeReady,
  nextMilestone,
  type DayState,
} from "../../../game/economy/streakCalendar.ts";
import { usePrefersReducedMotion } from "../../motion.ts";
import { streakDesk } from "../hud/Streak.tsx";

/** A flame in layers; `tier` 0..5 sets its size, color and glow (CSS). */
export function Flame({ tier }: { tier: number }): JSX.Element {
  return (
    <svg
      className="streak-flame"
      data-tier={tier}
      viewBox="0 0 24 32"
      width="24"
      height="32"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="flame-outer"
        d="M12 1c1 5 8 8 8 17a8 8 0 0 1-16 0c0-4 2-6 3-8 1 2 2 3 3 3 0-4-1-8 2-12z"
      />
      <path
        className="flame-mid"
        d="M12 11c.7 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2-5.5 1 1.5 2 2 2.5 2 0-2.5-.5-4 .5-6.5z"
      />
      <path
        className="flame-core"
        d="M12 19c.5 2 2.5 3 2.5 5.2a2.5 2.5 0 0 1-5 0C9.5 22 11.5 21 12 19z"
      />
    </svg>
  );
}

// Store writers: close the calendar, or dismiss the milestone card.
const closeStreak = () => streakDesk.set({ open: false });
const endCelebration = () => streakDesk.set({ celebrate: null });

/** Number of sparks in the celebration burst. */
const SPARKS = 28;
/** Spark colors, cycled by index. */
const SPARK_COLORS = ["#ffb02e", "#ff2f9a", "#f7e7c6", "#d9c8ff", "#ff7a2f"];

/** Sparks that fly out from the card's center. Angle, distance, color and
 * delay derive from the index (CSS variables `--a`, `--d`, `--c`, `--t`), so
 * every render and every player sees the same burst. */
function Burst(): JSX.Element {
  return (
    <div className="streak-burst" aria-hidden="true">
      {Array.from({ length: SPARKS }, (_, i) => {
        const style: CSSProperties & Record<`--${string}`, string> = {
          "--a": `${(i * 360) / SPARKS + (i % 2) * 6}deg`,
          "--d": `${150 + (i % 4) * 46}px`,
          "--c": SPARK_COLORS[i % SPARK_COLORS.length],
          "--t": `${(i % 7) * 40}ms`,
        };
        return <i key={i} style={style} />;
      })}
    </div>
  );
}

/** Hands focus to the Menu toggle, where the calendar was opened from. */
const focusMenu = () =>
  document.querySelector<HTMLElement>(".menu-open")?.focus();

// Headline per milestone day (keys match STREAK_REWARDS days); others fall back to "<n> days!".
const REWARD_TITLES: Record<number, string> = {
  3: "Three days running!",
  7: "A whole week!",
  14: "Two weeks strong!",
  30: "A month of Daydaze!",
};

/** The big card for a milestone: the burst, the flame, the haul. */
function Celebration({ reward }: { reward: StreakReward }): JSX.Element {
  const reduced = usePrefersReducedMotion();
  // The card's two buttons: refs let the Tab handler keep focus inside the card.
  const closeBtn = useRef<HTMLButtonElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  // the card takes focus and gives it back when it goes; if Escape closed the
  // calendar under it too, what it took focus from is gone, so use the Menu
  useEffect(() => {
    const from = document.activeElement;
    done.current?.focus();
    return () => {
      if (from instanceof HTMLElement && from.isConnected) from.focus();
      else focusMenu();
    };
  }, []);
  // The chime rises with the milestone: 3 days is quietest, 30 days (1.0) the grandest.
  useEffect(() => {
    playStreakMilestone(reward.day / 30);
  }, [reward]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") endCelebration();
      // cycle between close and done so Tab/Shift+Tab stay inside the card
      else if (e.key === "Tab") {
        const first = closeBtn.current;
        const last = done.current;
        if (!first || !last) return;
        e.preventDefault();
        if (e.shiftKey) {
          (document.activeElement === first ? last : first).focus();
        } else {
          (document.activeElement === last ? first : last).focus();
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div className="streak-celebrate">
      {!reduced && <Burst />}
      <section
        className="streak-card"
        role="dialog"
        aria-label="Streak milestone"
        data-tier={flameTier(reward.day)}
      >
        <button
          type="button"
          ref={closeBtn}
          className="popup-close streak-card-close"
          aria-label="Close streak milestone"
          onClick={endCelebration}
        >
          ×
        </button>
        <Flame tier={flameTier(reward.day)} />
        <p className="streak-card-day">{reward.day}-day streak</p>
        <h2>{REWARD_TITLES[reward.day] ?? `${reward.day} days!`}</h2>
        <ul className="streak-haul">
          <li>+{reward.coins} coins</li>
          {reward.item && <li>A new outfit for your closet</li>}
        </ul>
        <button type="button" ref={done} onClick={endCelebration}>
          Keep it burning
        </button>
      </section>
    </div>
  );
}

// Screen-reader word for each calendar cell state.
const STATE_WORDS: Record<DayState, string> = {
  lit: "played",
  frozen: "freeze",
  today: "today",
  missed: "missed",
};

// A unix day number as a Date (midnight UTC); labels format it in UTC too so the day never shifts.
const dateOf = (day: number) => new Date(day * 86_400_000);
const dayLabel = (day: number) =>
  dateOf(day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

// Column headings of the Monday-first calendar grid.
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** The calendar, milestone ladder and freeze status, plus the celebration.
 * Always mounted so a check-in at load can celebrate with the panel shut.
 * `streak` is the saved streak; open state and the pending milestone come
 * from `streakDesk`. */
export function StreakPanel({ streak }: { streak: StreakSave }): JSX.Element {
  const { open, celebrate, froze } = streakDesk.use();
  // The sheet's title (focus target on open) and the sheet itself.
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  // The calendar opens from the menu, which closes and drops its focused
  // button: move focus into the calendar, and on close hand it back to the
  // Menu toggle if it fell to the page.
  useEffect(() => {
    // a milestone card showing keeps the focus; the calendar takes it after,
    // unless the card already handed it back to a control in the calendar
    if (!open || celebrate) return;
    if (!panel.current?.contains(document.activeElement))
      heading.current?.focus();
    return () => {
      if (document.activeElement === document.body) focusMenu();
    };
  }, [open, celebrate]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeStreak();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  const today = dayOf(Date.now());
  // The streak as of today (a streak that has lapsed reads 0), its flame size,
  // the next reward not yet reached (or undefined) and the last 30 days, oldest first.
  const count = liveStreak(streak, today);
  const tier = flameTier(count);
  const next = nextMilestone(count);
  const cal = calendar(streak, today);
  // the grid is Monday-first: pad before the oldest day to its weekday
  // (unix day 0 was a Thursday, hence + 3)
  const lead = (cal[0].day + 3) % 7;
  return (
    <>
      {celebrate && <Celebration reward={celebrate} />}
      {open && (
        <Sheet
          title="Daily streak"
          titleRef={heading}
          onClose={closeStreak}
          closeLabel="Close"
          ref={panel}
          className="home-panel streak-panel"
          role="dialog"
          aria-label="Daily streak"
          data-tier={tier}
        >
          <div className="streak-hero">
            <Flame tier={tier} />
            <p className="streak-count" aria-label={`${count} days`}>
              {count}
            </p>
            <p className="streak-sub">
              {count === 0
                ? "Start a streak: come back tomorrow too."
                : `day${count === 1 ? "" : "s"} in a row · best ${streak.best}`}
            </p>
            {froze && (
              <p className="streak-saved" role="status">
                A streak freeze saved your streak!
              </p>
            )}
          </div>
          {next && (
            <div
              className="streak-next"
              role="progressbar"
              aria-label={`Next reward at day ${next.day}`}
              aria-valuemin={0}
              aria-valuemax={next.day}
              aria-valuenow={count}
            >
              <span style={{ width: `${(count / next.day) * 100}%` }} />
              <small>
                {next.day - count} to day {next.day}: {next.coins} coins
                {next.item ? " + an outfit" : ""}
              </small>
            </div>
          )}
          <h3>Last 30 days</h3>
          <ol className="streak-cal" aria-label="Last 30 days">
            {WEEKDAYS.map((w, i) => (
              <li key={`h${i}`} className="streak-cal-head" aria-hidden="true">
                {w}
              </li>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <li key={`p${i}`} className="streak-cal-pad" aria-hidden="true" />
            ))}
            {cal.map((c) => (
              <li
                key={c.day}
                className="streak-day"
                data-state={c.state}
                aria-label={`${dayLabel(c.day)}: ${STATE_WORDS[c.state]}`}
              >
                {dateOf(c.day).getUTCDate()}
              </li>
            ))}
          </ol>
          <p className="streak-freeze" data-ready={freezeReady(streak, today)}>
            {freezeReady(streak, today)
              ? "Streak freeze ready: one missed day this week is on us."
              : "Streak freeze used this week. It returns on Monday."}
          </p>
          <h3>Rewards</h3>
          <ul className="streak-ladder">
            {STREAK_REWARDS.map((r) => (
              <li key={r.day} data-done={count >= r.day}>
                <strong>Day {r.day}</strong>
                <span>
                  {r.coins} coins{r.item ? " · outfit" : ""}
                </span>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}
