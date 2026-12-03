# Wood

Function: `art/lib/blender/recipes/wood.py` `make_wood_material(seed, species, finish, knots, wear)`; species oak, walnut, pine, cherry, ebony; finish raw, oiled, varnished. Plank runs along local X.

## Key insight

Experts agree the fake-wood tell is straight, evenly spaced stripes. Get rings from a Wave texture with real distortion, then warp the input coordinates with low-frequency noise so rings wander, and put the fine grain in a second, hugely stretched noise.

## Verified against a real photo

Compared flat, same scale, with Poly Haven `oak_veneer_01` and `wood_table_001` (CC0). First version (stylized, scored 5): rings 5x too coarse, high contrast, swirly. Fixes that moved it to about 7: ring period 0.5-2 cm; latewood only ~45 percent toward the dark color; ring axis tilted along the board (z = a + s*x) to draw long "cathedral" arches; warp stretched along the grain; fine pores in a separate noise.

## Chain (numbers used)

1. Texture Coord Object -> Separate XYZ -> Combine XYZ with (x, y + y0 + warp, a + s*x + warp), a 0.05-0.12 m, s 0.12-0.3 (random per seed).
2. Warp: Noise scale 1 on coords scaled (2, 25, 25) -> subtract 0.5 -> multiply-add (0, 0.03, 0.03).
3. Wave RINGS, direction X, SAW, **scale 24 for oak**: Blender multiplies the radius by 20 inside Wave, so ring period = 2 pi / (20 x scale) meters (oak 24 -> 1.3 cm; I use 46 for tighter figure, pine 26, walnut 28). Distortion 1.5, detail 3, detail scale 3, roughness 0.5.
4. Ramp: light to 0.62, then to a "dark" that is only `contrast` (0.45-0.75) of the way to the species dark color.
5. Fibers: Noise scale 450 on coords scaled (0.03, 1, 1); ramp 0.4..0.6 -> 0.5..1, Multiply at 0.45; drives roughness and bump (0.3 oiled / 0.5 raw, distance 0.0008).
6. Tone: Noise scale 6, Overlay 0.4. Knots: Voronoi F1 scale 3, mask distance 0..0.045.
7. Finish: raw rough x1.0; oiled x0.7; varnished x0.55 + Coat 1 / 0.05. Wear: Bevel-node edge mask lightens edges.

## Common mistakes

- Ring scale in the hundreds: the 20x factor inside Wave aliases to flat gray (period under 1 mm). Ring period must be 4-15 mm.
- Straight parallel rings (axis parallel to the board): no arches.
- Bump strength above 0.5 on varnished wood (the lacquer is smooth; only the color shows grain).
- Same seed on all boards: change `seed` per plank.
- Mapping scale applied to the Wave scale instead of the vector: grain not elongated.

## Sources

- Poly Haven oak_veneer_01 and wood_table_001 (CC0 photos used as reference) - https://polyhaven.com/a/oak_veneer_01
- "Wood material in Blender" - https://www.youtube.com/watch?v=OZCGFrLIu4M (wave/noise/ramp skeleton)
- "Procedural Wood Plank Material (Blender Tutorial)", Ryan King Art - https://www.youtube.com/watch?v=27AoKoTv7Q4 (parameters: two noise scales, knots, per-layer bump strengths)
