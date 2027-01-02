# Fistfights and boxing

Status: implemented (PRs #1383 and #1400 / lives in `src/game/fight/`, boxing gym room `boxing-gym`)

Issue #227 adds unarmed, non-graphic fights to Daydaze on both age tiers.
The player can spar in a boxing gym, challenge a consenting player, or
provoke an NPC with a short temper. Most pedestrians back off. Nobody is
killed. A street knockdown can trigger the existing injury recovery (#222).

## Combat rules

A fight has two fighters, stamina (0–100), accumulated stagger, and a knockdown
count. Shove and jab have a wind-up and recovery. Guard or dodge during the
impact window avoids stagger at a stamina cost. A fighter who runs out of
stamina can wait for it to recover. Two knockdowns end the fight. A player
can withdraw immediately. Police arrival ends a street fight. Starting an
unprovoked street fight adds heat once and fleeing police adds heat.

The fight engine is shared by NPC and multiplayer fights. On the street,
participants must be near one another, on foot and within the same venue.
Gym sparring is safe and costs no police heat or hospital recovery. Player
challenges require an explicit accept, a unique bout ID, and a room-scoped
relay. Disconnect, room exit, distance and withdrawal end the bout. Remote
messages may submit moves only for the consenting opponent in that bout.

## Approach

Reuse the existing paired-game invitation pattern and relay, reaction clips,
heat and injury state. A real-time combat engine with short timing windows
allows action, defense and recovery. Online sparring uses a longer attack wind-up
and an input buffer, with a cue for incoming moves so both players can react.
The boxing gym is a city walk-in with a visible ring and training equipment.
The local Mixamo library provides animation takes for jabs, fighting stance and
existing hit reactions. The game ships the baked clips.

The bystander ring uses existing pedestrians and their short reactions. Witness
dialogue reuses appropriate handwritten lines from existing dialogue banks.

The ring, gloves, bags, hospital bed and medication bottle use credited
third-party models. Downloaded sources and uncompressed baked animations are
archived on `original-assets`. The textured gym props have high-resolution
variants selected automatically near the camera or on high graphics.

New CC0 sound recordings play for punches, blocked impacts, knockdowns,
clothing movement, crowd gasps and cheers, and the boxing bell. The existing
sound bus handles the volume settings. The wider replacement of game audio is
tracked in #1390.
