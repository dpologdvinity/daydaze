# Car paint and glass

Functions: `paint_glass.py` `make_car_paint_material(seed, color, flake, flake_scale, pearl)`, `make_glass_material(tint, dirt, seed, ior)`.

## Key insight

Flakes sit under the clearcoat. Put the flake normal map on the base `Normal` and a separate, gentle orange-peel bump on `Coat Normal`. Highlights glitter yet the lacquer stays wet and smooth. Glass is transmission, not alpha; dirt goes into roughness.

## Chain

Paint: Principled metallic 0.85, roughness 0.3, Coat Weight 1, Coat Roughness 0.03 (tutorials: coat 0.3 / 0.14 for a softer satin). Flakes: Voronoi F1 color -> Normal Map (object space) strength 0.35 -> Normal; real-scale 500-4000, drop to 300 for a 480 px preview or it aliases. Orange peel: Noise scale 250 -> Bump 0.04 -> Coat Normal. Pearl: Layer Weight Facing (blend 0.35) -> ramp base -> pearl hex.

Glass: Transmission Weight 1, roughness 0, IOR 1.45 (window glass 1.52), Base Color near white tint. Dirt: Noise scale 5 detail 8 distortion 0.6 -> ramp -> roughness up to 0.3; plus edge mask for grimy borders.

Tumbler: `build_tumbler()` spins a 7-point closed profile (3 mm wall, heavy base, 1.5 mm lip) 48 steps; real thickness is what makes glass read. A clear sphere over a checker backdrop shows correct refraction (about 7). The clear tumbler renders mostly dark on a dark floor at 24 samples (it refracts the floor): backdrop and more samples help. The earlier "milky" glass was my test using dirt 0.8; clear glass is `make_glass_material()` with dirt 0.

## Common mistakes

- Metallic 1 with no coat: looks like chrome paint. Flake normals on the coat: sparkly plastic.
- Flake scale so high it is sub-pixel: grain averages to gray (needs more samples).
- Glass IOR 1.0: invisible. Shadows: Cycles glass casts caustic-free shadows; fake with light-path if needed.

## Sources

- "Metallic Car Paint Shader in Blender Tutorial", LUMINANCE. - https://www.youtube.com/watch?v=yLTJT8OokM4
- "Simple Trick for REALISTIC Metallic Flakes (Car Paint Shader)", Jonas Noell - https://www.youtube.com/watch?v=0Dc_ZVciD4Q (random-colored flakes)
