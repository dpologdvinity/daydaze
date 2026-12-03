# Leather and fabric

Functions: `leather.py` `make_leather_material(seed, color, grain_scale, folds)`, `make_fabric_material(seed, color, threads_per_unit, sheen)`, `build_cushion`.

## Key insight

Leather: a Voronoi in distance-to-edge mode makes creases; the same ramp output serves color, roughness and bump. It only looks real once the Voronoi input vector is warped by fine noise (linear-light/mix with a small factor). Fabric: weave pattern is two sine bands chosen per cell by a Checker, with sheen for the fuzz.

## Verified against real photos (Poly Haven brown_leather, denim_fabric_03, CC0)

Leather v1 (score 4): cells were 10x too big, warp factor far too strong (the Voronoi turned to noise), pale spec blotches. Fix: grain scale 380/m (2.6 mm cells), warp mix factor = 1/grain_scale (about one cell), crease only 0.62x darker, specular 0.35, no sheen; compare on a 0.1 m patch. Now about 6. Denim v1 (4): plain weave at 120/m invisible; `weave="twill"` with 2400 threads/m, shot on a 0.025 m patch so a thread spans 8 px, gives visible diagonal ribs (about 5; the real cloth has more flecks).

## Chain

Leather: Noise scale 2 x grain_scale mixed into coordinates at factor 1/grain_scale -> Voronoi DISTANCE_TO_EDGE scale 380 -> ramp 0..0.7 (crease = color x 0.62, to color) -> base color; second ramp 0.75 -> 0.42 -> roughness; Bump 0.6 distance 0.0008 from the color luminance; folds: Noise scale 2.2 stretched Y 0.4 -> ramp 0.35..0.65 -> second Bump 0.6 x folds distance 0.05 chained on the first. Specular IOR Level 0.35.

Fabric: sine(2 pi n x) and sine(2 pi n y) -> Mix by Checker (scale n/2) -> x0.5+0.5 -> ramp (color x 0.3 .. color) -> base color; fuzz Noise scale 3n multiplies 0.5..1 into color; Bump 0.6 distance 0.002; Roughness 0.85, Sheen Weight 0.8, Sheen Roughness 0.4. n = threads per meter (900 default, 2400 denim); the pitch must span 8+ px in the render or it vanishes. `weave="twill"` blends diagonal sin(x+y) ribs over the lattice.

## Common mistakes

- No warp on the Voronoi: perfect cells (looks like reptile or rubber).
- Crease contrast too low or too high bump (above 0.5 looks like a golf ball).
- Fabric without sheen: plastic mesh. Fabric on an object with unapplied scale: stretched weave.
- Stitching and wrinkles are geometry/cloth work: model the seam as a second bevel/groove and drape with cloth sim (not in this recipe yet).

## Sources

- "Blender: Easy procedural leather material", CG Krab - https://www.youtube.com/watch?v=7DbXGH0Ortg
- "Procedural Generic Leather Material (Blender Tutorial)", Ryan King Art - https://www.youtube.com/watch?v=In9V4-ih16o (three bump layers: leather, noise, folds; cloth-sim folds)
- Poly Haven brown_leather, denim_fabric_03 (CC0 reference photos) - https://polyhaven.com/a/brown_leather
