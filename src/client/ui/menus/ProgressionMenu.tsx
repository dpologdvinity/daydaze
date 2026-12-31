// The Game menu's progression details: the three XP ladders, the career shift
// ladders and the earned name tag picker. Display only: ranks, XP thresholds
// and pay come from `src/game/progression/progression.ts` and
// `src/game/economy/careers.ts`. Both exports are lazy-loaded by `Overlay.tsx`;
// the always-on level badge is `../panels/Progression.tsx`.
import {
  CAREERS,
  CAREER_DEFS,
  PROMOTION_BONUS,
  RANK_SHIFTS,
  RAISE_PER_RANK,
  careerRank,
  careerShifts,
} from "../../../game/economy/careers.ts";
import type { ShiftsSave } from "../../../game/economy/shifts.ts";
import {
  LADDERS,
  RANKS,
  RANK_XP,
  rankOf,
  type Ladder,
  type Progression,
} from "../../../game/progression/progression.ts";
import { LADDER_LABELS } from "../panels/Progression.tsx";

// One-line description of how to earn XP on each ladder.
const HINTS: Record<Ladder, string> = {
  street: "Race, explore, play sports, or get into trouble.",
  fame: "Perform, play, and visit event nights.",
  hustle: "Work a counter, cook, fish, or make pottery.",
};

/**
 * Collapsible per-ladder rank with XP progress to the next rank (rank is
 * 0-based internally, shown as rank+1 of 10), then the career shift ladders
 * (rank from shifts worked; pay rises by RAISE_PER_RANK per rank). Ranks at or
 * below the current one are marked `data-earned`.
 */
export function LadderPanel({
  progression,
  shifts,
}: {
  progression: Progression;
  shifts: ShiftsSave;
}) {
  return (
    <section className="ladder-panel" aria-label="Your progression">
      <h3>Your climb</h3>
      <p>Every game moves you forward. Choose the path you enjoy.</p>
      {LADDERS.map((ladder) => {
        const rank = rankOf(progression.xp[ladder]);
        // XP threshold of the next rank; undefined at the top rank.
        const next = RANK_XP[rank + 1];
        return (
          <details key={ladder} className="ladder" data-ladder={ladder}>
            <summary>
              <strong>{LADDER_LABELS[ladder]}</strong>
              <span>{RANKS[ladder][rank]}</span>
              <small>{rank + 1} / 10</small>
            </summary>
            <p>{HINTS[ladder]}</p>
            {/* Progress within the current rank; full (1 of 1) at the top rank. */}
            <progress
              aria-label={`${LADDER_LABELS[ladder]} rank progress`}
              value={
                next === undefined ? 1 : progression.xp[ladder] - RANK_XP[rank]
              }
              max={next === undefined ? 1 : next - RANK_XP[rank]}
            />
            <p>
              {next === undefined
                ? "Top rank reached"
                : `${next - progression.xp[ladder]} XP to ${RANKS[ladder][rank + 1]}`}
            </p>
            <ol>
              {RANKS[ladder].map((name, index) => (
                <li key={name} data-earned={index <= rank}>
                  <span>{name}</span>
                  <small>
                    {RANK_XP[index].toLocaleString("en-US")} XP
                    {/* Rank-up coin bonus: 100 coins per rank index (as paid by the progression rules). */}
                    {index > 0 ? ` · +${index * 100} coins` : ""}
                  </small>
                </li>
              ))}
            </ol>
          </details>
        );
      })}
      <h3>Careers</h3>
      <p>Work shifts to get promoted. Every rank pays more.</p>
      {CAREERS.map((id) => {
        const def = CAREER_DEFS[id];
        const rank = careerRank(shifts.worked, id);
        const worked = careerShifts(shifts.worked, id);
        // Shifts needed for the next career rank; undefined at the top rank.
        const next = RANK_SHIFTS[rank + 1];
        return (
          <details key={id} className="ladder" data-career={id}>
            <summary>
              <strong>{def.label}</strong>
              <span>{def.ranks[rank]}</span>
              <small>
                {rank + 1} / {def.ranks.length}
              </small>
            </summary>
            <p>{def.where}</p>
            <p>
              {next === undefined
                ? `${worked} shifts worked. Top rank reached`
                : `${worked} shifts worked. ${next - worked} more to ${def.ranks[rank + 1]}`}
            </p>
            <ol>
              {def.ranks.map((name, index) => (
                <li key={name} data-earned={index <= rank}>
                  <span>{name}</span>
                  <small>
                    {RANK_SHIFTS[index]} shifts
                    {index > 0
                      ? ` · +${Math.round(index * RAISE_PER_RANK * 100)}% pay · +${index * PROMOTION_BONUS} coins`
                      : ""}
                  </small>
                </li>
              ))}
            </ol>
          </details>
        );
      })}
    </section>
  );
}

/**
 * The earned name tag title: one select, in the menu's Settings pane. Offers
 * only ranks already reached on each ladder; the value is `<ladder>:<rank
 * index>`, and "No title" clears it (null).
 */
export function TitlePicker({
  progression,
  onTitle,
}: {
  progression: Progression;
  onTitle: (title: string | null) => void;
}) {
  return (
    <label className="title-picker">
      Name tag title
      <select
        value={progression.title ?? ""}
        onChange={(e) => onTitle(e.target.value || null)}
      >
        <option value="">No title</option>
        {LADDERS.flatMap((ladder) =>
          RANKS[ladder]
            .slice(0, rankOf(progression.xp[ladder]) + 1)
            .map((name, rank) => (
              <option key={`${ladder}:${rank}`} value={`${ladder}:${rank}`}>
                {LADDER_LABELS[ladder]} · {name}
              </option>
            )),
        )}
      </select>
    </label>
  );
}
