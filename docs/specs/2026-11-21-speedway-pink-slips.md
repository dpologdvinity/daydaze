# Speedway night races and pink slips

Status: implemented (PR #507; `src/game/speedway/pinkSlips.ts`, `src/client/rooms/activities/pinkSlipController.ts`)

Players can enter a nighttime head-to-head race at the existing Speedway oval,
putting an owned road car against an NPC's road car. The race uses the existing
fixed-step driving and track, and the player's garage records its outcome.
The existing race modes stay available.

A player chooses an eligible car to stake and sees the opponent's car and the
consequences before starting. Winning keeps the staked car and adds the opponent's car; losing removes
the staked car. The starter remains available as a fallback and cannot be staked.
An already-owned opponent car is not offered. Quitting before the finish counts
as a loss, so leaving or reloading cannot evade the stake. Persist the stake
before starting and settle it once; recover unsettled stakes on the next load.
The player's selected road car must fall back to the starter if it is lost.

The race is available only during the game's night hours and communicates that
restriction. Use existing licensed road-car assets, not the high-polygon branded
Sketchfab cars. Render both entrants using their respective road-car models.
Keep this single-player and client-owned: player-to-player trading and
server-authoritative ownership are outside this change.

Alternatives considered: a separate street course would need new world and
race infrastructure; an NPC race on the existing oval delivers the requested
stakes sooner and reuses tested driving. A non-staked prize race would not
provide pink-slip consequences.

Test the eligibility, outcome, persistence and recovery rules first, including
invalid saves, duplicate settlements, quitting and loss of the selected car.
Exercise the entry and finish flow in the browser and inspect Speedway shots.
