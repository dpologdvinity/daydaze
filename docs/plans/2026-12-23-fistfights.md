# Fistfights implementation plan

Status: done (PR #1400, issue #227).

Spec: [Fistfights and boxing](../specs/2026-12-23-fistfights-design.md).

1. Test and implement a pure combat clock, move windows, stamina, knockdown,
   safe sparring and street consequences in `src/game/fight/`.
2. Test and implement room-scoped challenge consent, message validation,
   sequenced moves and cleanup on withdrawal and departure.
3. Add existing reaction and licensed Mixamo move playback to local and remote
   characters, with a fight panel available to keyboard and pointer users.
4. Add the boxing gym walk-in, NPC sparring and street provocation, bystander
   reactions, police interruption, and injury integration.
5. Import and credit downloaded boxing and hospital assets, archive their
   original versions, and integrate new fight recordings and close-range detail.
6. Test normal entry and exit, consent, missed/block/dodge/landed moves,
   knockdowns, recovery and no heat in sparring. Run CI and review screenshots.
