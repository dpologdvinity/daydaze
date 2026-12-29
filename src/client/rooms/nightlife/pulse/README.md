# nightlife/pulse

Pulse, the main dance club on Nightlife Row.

- `build.ts`: the shell and fixtures merged into one Kit: brick and black
  walls, truss with par cans and moving heads, DJ booth fittings, sub stacks,
  podiums, bar, banquettes, coat check and the entrance.
- `layout.ts`: wall, DJ booth, bar, floor and podium measurements shared by the
  set, the crowd and the walkable area.
- `Set.tsx`: the assembled set: the Kit, the bar-back's bottles, the LED wall,
  the neon logo, and `MirrorBall` (also used by La Noche and the Karaoke Loft).
- `Decor.tsx`: a fixed-position `MirrorBall` kept for the roller rink and
  Sugar Rush (a near duplicate of the one in `Set.tsx`).
- `MeshyDecor.tsx`: the optional Meshy DJ booth, portal and light crown.
- `DanceFloor.tsx`: `ClubLights`, the room lights that throb on the beat.
- `danceOffClock.ts`, `DanceOffSign.tsx`, `DanceOffHud.tsx`: the shared
  dance-off clock (with a `?danceoff=<s>` preview), its neon sign and the
  countdown and score banner (mounted by the HUD, `ui/hud/Overlay.tsx`).
- `Npcs.tsx`: the DJ, bartender, bouncer, coat check, podium dancers, a
  regular and the background crowd.

Dance-off timing comes from
[`src/game/events/danceOff.ts`](../../../../game/events/danceOff.ts). Parent:
[`../Pulse.tsx`](../Pulse.tsx). Back to [nightlife](../README.md).
