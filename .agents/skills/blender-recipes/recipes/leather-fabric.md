# Leather and fabric

Functions: `leather.py` `make_leather_material(seed, color, grain_scale, folds)`, `make_fabric_material(seed, color, threads_per_unit, sheen)`, `build_cushion`.

## Key insight

Leather: a Voronoi in distance-to-edge mode makes creases; the same ramp output serves color, roughness and bump. It only looks real once the Voronoi input vector is warped by fine noise (linear-light/mix with a small factor). Fabric: weave pattern is two sine bands chosen per cell by a Checker, with sheen for the fuzz.

## Chain

Leather: Noise scale 180 mixed into coordinates at factor 0.02 -> Voronoi DISTANCE_TO_EDGE scale 28 -> ramp 0..0.45 (crease dark = color x 0.35, to color) -> base color; second ramp 0.75 -> 0.42 -> roughness; Bump 0.35 distance 0.004 from the color luminance; folds: Noise scale 2.2 stretched Y 0.4 -> ramp 0.35..0.65 -> second Bump 0.6 x folds distance 0.05 chained on the first. Sheen 0.15, Specular IOR Level 0.5.

Fabric: sine(2 pi n x) and sine(2 pi n y) -> Mix by Checker (scale n/2) -> x0.5+0.5 -> ramp (color x 0.3 .. color) -> base color; fuzz Noise scale 3n multiplies 0.5..1 into color; Bump 0.6 distance 0.002; Roughness 0.85, Sheen Weight 0.8, Sheen Roughness 0.4. n = threads per meter (120 cloth, 400 fine).

## Common mistakes

- No warp on the Voronoi: perfect cells (looks like reptile or rubber).
- Crease contrast too low or too high bump (above 0.5 looks like a golf ball).
- Fabric without sheen: plastic mesh. Fabric on an object with unapplied scale: stretched weave.
- Stitching and wrinkles are geometry/cloth work: model the seam as a second bevel/groove and drape with cloth sim (not in this recipe yet).

## Sources

- "Blender: Easy procedural leather material", CG Krab - https://www.youtube.com/watch?v=7DbXGH0Ortg
- "Procedural Generic Leather Material (Blender Tutorial)", Ryan King Art - https://www.youtube.com/watch?v=In9V4-ih16o (three bump layers: leather, noise, folds; cloth-sim folds)
