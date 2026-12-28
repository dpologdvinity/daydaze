# Haunted House: Meshy decor

Two Meshy creative variants, byte-for-byte copies of the optimized GLBs in the
archived creative variants (`variants/creative/fair/`), generated 2026-12-15 (zero new Meshy
credits). They are committed under `public/models/meshy/haunted-house/` and loaded by
`src/client/rooms/activities/haunted/MeshyDecor.tsx`; where each stands and its size are in
`src/game/events/hauntedSets.ts` (`HALL_CLOCK`, `HALL_GAP`, `MIRROR_TRANSOM`).

- `haunted-astronomers-clock.glb` ([archive](https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/fair/haunted-astronomers-clock.glb)): Hour of Ivy.
  A grandfather clock against the east end of the entry hall's cross wall; its body blocks.
- `haunted-mirror-transom.glb` ([archive](https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/fair/haunted-mirror-transom.glb)): The Burnished Pair.
  Laid on its side at 0.8x on a dark lintel over the doorless gap in the cross wall, above head height.

Run `art/lib/blender/qa_glb.mjs` with `--max-tris 10000` (each has two draws and 1024 px textures).

To prove a checkout holds the archived files, run `sha256sum` in the folder and compare:

```text
5bd765fe115840e728df0dbae4decc9630f6d8dbbe73d5de138e8b4af92f07cb  haunted-astronomers-clock.glb
290a92bdb3647e1a54ea3f8de2cd7d3a2722cb455a4c502520fd760afe1ce4e4  haunted-mirror-transom.glb
```
