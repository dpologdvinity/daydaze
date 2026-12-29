// Mounts the open minigame. Each one is lazy-loaded, since they are big and
// rarely opened. The games themselves live in `src/minigames/`; this file only
// routes by id, supplies the common props and routes the result: a game with a
// prize-desk score goes to `../state/prizeDesk.ts`, the rest report a pay grade.
import { lazy, Suspense, useState } from "react";
import type { MinigameId } from "../../../game/hotspots.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { hostedTrivia } from "../../../game/events/triviaNight.ts";
import { themeOfWeek } from "../../../minigames/trivia/themes.ts";
import type { PayGrade } from "../../../game/economy/wallet.ts";
import type { PrizeGame } from "../../../game/economy/prizes.ts";
import type { BoothId } from "../../../minigames/midway/engine.ts";
import { award } from "../state/prizeDesk.ts";
import { useReducedMotion } from "../../motion.ts";
import { nightClock } from "../../city/events/eventClocks.ts";

// The minigames are big and rarely opened, so their code loads on first play.
const Bassline = lazy(() =>
  import("../../../minigames/bassline/Bassline.tsx").then((m) => ({
    default: m.Bassline,
  })),
);
const LastCall = lazy(() =>
  import("../../../minigames/lastCall/LastCall.tsx").then((m) => ({
    default: m.LastCall,
  })),
);

const Midway = lazy(() =>
  import("../../../minigames/midway/Midway.tsx").then((m) => ({
    default: m.Midway,
  })),
);

const GemGlam = lazy(() =>
  import("../../../minigames/gemGlam/GemGlam.tsx").then((m) => ({
    default: m.GemGlam,
  })),
);

const StarSiege = lazy(() =>
  import("../../../minigames/starSiege/StarSiege.tsx").then((m) => ({
    default: m.StarSiege,
  })),
);

const GameShow = lazy(() =>
  import("../../../minigames/gameShow/GameShow.tsx").then((m) => ({
    default: m.GameShow,
  })),
);

const Trivia = lazy(() =>
  import("../../../minigames/trivia/Trivia.tsx").then((m) => ({
    default: m.Trivia,
  })),
);

// Cabinets whose best round goes to the prize desk (bests, daily challenges).
const PRIZES: Partial<Record<MinigameId, PrizeGame>> = {
  "gem-glam": "gem-glam",
  "star-siege": "star-siege",
  trivia: "trivia",
  "game-show": "game-show",
};

/**
 * The open minigame, drawn over the world (each game draws its own frame);
 * closing returns to the room. Unlisted ids fall through to Last Call, the
 * last branch. A finished round calls `onClose` with its grade, or hands its
 * score to the prize desk and calls `onClose(null)`.
 */
export function GameOverlay({
  game,
  room,
  onClose,
}: {
  game: MinigameId;
  /** Where the game was opened: a trivia night there hosts the trivia. */
  room: RoomId;
  /** Receives the finished round's grade to pay, or null when the player
   * quit or the prize desk paid instead. */
  onClose: (grade: PayGrade | null) => void;
}) {
  const reducedMotion = useReducedMotion();
  // fixed as the game opens, so a night ending mid-round doesn't change it
  const [hosted] = useState(() => hostedTrivia(room, nightClock()));
  // the night's theme, fixed with it (a Tuesday keeps one through midnight UTC)
  const [theme] = useState(() => themeOfWeek(nightClock()).id);
  // Shared close handler for every game: `result` is null when the player quit.
  // Booth games on the midway pay per booth (`midway-<booth>` prizes).
  const done = (
    result: {
      grade: PayGrade;
      score?: number;
      /** Set by games with difficulty levels: the score on the desk's bars. */
      desk?: number;
      booth?: BoothId;
    } | null,
  ) => {
    const prize = result?.booth
      ? (`midway-${result.booth}` as const)
      : PRIZES[game];
    if (prize && result?.score !== undefined) {
      award(prize, result.desk ?? result.score);
      onClose(null);
    } else onClose(result?.grade ?? null);
  };
  return (
    <Suspense fallback={null}>
      {game === "bassline" ? (
        <Bassline onClose={done} reducedMotion={reducedMotion} />
      ) : game === "midway" ? (
        <Midway onClose={done} reducedMotion={reducedMotion} />
      ) : game === "gem-glam" ? (
        <GemGlam onClose={done} reducedMotion={reducedMotion} />
      ) : game === "trivia" ? (
        <Trivia
          onClose={done}
          reducedMotion={reducedMotion}
          hosted={hosted}
          theme={theme}
        />
      ) : game === "game-show" ? (
        <GameShow onClose={done} reducedMotion={reducedMotion} />
      ) : game === "star-siege" ? (
        <StarSiege onClose={done} reducedMotion={reducedMotion} />
      ) : (
        <LastCall onClose={done} reducedMotion={reducedMotion} />
      )}
    </Suspense>
  );
}
