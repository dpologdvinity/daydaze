# Fistfights and boxing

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
allows action, defense and recovery. A turn-based card-game approach would
lose the physical timing and an unrestricted hit-anyone approach would violate
player consent. The boxing gym is a city walk-in with a visible ring and
training equipment. The local Mixamo library provides animation takes for
jabs, fighting stance and existing hit reactions; only baked assets ship.

The bystander ring uses existing pedestrians and their short reactions.
Dialogue must reuse appropriate handwritten lines or be provided by the owner.
