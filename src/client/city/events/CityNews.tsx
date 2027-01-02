// A dismissible HUD ticker of city headlines built from the weekly score
// boards (speedway, bowling, runway) of the online session and verified live
// annual festivals, including offline play. Refreshes score news every five
// minutes and rotates the combined headline every ten seconds.
import { useEffect, useState } from "react";
import { boardHeadline } from "../../../game/city/events/news.ts";
import { onlineSession } from "../../net/online.ts";
import { startSession } from "../../net/session.ts";
import { festivalHeadlines } from "../../../game/events/festivals/discovery.ts";
import { useFestivalDiscovery } from "./festivalDiscovery.ts";
import { requestCityMap } from "../../ui/state/cityMapRequest.ts";
import { CloseIcon } from "../../ui/icons.tsx";

/** Score boards polled for headlines: server game id plus the label shown. */
const BOARDS = [
  { game: "speedway", label: "Speedway" },
  { game: "bowling", label: "Bowling" },
  { game: "runway", label: "Runway" },
] as const;

/** Fetch weekly standings independently of the offline festival calendar. */
export function CityNews() {
  const { rows, source } = useFestivalDiscovery();
  const festivalNews = source === "live" ? festivalHeadlines(rows) : [];
  const [headlines, setHeadlines] = useState<string[]>([]);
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

    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, []);
  return <CityNewsTicker festivalNews={festivalNews} scoreNews={headlines} />;
}

/** Rotate the two sources together, with a city map shortcut for festivals. */
export function CityNewsTicker({
  festivalNews,
  scoreNews,
}: {
  festivalNews: readonly string[];
  scoreNews: readonly string[];
}) {
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const items = [...festivalNews, ...scoreNews];
  useEffect(() => {
    if (items.length < 2) return;
    const rotate = window.setInterval(() => setIndex((n) => n + 1), 10_000);
    return () => window.clearInterval(rotate);
  }, [items.length]);
  const current = index % items.length;
  const headline = items[current];
  return headline && !dismissed ? (
    <div className="city-news" role="note" aria-label="City news">
      <span>{headline}</span>
      {current < festivalNews.length && (
        <button type="button" onClick={requestCityMap}>
          City map
        </button>
      )}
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
