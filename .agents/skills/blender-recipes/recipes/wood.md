# Wood

Function: `art/lib/blender/recipes/wood.py` `make_wood_material(seed, species, finish, knots, wear)`; species oak, walnut, pine, cherry, ebony; finish raw, oiled, varnished. Plank runs along local X.

## Key insight

Experts agree the fake-wood tell is straight, evenly spaced stripes. Get rings from a Wave texture with real distortion, then warp the input coordinates with low-frequency noise so rings wander, and put the fine grain in a second, hugely stretched noise.

## Chain (numbers used)

1. Texture Coord Object -> Mapping: scale X 0.25 (stretch along the grain), location = seed offset (ring center sits outside the plank, giving flat-sawn arcs).
2. Noise (scale 1.6, detail 3) x 0.5 added to the vector (Vector Math multiply-add): domain warp.
3. Wave: RINGS, direction X, SAW profile, scale 1.5 x species ring scale (7 for oak), distortion 6, detail 4, detail scale 1.5, detail roughness 0.6. Color ramp light -> dark with the dark band narrow (stops 0.45/0.85).
4. Fibers: Noise scale 140, detail 6, mapping X scale 0.02. Ramp 0.38..0.62 -> 0.3..1, Multiply over color at 0.7; same noise drives roughness (+-20 percent) and bump (0.18 oiled, 0.35 raw, distance 0.01).
5. Tone variation: Noise scale 2, Overlay at 0.4.
6. Knots: Voronoi F1 scale 1.1, ramp distance 0..0.16 -> mask 1..0, Multiply with the dark color, added into the bump height.
7. Finish: raw rough 0.55 x 1.0; oiled x 0.7; varnished x 0.55 with Coat Weight 1, Coat Roughness 0.05.
8. Wear: Bevel-node edge mask (radius 0.015) mixes toward the light color.

## Common mistakes

- Using the Wave texture's default distortion 0: perfect zebra stripes.
- Bump strength above 0.5 on varnished wood (the lacquer is smooth; only the color shows grain).
- Same seed on all boards: change `seed` per plank.
- Mapping scale applied to the Wave scale instead of the vector: grain not elongated.

## Sources

- "Wood material in Blender" - https://www.youtube.com/watch?v=OZCGFrLIu4M (wave/noise/ramp skeleton)
- "Procedural Wood Plank Material (Blender Tutorial)", Ryan King Art - https://www.youtube.com/watch?v=27AoKoTv7Q4 (parameters: two noise scales, knots, per-layer bump strengths)
