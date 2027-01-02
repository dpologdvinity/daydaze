# Cop career: the Precinct patrol shift (#400, first slice)

Status: implemented for the first slice (PR #953, room in
`src/client/rooms/civic/Precinct.tsx`, model in `src/game/police/patrol.ts`);
chases, open-city patrol and the later follow-ups are not started and stay under
open #400

## Why

Issue #400 asks for a cop career: patrol, chase, arrest, ranks feeding the
Street ladder. It is the other side of the crime loop in `src/game/wanted/` and
`src/game/crime/`. This slice is the smallest playable version: a short patrol
shift at a Precinct, on the career model from the careers spec
(`2026-11-21-careers.md`). Chases and open-city patrol are follow-ups.

## Decisions (owner, 2026-12-19)

- **Age tier: 13+, no `ADULT_OK`.** Arrests are tickets and escorts only. No
  weapons, no violence beyond what wanted and jail already show. Nothing in
  the career is age-gated.
- **First slice: a standalone patrol minigame room**, not open-city patrol.

## Design

- A **patrol shift** is `TICKETS` (8) calls. Each call is one everyday,
  non-violent situation (a jaywalker, an expired meter, a lost child). The
  officer picks **warn**, **ticket**, **escort** or **help**; exactly one is
  right. Kindness is thanked (help and escort, 4 to 5 coins),
  warnings a little (1), tickets not at all.
- The shift reports the same `{ right, tips }` as the order stations, so
  `settleShift` (wage, slow hours, lifetime `worked` count), the career ranks,
  promotions and the server's judging all work unchanged. Passing is 4 right.
- Pure model: `src/game/police/patrol.ts` (seeded calls, `judge`,
  `shiftResult`, `prizeScore`). A seed gives eight different calls.
- **Career "Police"** (plug-in as a `CAREERS` entry fed by the `patrol` job):
  Cadet, Officer, Senior officer, Sergeant, Lieutenant.
- **Ladder: Street.** A job's XP goes to `GAME_LADDERS[job]` (client
  `finishShift` and server `applyShift` both used a literal `"hustle"`), so
  patrol pays Street XP and every existing job stays on Hustle.
- Room: a standalone **Precinct** with a city door and return portal, built on
  the Hospital/Jail shell; the desk sergeant is the existing `police` role,
  with 10+ handwritten venue lines (`when: { venue: "precinct" }`) per
  situation. Call texts are handwritten, no AI dialogue.

## PR split

1. Pure model, tests and this spec (no new ids).
2. The ids (`patrol` job and prize game, `cop` career, `precinct` room), the
   ladder change, room, door, panel, dialogue, shots and e2e. They land
   together: a registered prize game is assignable to contracts and daily
   challenges at once, so it needs a playable room.

## Follow-ups

Chases (a fleeing NPC, a short pursuit), open-city patrol, a boss NPC with
promotion scenes, and the cop side of wanted levels.

## Release order and settlement limits

Release the Worker support for the `patrol` job before publishing the client;
older Workers reject the new job ID. Deployment still requires owner approval.
Patrols wait 10 seconds after settlement before another can start. Cross-tab
spacing and safe retries for all paid jobs remain tracked in #960. Results
remain client-reported under the existing bounded trust model in
`docs/guides/security.md`; this slice does not add server replay of minigames.
