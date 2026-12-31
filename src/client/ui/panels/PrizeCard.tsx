// The prize card that slides in after a scored game: grade, score, coins paid,
// a personal-best ribbon and any daily challenge bonus. It reads the prizeDesk
// store (`../state/prizeDesk.ts`, which grades and pays the score) and
// dismisses itself after 5 s; a new prize restarts the timer. Mounted by `App.tsx`.

import { Card, Button } from "../kit/index.ts";
import { useEffect } from "react";
import { PRIZE_TABLES } from "../../../game/economy/prizes.ts";
import { ONLINE } from "../../net/online.ts";
import { dismissPrize, prizeDesk } from "../state/prizeDesk.ts";
import { openWeeklyBoard } from "../state/weeklyBoardStore.ts";

/** How long the card stays up, in ms. */
const SHOW_MS = 5000;
// `?prizehold=1` keeps the card up until dismissed, for tests: a slow runner
// can poll less often than every 5 s and miss the card. Development builds only.
const HOLD =
  import.meta.env.DEV &&
  new URLSearchParams(window.location.search).get("prizehold") === "1";

/** The prize card a finished game slides in: the grade, the score, the coins
 * paid, XP, a note, a personal-best ribbon and any daily challenge bonus; with
 * online play on, also a shortcut to that game's weekly board. */
export function PrizeCard() {
  // `at` changes with each new prize, which restarts the dismiss timer below.
  const { shown, at, challenge, xp, note } = prizeDesk.use();
  useEffect(() => {
    if (!shown || HOLD) return;
    const id = window.setTimeout(dismissPrize, SHOW_MS);
    return () => window.clearTimeout(id);
  }, [shown, at]);
  if (!shown) return null;
  const table = PRIZE_TABLES[shown.game];
  return (
    <Card
      title={table.label}
      onClose={dismissPrize}
      closeLabel="Close prize"
      className="prize-card"
      data-grade={shown.grade}
      role="status"
      aria-label="Prize"
    >
      <p className="prize-grade" aria-label={`Grade ${shown.grade}`}>
        {shown.grade}
      </p>
      <div>
        <p className="prize-score">{table.format(shown.score)}</p>
        <p className="prize-coins">+{shown.coins} coins</p>
        {xp > 0 && <p className="prize-xp">+{xp} XP</p>}
        {note && <p className="prize-note">{note}</p>}
        {shown.best && <p className="prize-best">New personal best!</p>}
        {challenge > 0 && (
          <p className="prize-best">Daily challenge done! +{challenge}</p>
        )}
        {ONLINE && (
          <Button
            type="button"
            className="prize-board-btn"
            onClick={() => {
              openWeeklyBoard(shown.game);
              dismissPrize();
            }}
          >
            Weekly board
          </Button>
        )}
      </div>
    </Card>
  );
}
