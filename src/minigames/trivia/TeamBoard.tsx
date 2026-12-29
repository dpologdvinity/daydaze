// Trivia night's team scoreboard: the four teams, best first, with each
// team's points tonight, how many players it has had and its star. Yours is
// marked. The board is the room's (client/net/triviaNight.ts), minus anyone
// you muted (even scores they sent before the mute). Shown by `Trivia.tsx` in
// hosted mode, on the intro screen and under the result. Styling is in
// `Trivia.css` (`.tt-board`); the ranking rules are `standings` in
// `src/game/events/triviaTeams.ts`.

import { keep, standings, TEAMS } from "../../game/events/triviaTeams.ts";
import { peerCard } from "../../client/net/peerCard.ts";
import { myTeam, triviaBoard } from "../../client/net/triviaNight.ts";

/** The room's team standings; your own team's row is highlighted. */
export function TeamBoard() {
  const { mutes } = peerCard.use();
  const board = keep(triviaBoard.use().board, (id) => !mutes.includes(id));
  // Your team is derived from your own player id, not from the board, so it is
  // named even before anyone (you included) has scored.
  const mine = myTeam();
  // No scores yet: show the hint instead of a bare list of zeroes.
  const empty = board.size === 0;
  return (
    <section className="tt-board" aria-label="Team scoreboard">
      <h3>Team scoreboard</h3>
      <p className="tt-you-are">
        You are on{" "}
        <strong style={{ color: mine.color }}>
          {TEAMS.find((t) => t.id === mine.id)?.name}
        </strong>
        .
      </p>
      <ol>
        {standings(board).map(({ team, total, players, star }) => (
          <li
            key={team.id}
            data-mine={team.id === mine.id ? "true" : undefined}
          >
            <span className="tt-swatch" style={{ background: team.color }} />
            <span className="tt-team">{team.name}</span>
            <span className="tt-total">{total} pts</span>
            <span className="tt-star">
              {star ? `${star.name}, ${star.points}` : "no players yet"}
              {players > 1 ? ` (+${players - 1})` : ""}
            </span>
          </li>
        ))}
      </ol>
      {empty && (
        <p className="tt-hint">Finish a round to put your team on the board.</p>
      )}
    </section>
  );
}
