# Trivia, game-show and murder-mystery nights (#216)

Status: partly implemented (trivia night PR #427, themes and teams PR #549,
game-show night PR #862; murder-mystery night not started, tracked by open #216)

Scheduled nights run on the event-night system in `src/game/events/events.ts`, with a
host NPC and handwritten lines. This spec covers the first slice, trivia night,
and records what follows.

## Slice 1: trivia night (PR #427)

Trivia night already exists as a weekly night (Tuesdays, Cellar 214 and the
Skate-Up Diner): the music, glow and the regulars' talk. What it lacked was
anything to do. Now, while it is on:

- A quiz host stands in each club (`TRIVIA_HOSTS` in `src/game/events/triviaNight.ts`).
  Tapping them says a line from the DJ role's `event-trivia-night` bank.
- A glowing pad in front of the host opens Throwback Trivia as a hosted round
  (`hostedTrivia`). The questions, clock and payout are the cabinet's; the
  host welcomes you, reacts to every answer and says a closing line by score
  (`src/minigames/trivia/host.ts`, five banks of ten or more handwritten lines).
- Off the night there is no host, no pad and no keyboard button (`hotspotsIn`
  takes the clock and hides a night's spots otherwise).

No save changes: a hosted round pays through the existing trivia grade payout,
and the night's attendance already earns fame XP (`rewardVisit`). Nothing here
touches alcohol; the host and lines are all-ages.

## Slice 2: themes, a double final and teams (#418, PR #549)

- **Weekly theme.** The bank's questions carry a theme (`music`, `screens`,
  `tech`; `src/minigames/trivia/themes.ts`). A hosted round deals only the
  week's theme, which rotates each UTC week (Thursday to Wednesday, so a night
  keeps one theme past midnight UTC). The arcade cabinet still draws from the
  whole bank.
- **Double final.** The tenth question of a hosted round is worth two points,
  announced by the host (`final` bank, ten lines) and a banner. The cabinet's
  coin payout and the weekly prize board still count right answers (0 to 10);
  only the night's scoreboard uses points (0 to 11).
- **Teams and scoreboard.** Four teams (`src/game/events/triviaTeams.ts`); a player's
  team is a stable hash of their player id, so every screen agrees without a
  message. A finished hosted round sends its points to everyone in the room
  over the game relay (`src/client/net/triviaNight.ts`); each player's best
  round counts and a team's total is its players' bests. Someone coming in says
  hello and the others resend. The board lives in memory for the night, per
  room, and shows in the hosted dialog before and after a round. Offline it is
  just you. No save change and no server change.

## Follow-ups

- A server-kept scoreboard that survives leaving the room, and team picking.
- Game-show night: a buzzer-and-wheel format in the Hotel Rooftop (done, see
  [game-show night](2026-12-19-game-show-night.md)).
- Murder-mystery night: a handwritten clue script, suspects as NPCs, an
  accusation at the end, in the Back Room.
