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
