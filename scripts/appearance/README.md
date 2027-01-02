# scripts/appearance

Appearance gallery, character lab save plugin, and preview generators for the
doll and closet. Run TypeScript scripts with
`node --experimental-strip-types scripts/appearance/<name>.ts`; the `*.test.ts`
files beside them run under `npm test`.

## Files

| File                                   | What it does                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------- |
| `appearance-gallery.ts` (+ `.test.ts`) | Builds the HTML gallery from captured appearance screenshots (`appearance-gallery.yml`)     |
| `appearance-lab-plugin.ts`             | Vite dev middleware plugin used by `vite.config.ts` to persist edits from the character lab |
| `appearance-shots.ts` (+ `.test.ts`)   | Captures appearance reference screenshots (`appearance-gallery.yml`)                        |
| `appearance-writer.ts` (+ `.test.ts`)  | Validates and writes character lab edits into `src/client/avatar/appearance.json`           |
| `face-previews.ts`                     | Renders the closet's eye and lip previews from the runtime's facial morphs                  |
| `hairAnchors.ts`                       | Computes `public/models/doll/hair-anchors.json` from the doll's scalp surface               |

## Jewelry over clothing

The jewelry fit bake uses the body-specific skin fit and adds `over_top`,
`over_outer` and `over_sleeve` morphs while retaining the existing mesh
topology. Run the manual Jewelry fit bake workflow after changing these
pieces. Recompute the garment measurements from the shipped models with
`node --experimental-strip-types scripts/appearance/jewelryFit.ts` after
changing a top, dress, outer or necklace. It writes
`public/models/doll/jewelry-fit.json` for both bodies. Neckline depth is
measured down from the neck joint: a crew neck is shallow and a strapless
opening is deep. Wrist coverage samples the wrist and upper strap edge. The chosen fit
scales with the measured garment thickness to clear bulky puffers and cuffs.
Necklace morphs retain their original vertical drop and move the chain and
rigid pendants outward, because shortening the drop during inflated-skin
drape hid pendants at high necklines in the first visual trial.

Inspect `jewelry-over-neck`, `jewelry-over-neck-men`,
`jewelry-over-wrist` and `jewelry-over-wrist-men` alongside the existing
neck and full-set shots.
