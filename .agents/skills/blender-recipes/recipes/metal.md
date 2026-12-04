# Metal: brushed, scratched, galvanized, rusted

Function: `metal.py` `make_metal_material(seed, kind, base, rust_amount)`; kind brushed, scratched, galvanized, rusted; base steel, aluminum, iron, brass.

## Key insight

Metal is sold by its roughness map, not its color. Stretch coordinates 1:200 so noise becomes streaks, drive roughness (0.22-0.42) from it, and keep a faint bump. Scratches are two thin bands cut out of noise at different rotations. Rust is a thresholded mask that switches the surface from metallic 1 to a rough dielectric.

## Chain

- Streaks: Noise scale 3, detail 4 on Mapping scale (1, 220, 1) -> ramp 0.3..0.7 -> roughness 0.22..0.38; bump 0.08 distance 0.01.
- Cloud: Noise scale 3, detail 6 -> ramp -> Multiply onto base color (never flat color).
- Scratches: two layers, Mapping rotation Z 0.35 and -1.1 rad, scale Y 260/340; Noise scale 2.5 -> ramp that passes only 0.585..0.615 (a spike) -> sum; mix color toward 0.9 gray (x0.7), roughness toward 0.65, add to bump height x2 (bump strength 0.2).
- Galvanized: Voronoi F1 scale 14, red channel of its color -> ramp 0.55..1 multiply at 0.8 (zinc spangle).
- Rust: Noise scale 4 detail 10 distortion 0.3 + 0.25 x edge mask; ramp threshold t = 0.62 - 0.3 x amount, width 0.07; rust color ramp (dark brown 3a1c0d, 8a3c14, b5602a) driven by Noise scale 40; metallic = 1 - mask, roughness mix to 0.92, bump 0.5.

## Common mistakes

- Metallic 0.5 "to make it dull": use roughness. Only rust/paint transitions are in between.
- Isotropic noise for brushed metal: looks like concrete.
- Scratches at one angle, or too wide: use thin bands.
- Rust that ignores edges and crevices.

## Sources

- "Procedural Dark Scratched Metal Material (Blender Tutorial)", Ryan King Art - https://www.youtube.com/watch?v=ewq69iNRdmQ (parameter set: two metal colors, noise and scratch scales, separate bump strengths)
- "Blender: Easy procedural rusted metal material" - https://www.youtube.com/watch?v=wg2OKSiHng0 (captions unavailable; mask idea only)
