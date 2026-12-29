# src/client/avatar/human

The 3D human doll: a skinned glTF body (built by `art/doll/blender/`) driven by a `Look` from `src/game/avatar/look.ts`. `HumanDoll.tsx` is mounted by [`../Doll.tsx`](../README.md); the rest are its accessories, motion and caching.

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
| `bodyAssets.test.ts`                           | Checks that rebuilt dolls expose the editor's real controls and load neutral                                                                                                                                                   |

## Notes

- The hearing aids' materials are module-wide and never disposed (their geometry is disposed on unmount); the glasses make their own frame and lens materials and dispose them on unmount.
- Doll count on screen drives the draw-call budget: far dolls use the merged-garment path.
