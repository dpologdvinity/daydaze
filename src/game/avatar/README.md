# src/game/avatar

Pure catalog and customization rules for the doll's body, face, hair, clothing,
fabrics, jewelry, nails, gaits, and starter looks. No React or three.js imports;
unit tests sit beside each module as `*.test.ts`. The `Look` type and its short
codes (face, makeup, piercings, jewelry, hair, wear, swim) are positional, so new
catalog entries and code parts go on the end only. The client in
`src/client/avatar/` draws what these modules describe.

## Modules

| File              | What it does                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `look.ts`         | Every closet catalog, the `Look` type, `validateLook`, and the face, makeup, piercing codes.   |
| `body.ts`         | Body sliders (weight, muscle, bust, hips, waist, height), cleaning and shape-key values.       |
| `beard.ts`        | Seeded beard strokes laid on the face texture.                                                 |
| `brows.ts`        | Eyebrow designs, color presets and the four brow sliders.                                      |
| `hair.ts`         | Hair as dimensions (curl, length, part, fringe, color technique) and what each style can wear. |
| `hairCode.ts`     | The `Look.hair` code's catalogs, packer and decoder.                                           |
| `irisPatterns.ts` | Iris pattern catalog with credits, and the iris tint math.                                     |
| `wardrobe.ts`     | Every garment by slot, layering rules, outfits and the wear code.                              |
| `closet.ts`       | Closet style tags, color families, search and filters.                                         |
| `closetSave.ts`   | Saved favorites, outfits and characters, with load-time validation.                            |
| `fabrics.ts`      | The cloth a garment can be cut from.                                                           |
| `jewelry.ts`      | Jewelry slots, pieces, metals, stones and the jewelry code.                                    |
| `nails.ts`        | The Blowout Bar nail-station minigame rules.                                                   |
| `gaits.ts`        | Walk styles and the mocap clip each uses.                                                      |
| `photoBooth.ts`   | The fairground photo booth: poses, relay messages and session bookkeeping.                     |
| `starterLooks.ts` | The ready-made dolls the first-visit walkthrough offers.                                       |
