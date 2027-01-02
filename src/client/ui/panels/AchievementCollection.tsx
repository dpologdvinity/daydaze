// Achievement book and nonblocking celebration; actions are committed by App's
// save reducer. The current equipped badge also appears on the local nametag.
import { useEffect, useRef, useState } from "react";
import {
  achievementRows,
  verifiedAchievementReward,
  type AchievementProgress,
} from "../../../game/economy/achievementProgress.ts";
import type { Stats } from "../../../game/economy/achievements.ts";
import { playFanfare } from "../../../audio/worldSounds.ts";
import { collectionsBook } from "../state/collectionsBook.ts";
import { Button } from "../kit/index.ts";

type Row = ReturnType<typeof achievementRows>[number];

/** Browse milestone progress, claim once, and select an earned badge. */
export function AchievementCollection({
  progress,
  guest,
  verified,
  onClaim,
  onEquip,
}: {
  progress: AchievementProgress | undefined;
  guest: boolean;
  verified: Stats;
  onClaim: (id: string) => Promise<boolean>;
  onEquip: (id: string | null) => void;
}) {
  const rows = achievementRows(progress, guest);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  async function claim(id: string) {
    if (pending) return;
    setPending(id);
    setError("");
    try {
      if (!(await onClaim(id)))
        setError(
          "Reward not confirmed. Reconnect or finish another activity and try again.",
        );
    } catch {
      setError("Reward could not be confirmed. Try again.");
    } finally {
      setPending(null);
    }
  }
  const [onlyEarned, setOnlyEarned] = useState(false);
  const earned = rows.filter((row) => row.earned);
  return (
    <section
      className="collections-page achievement-page"
      aria-label="Achievements"
    >
      <h3>
        {earned.length} / {rows.length} milestones earned
      </h3>
      <p>
        Earn milestones as you explore and play. Equip a badge to show it on
        your name tag.
      </p>
      <Button
        aria-pressed={onlyEarned}
        onClick={() => setOnlyEarned(!onlyEarned)}
      >
        {onlyEarned ? "Show all" : "Earned only"}
      </Button>
      {error && <p role="alert">{error}</p>}
      <ul className="closet-sets achievement-list">
        {(onlyEarned ? earned : rows).map((row) => (
          <li key={row.id} data-tier={row.earned ? row.tier : undefined}>
            <div>
              <strong>{row.title}</strong>
              <small>{row.description}</small>
              {row.target > 0 && (
                <progress
                  aria-label={row.title + " progress"}
                  value={row.current}
                  max={row.target}
                />
              )}
              {row.earned && <small>{row.tier} · earned</small>}
            </div>
            {row.earned && (
              <div className="achievement-actions">
                {!row.claimed &&
                  (guest || verifiedAchievementReward(verified, row.id)) && (
                    <Button
                      disabled={pending !== null}
                      onClick={() => void claim(row.id)}
                    >
                      Claim {row.xp} XP
                    </Button>
                  )}
                {row.claimed && <small>Reward claimed</small>}
                <Button
                  aria-pressed={row.equipped}
                  onClick={() => onEquip(row.equipped ? null : row.id)}
                >
                  {row.equipped ? "Unequip" : "Equip"}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Only unacknowledged unlocks are celebrated; dismissal persists on reload. */
export function AchievementMoment({
  progress,
  muted,
  onDismiss,
}: {
  progress: AchievementProgress | undefined;
  muted: boolean;
  onDismiss: (id: string) => void;
}) {
  const row: Row | undefined = achievementRows(progress).find(
    (entry) => entry.earned && !entry.seen,
  );
  const next = row?.id;
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useEffect(() => {
    if (!next) return;
    const timer = window.setTimeout(() => dismiss.current(next), 6500);
    return () => window.clearTimeout(timer);
  }, [next]);
  useEffect(() => {
    if (next && !muted) playFanfare(0.6);
  }, [next, muted]);
  return row ? (
    <aside
      className="rank-moment"
      role="status"
      aria-label="Achievement unlocked"
    >
      <strong>Achievement unlocked!</strong>
      <p>{row.title}</p>
      <small>
        {row.tier} · {row.description}
      </small>
      <Button
        onClick={() => {
          collectionsBook.set({ open: true, tab: "Achievements" });
          onDismiss(row.id);
        }}
      >
        View collection
      </Button>
      <Button onClick={() => onDismiss(row.id)}>Dismiss</Button>
    </aside>
  ) : null;
}
