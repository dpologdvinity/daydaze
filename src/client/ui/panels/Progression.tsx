// The level chip on the venue card and rank celebrations.
// Rank celebrations observe committed progress; they never grant rewards or
// replay them on load.
import { useEffect, useRef, useState } from "react";
import { playFanfare } from "../../../audio/worldSounds.ts";
import {
  LADDERS,
  RANKS,
  levelOf,
  levelStart,
  rankOf,
  totalXp,
  type Ladder,
  type Progression,
} from "../../../game/progression/progression.ts";
import { Chip } from "../kit/index.ts";

export const LADDER_LABELS: Record<Ladder, string> = {
  street: "Street",
  fame: "Fame",
  hustle: "Hustle",
};
/** The level chip: "Lv n" and a 64 px XP bar. The group, the bar's name and the
 * spelled-out level and XP stay for screen readers. */
export function ProgressionHud({ progression }: { progression: Progression }) {
  const xp = totalXp(progression);
  const level = levelOf(xp);
  const gained = xp - levelStart(level);
  const needed = levelStart(level + 1) - levelStart(level);
  const detail = level === 100 ? "Max level" : `${gained} / ${needed} XP`;
  return (
    <Chip
      className="level-hud"
      role="group"
      aria-label="Your level"
      title={detail}
    >
      <span aria-hidden="true">Lv {level}</span>
      <span className="sr-only">Level {level}</span>
      <progress
        aria-label="XP to next level"
        value={level === 100 ? 1 : gained}
        max={level === 100 ? 1 : needed}
      />
      <small className="sr-only">{detail}</small>
    </Chip>
  );
}

export function RankMoment({
  progression,
  muted,
}: {
  progression: Progression;
  muted: boolean;
}) {
  const previous = useRef(progression);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    const promotions = LADDERS.filter(
      (ladder) =>
        rankOf(progression.xp[ladder]) > rankOf(previous.current.xp[ladder]),
    );
    previous.current = progression;
    if (promotions.length === 0) return;
    setMessage(
      promotions
        .map(
          (ladder) =>
            `${LADDER_LABELS[ladder]} · ${RANKS[ladder][rankOf(progression.xp[ladder])]}`,
        )
        .join(" / "),
    );
    if (!muted) playFanfare(1);
  }, [progression, muted]);
  useEffect(() => {
    if (message === null) return;
    const timer = window.setTimeout(() => setMessage(null), 6000);
    return () => window.clearTimeout(timer);
  }, [message]);
  return message === null ? null : (
    <aside className="rank-moment" role="status" aria-label="Rank up">
      <span aria-hidden="true">✦</span>
      <strong>Rank up!</strong>
      <p>{message}</p>
      <small>New title earned · coin bonus added</small>
      <button
        type="button"
        aria-label="Close rank up"
        onClick={() => setMessage(null)}
      >
        ×
      </button>
    </aside>
  );
}
