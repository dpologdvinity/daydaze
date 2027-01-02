# src/client/avatar/human

The 3D human doll: a skinned glTF body (built by `art/doll/blender/`) driven by a `Look` from `src/game/avatar/look.ts`. `HumanDoll.tsx` is mounted by [`../Doll.tsx`](../Doll.tsx) (see [`../README.md`](../README.md)); the rest are its accessories, motion and caching.

## Files

| File                                           | What it does                                                                                                                                                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `HumanDoll.tsx`                                | Loads the body, then drives clips, face makeup, shoes, piercings and prosthetics from the `Look` and the current mood                                                                                                          |
| `anims.ts`                                     | The doll's motion: Mixamo clips baked onto her 52-bone skeleton (`public/models/doll/anims.glb`, `anims-m.glb`)                                                                                                                |
| `afloat.ts`                                    | Whether the player's own doll is out of her depth; `HumanDoll` then plays swim strokes in place of a walk                                                                                                                      |
| `faceCanvas.ts`                                | The face texture: makeup, brows and beard strokes drawn on a canvas along landmarks baked into the model                                                                                                                       |
| `Glasses.tsx`                                  | The fitted glasses frames (`glasses-<style>[-m].glb`, built in Blender), re-bound to the head bone and tinted for frame color and lens                                                                                         |
| `HearingAids.tsx`                              | Behind-the-ear hearing aids, built procedurally at the nose anchor and parented to the head bone                                                                                                                               |
| `Jewelry.tsx`                                  | Piercing studs and rings at the piercing anchors baked into the model                                                                                                                                                          |
| `Prosthetics.tsx`                              | Leg prostheses: swaps a shin's skin for a pylon and ankle adapter                                                                                                                                                              |
| `ScubaGear.tsx`                                | Rented scuba tank and mask parented to the bones                                                                                                                                                                               |
| `mergeGarments.ts` (+ `mergeGarments.test.ts`) | Merges a far doll's garment twins into one skinned, atlas-textured mesh, so mix-and-match clothes cost one draw call at a distance                                                                                             |
| `tucks.ts` (+ `tucks.test.ts`)                 | Takes the garment cover masks off the body's morph targets at load and marks the worn ones in a per-doll texture; the skin shader hides the covered skin and moves nothing, so the closet's size never grows the morph texture |
| `refCache.ts` (+ `refCache.test.ts`)           | A reference-counted cache with a keep-alive list for costly things such as painted face textures                                                                                                                               |
| `dollReady.ts` (+ `dollReady.test.ts`)         | Readiness check for hair, outfit and footwear, used for rendering and capture synchronization                                                                                                                                  |
| `highDetail.ts`                                | Which garments have a source-density `-hi.glb` twin, loaded only in Realistic quality near the camera                                                                                                                          |
| `hairTexture.ts`, `hairNormal.ts`              | The hair file for the low tier (maps capped at 1024 px) and the normal map a rebuilt hair material keeps from its source                                                                                                       |
| `hairDye.ts`, `sourceHairDye.ts`               | The hair swatch's material color, and recoloring an authored hair material by its texture's luminance                                                                                                                          |
| `hairPieces.ts`                                | Where headbands, clips and bows sit on a hairstyle (anchors in `public/models/doll/hair-anchors.json`) and their geometry                                                                                                      |
| `jewelryParts.ts`, `WornJewelry.tsx`           | Which jewelry models a doll loads and how their parts are colored; the component that merges every worn piece into at most four meshes                                                                                         |
| `fabricTextures.ts`                            | Shared PBR fabric color, normal and packed surface maps plus painted patterns, tiled per garment                                                                                                                               |
| `skinShading.ts`                               | Shader patches for skin scatter, lash coverage and the garment cover mask                                                                                                                                                      |
| `LashMesh.tsx`, `FaceMask.tsx`                 | Fitted mesh eyelashes, and the fitted medical face mask                                                                                                                                                                        |
| `BoxingGloves.tsx`, `grip.ts`                  | Boxing gloves on the hand bones, and the fingers' grip on a carried bag                                                                                                                                                        |
| `glassesUrl.ts`                                | The model URL for a glasses frame                                                                                                                                                                                              |
| `bodyAssets.test.ts`                           | Checks that rebuilt dolls expose the editor's real controls and load neutral                                                                                                                                                   |

## Notes

- The hearing aids' materials are module-wide and never disposed (their geometry is disposed on unmount); the glasses make their own frame and lens materials and dispose them on unmount.
- Doll count on screen drives the draw-call budget: far dolls use the merged-garment path.

## Fabric and secondary motion

The tinted garment's original map retains its folds and seam detail. The
closet's selected fabric replaces the base weave, with the original detail
multiplied over it. High model detail also samples the shared normal and
roughness/metalness maps. Low detail only fetches the selected color map,
and distant garments retain their merged detail atlas. The newer 1K CC0
sets are archived in the `original-assets` branch and regenerated by
`scripts/assets/fetch-fabrics.ts`.

`clothMotion.ts` derives pinned, outward-facing panels from the existing
skinned garments' rest poses. Each skirt/dress, fur and hair profile has four independent panels, each using the two-link fixed-step
Verlet solver in `src/game/avatar/clothSpring.ts`. The client drives the
spring positions from the walk, run and dance clips, applies their bounded
displacements before skinning in the color and depth shaders, and resets
them for seated, swimming and reduced-motion poses. Near hair below the
head also receives these offsets, and the ponytail bone follows the same
spring solver. Far garments keep their rest geometry and merged draw call.
New Blender skirt exports carry the `clothSpring` extra.
