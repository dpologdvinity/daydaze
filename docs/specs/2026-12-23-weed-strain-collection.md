# Fictional strain collection

Status: implemented (PR #1381 / lives in `src/client/inventory/pouchDesk.ts`, `src/game/save.ts`); adult-tier only.

The collection gives Green Haze and the street dealer collectible stock.
These invented varieties use the existing game styles and small fictional
effect differences. See [substance research](../research/substances.md#2-cannabis-smoked-joint-vs-edible)
for the context of the base simulation.

| Variety       | Style  | Game effect relative to its base |
| ------------- | ------ | -------------------------------- |
| Mango Mosaic  | Hybrid | Slightly softer glow             |
| Sunlit Prism  | Sativa | Slightly subtler color lift      |
| Velvet Orbit  | Indica | Slightly lighter body effects    |
| Moonlit Linen | Hemp   | Slightly fainter glow            |

Each is available as a joint, vape or edible, using the existing method
prices and pouch limits. Their peak meters are a few percent lower than
their base styles. Onset, duration and body style follow their base.

Green Haze has all four in its named-strain menu. The dealer rotates four
items each day through the expanded menu. The gas counter and the friend's
daily gift keep their existing generic stock.

Buying the first item of a named variety discovers its collection entry.
Different methods of the same variety count once. Discoveries persist after
the items are used. The pouch lists discovered varieties and progress, even
when the last item has been used. There is no completion reward. Successful purchases and first discoveries
have distinct new audio files. Taking a joint, vape or edible plays a
lighter flick, inhale or wrapper crinkle respectively. The six original
Freesound files supplied by the owner play at their source quality, with the
downloaded Ogg previews as browser fallbacks. Both versions are archived
with the models. They follow the shared SFX volume and mute settings and
preload at 18+ after sound unlock.

Pouch item IDs are still method plus strain (for example,
`joint-mango-mosaic`). The save's `strainCollection` array stores unique
named IDs in catalog order. Older saves start with an empty collection and
keep their existing item IDs. Invalid IDs and duplicates are discarded.
All shops, the pouch, collection display and dose use follow the existing
18+ gate. Saves retain inventory and discoveries when loaded at 13+.

## Dispensary models

The display uses the full source geometry and texture resolution at all
graphics settings. The plant and bud have no source textures, so the room
colors their materials green. The pre-rolls retain their original texture.
Copies are instanced to keep draw calls low.

| Shipped model   | Sketchfab source ID              | Kitbash normalization |
| --------------- | -------------------------------- | --------------------- |
| cannabis-plant  | e08566610e344b418d387fe5aab41e79 | `--height 0.8`        |
| cannabis-bud    | 6da4f3bb4c3d464a9139b17acb803ef0 | `--height 0.1`        |
| cannabis-joints | 00b86fecb88f4e5aa9a3f492dfae8448 | `--length 0.12`       |

Archive the original Sketchfab downloads in `original-assets` under
`green-haze/`. Extract the archive for each model, then use
`art/lib/blender/kitbash.py` with the extracted `scene.gltf`, the option in
the table, and `--glb public/models/green-haze/<model>.glb`.
