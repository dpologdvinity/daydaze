# Concrete, plaster, brick, dirt and grime

Functions: `masonry.py` `make_concrete_material(seed, kind, tone)` (concrete or plaster), `make_brick_material(seed, brick, mortar, scale)`, `add_ground_grime(mat, height, seed, dirt, z_zero)`, `build_wall`.

## Key insight

Real walls are never one value. Layer a macro cloud, mid stains and fine pits, and let one height drive bump and roughness. Dirt is a mask, not a texture: Z gradient (Separate XYZ), negated, plus noise (use object coords so it is not stretched), contrasted with a ramp, then used to mix any base material. Wrap it so it is reusable.

## Chain

Concrete: Noise 1.6 (macro, ramp 0.7x..1.15x tone), Noise 9 (mid, Multiply 0.82..1.05), vertical rain streaks Noise 6 on mapping scale (6, 6, 0.6) -> ramp 1..0.72, pits Voronoi F1 scale 90 gated by a sparse noise mask (0.55..0.6) -> darken and bump; roughness 0.95..0.7; bump 0.4 (plaster 0.12, no pits).

Brick: Mapping rotated X 90 degrees, Brick texture scale 3, mortar size 0.015, smooth 0.1, offset 0.5, brick width 0.5, row height 0.17, Color1/Color2 two reds; per-brick Noise 18 multiplies 0.65..1.1; bump 0.7 from brick Fac x0.8 + noise x0.2, roughness 0.88.

Grime: mask = noise x 0.9 + (0.9 - (Z - z_bottom) / height); ramp 0.45..0.8; mix base color to dark soil, roughness to 0.95. `z_zero` is the object-local Z of the bottom edge (default 0: origin at the bottom, as `build_wall` gives; pass minus half the height for a centered mesh).

## Common mistakes

- Pure black mortar or flat brick color. Perfectly straight courses (add slight Mapping noise) and no per-brick tint.
- Grime mask with Generated/UV coordinates: stretched; use Object.
- Forgetting which Z: object-local vs world; a rotated object breaks the mask.

## Sources

- "How to Add Ground Dirt to Your Objects in Blender", Kylsonn Batista - https://www.youtube.com/watch?v=zMaZjx2JC_U (Z-gradient + noise mask, node group)
- "How to texture REALISTIC buildings in Blender", CG Boost - https://www.youtube.com/watch?v=ilaD-V8R1gI (captions unavailable; consulted by title only)
