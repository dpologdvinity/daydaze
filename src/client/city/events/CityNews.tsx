// A dismissible HUD ticker of city headlines built from the weekly score
// boards (speedway, bowling, runway) of the online session. Without an online
// session (single-player or offline) it renders nothing. Refreshes every five
// minutes and rotates the headline every ten seconds.
import { useEffect, useState } from "react";
import { boardHeadline } from "../../../game/city/events/news.ts";
import { onlineSession } from "../../net/online.ts";
import { startSession } from "../../net/session.ts";
import { CloseIcon } from "../../ui/icons.tsx";

/** Score boards polled for headlines: server game id plus the label shown. */
const BOARDS = [
  { game: "speedway", label: "Speedway" },
  { game: "bowling", label: "Bowling" },
  { game: "runway", label: "Runway" },
] as const;

/** The headline ticker; null while empty, dismissed or offline. */
export function CityNews() {
  const [headlines, setHeadlines] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    const session = onlineSession();
    if (!session) return;
    let live = true;
    const refresh = () => {
      void startSession(session).then(async () => {
        if (!live || !session.identity()) return;
        const items = await Promise.all(
          BOARDS.map(async ({ game, label }) => {
            const reply = await session.progress.scoreBoard(game);
            return reply.ok ? boardHeadline(label, reply.value.entries) : null;
          }),
        );
        if (live)
          setHeadlines(items.filter((item): item is string => item !== null));
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 300_000);
    const rotate = window.setInterval(() => setIndex((n) => n + 1), 10_000);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.clearInterval(rotate);
    };
  }, []);
  const headline = headlines[index % headlines.length];
  return headline && !dismissed ? (
    <div className="city-news" role="note" aria-label="City news">
      <span>{headline}</span>
      <button
        type="button"
        className="popup-close"
        aria-label="Hide city news"
        onClick={() => setDismissed(true)}
      >
        <CloseIcon />
      </button>
    </div>
  ) : null;
}
