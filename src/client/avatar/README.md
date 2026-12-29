# src/client/avatar

How the player and NPC dolls are drawn. `Doll.tsx` is the entry point used by the world, rooms and online peers: it shows the Blender-built 3D doll from [`human/`](human/README.md) and falls back to the older procedural toon doll in this folder while models load. The look data and wardrobe rules are in `src/game/` (`look.ts`, `wardrobe`, `dance/`).

## Files

| File                        | What it does                                                                                                                                                                                                                            |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Doll.tsx`                  | The player and NPC doll: the 3D doll with `ToonDoll` (toon materials, painted face, pose animation, distance LOD) as the loading fallback                                                                                               |
| `Couple.tsx`                | Two dolls dancing one move as a couple, placed either side of a center point                                                                                                                                                            |
| `DressingStudio.tsx`        | A private preview scene inside the existing canvas for the dressing room; the world stays mounted underneath                                                                                                                            |
| `dollGeometry.ts`           | Geometry helpers for the toon doll: head outline, lathe and lumpy-blob builders, hair shapes, merged into few meshes                                                                                                                    |
| `dollParts.ts`              | The toon doll's shared body parts (hand, nails, torso profile) and materials, built once                                                                                                                                                |
| `faceTexture.ts`            | Paints the toon doll's face onto a canvas texture from the PNG feature art, tinted to the look                                                                                                                                          |
| `toon.ts`                   | The shared 4-step gradient map, hair sway clock and toon material with a fresnel rim                                                                                                                                                    |
| `pose.ts`                   | Sets the rig's 13 joint rotations each frame from mood, gait and dance pose (the toon doll's, and the 3D doll's hand-made moves). Written to avoid per-frame allocation                                                                 |
| `danceClock.ts`             | The clock dancers share: the club's beat clock while music plays, the wall clock otherwise                                                                                                                                              |
| `pairClock.ts`              | The wall-seconds clock a pair's timed moves (the kisses) run on, so both partners move together                                                                                                                                         |
| `useKeyPan.ts`              | Arrow keys pan an orbit-controlled view (dressing room and Character Lab)                                                                                                                                                               |
| `splitGeometry.ts`          | Splits one mesh into loose pieces or body regions, for the Character Lab                                                                                                                                                                |
| `appearanceSettings.ts`     | The validated, serializable art-override document (`appearance.json`) shared by the lab and the 3D doll                                                                                                                                 |
| `appearanceEdits.ts`        | Applies those overrides to a doll's meshes and undoes them, cloning only what changed                                                                                                                                                   |
| `appearanceCases.ts`        | The dev-only catalog of every appearance option, one photographable case each                                                                                                                                                           |
| `appearance.json`           | The committed art settings, written by the Character Lab's "Save to code"                                                                                                                                                               |
| `lineup.html`, `lineup.tsx` | Dev-only doll lab, not linked from the game: `lineup.html?shot=<name>` on the dev server, where `<name>` is a key of `SHOTS` in `lineup.tsx` (`lineup` by default; `face`, `body`, `far`, `walk`, `dance`, `hairs`, `jewelry` and more) |

## Subfolders

- [`human/`](human/README.md): the skinned glTF human doll, its clips, accessories and caches.
- [`lab/`](lab/README.md): the Character Lab, a standalone studio for editing the real doll and saving art settings.
