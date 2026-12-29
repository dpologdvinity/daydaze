// The jail panel: the sentence countdown, plus the ways to shorten it
// (push-ups, a card game with the guard, a rhythm set, or paying bail). The
// countdown reads the saved end time, so reloads resume it; release fires once
// the time reaches zero. Sentence rules (bail price, time off) live in
// `src/game/jail/jail.ts`; this file only shows them and reports changes
// through its callbacks. Mounted by `App.tsx` while the player is jailed.

import { Panel } from "../kit/index.ts";
import { lazy, Suspense, useEffect, useState } from "react";
import {
  bailCost,
  bailOut,
  canDoPushups,
  goodBehavior,
  PUSHUP_COOLDOWN_MS,
  remainingMs,
  rhythmService,
  type JailSave,
} from "../../../game/jail/jail.ts";
import { CardTable } from "../panels/CardTable.tsx";

// The rhythm game loads on demand: most players never see the jail.
const Bassline = lazy(() =>
  import("../../../minigames/bassline/Bassline.tsx").then((m) => ({
    default: m.Bassline,
  })),
);

/** Formats a duration as m:ss, rounding seconds up so it never shows 0:00 while time remains. */
function clock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/**
 * The sentence countdown. It reads the saved end time, so a reload resumes it.
 * `onChange` receives each shortened sentence, `onPayBail` the coins to charge,
 * and `onRelease` fires once when the sentence ends (time up, bail, or time
 * knocked off to nothing).
 */
export function JailHud({
  jail,
  coins,
  onChange,
  onPayBail,
  onRelease,
}: {
  jail: JailSave;
  coins: number;
  onChange: (jail: JailSave) => void;
  onPayBail: (coins: number) => void;
  onRelease: () => void;
}) {
  // Wall-clock "now", refreshed every 500 ms to drive the countdown.
  const [now, setNow] = useState(() => Date.now());
  // The last result line under the buttons (time earned off, bail shortfall).
  const [note, setNote] = useState("");
  // The card table / rhythm game overlays are open.
  const [cards, setCards] = useState(false);
  const [rhythm, setRhythm] = useState(false);
  // The player collapsed the panel to a "Sentence" chip.
  const [hidden, setHidden] = useState(false);
  const [pushupAt, setPushupAt] = useState<number | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const left = remainingMs(jail, now);
  // A sentence is set (endsAt is null when free); `done` means it just ran out.
  const serving = jail.endsAt !== null;
  const done = serving && left === 0;
  useEffect(() => {
    if (done) onRelease();
  }, [done, onRelease]);

  // Applies a shortened sentence and releases at once if nothing is left.
  const shorten = (next: JailSave) => {
    onChange(next);
    if (next.endsAt === null) onRelease();
  };

  return (
    <>
      {hidden ? (
        <button
          type="button"
          className="hud-restore-chip jail-hud-chip"
          aria-label="Show sentence"
          onClick={() => setHidden(false)}
        >
          Sentence
        </button>
      ) : (
        <Panel
          title="Your sentence"
          className="home-panel jail-hud"
          aria-label="Your sentence"
          onClose={() => setHidden(true)}
          closeLabel="Hide sentence"
        >
          <p role="timer" className="jail-clock">
            {serving ? `Time left: ${clock(left)}` : "Free to go."}
          </p>
          <button
            type="button"
            disabled={!serving || done}
            onClick={() => setCards(true)}
          >
            Play cards with the guard
          </button>
          <button
            type="button"
            disabled={!serving || done || !canDoPushups(pushupAt, now)}
            onClick={() => {
              const at = Date.now();
              if (!canDoPushups(pushupAt, at)) return;
              setPushupAt(at);
              shorten(goodBehavior(jail, at));
              setNote(
                `Push-ups in the yard: 30 seconds off. Rest ${Math.round(PUSHUP_COOLDOWN_MS / 1000)} s.`,
              );
            }}
          >
            Push-ups in the yard (-30 s)
          </button>
          <button
            type="button"
            disabled={!serving || done}
            onClick={() => {
              const paid = bailOut(jail, Date.now(), coins);
              if (paid === null) {
                setNote(
                  `Bail is ${bailCost(jail, now)} coins and you have ${coins}. Play cards or wait it out.`,
                );
                return;
              }
              onPayBail(paid.coins);
              onChange(paid.jail);
              onRelease();
            }}
          >
            Use the phone: bail ({bailCost(jail, now)} coins)
          </button>
          <button
            type="button"
            disabled={!serving || done || cards || rhythm}
            onClick={() => setRhythm(true)}
          >
            Play a rhythm set for time off
          </button>
          <p role="status" className="home-note">
            {note}
          </p>
        </Panel>
      )}
      {rhythm && serving && !done && (
        <Suspense fallback={null}>
          <Bassline
            onClose={(result) => {
              setRhythm(false);
              // The service shortens the sentence only for a high enough grade;
              // an unchanged object means no time was earned (or the game was quit).
              const next = rhythmService(
                jail,
                Date.now(),
                result?.grade ?? null,
              );
              if (next === jail) {
                setNote("Earn a B or better to take a minute off.");
              } else {
                shorten(next);
                setNote("Community service: a minute off.");
              }
            }}
          />
        </Suspense>
      )}
      {cards && serving && !done && (
        <CardTable
          onWin={() => {
            const t = Date.now();
            // a win at cards is a minute's good behavior
            shorten(goodBehavior(goodBehavior(jail, t), t));
            setNote("You beat the guard at cards: a minute off.");
          }}
          onClose={() => setCards(false)}
        />
      )}
    </>
  );
}
