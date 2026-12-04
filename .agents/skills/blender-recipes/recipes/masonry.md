# Concrete, plaster, brick, dirt and grime

Functions: `masonry.py` `make_concrete_material(seed, kind, tone)` (concrete or plaster), `make_brick_material(seed, brick, mortar, scale)`, `add_ground_grime(mat, height, seed, dirt, z_zero)`, `build_wall`.

## Key insight

Real walls are never one value. Layer a macro cloud, mid stains and fine pits, and let one height drive bump and roughness. Dirt is a mask, not a texture: Z gradient (Separate XYZ), negated, plus noise (use object coords so it is not stretched), contrasted with a ramp, then used to mix any base material. Wrap it so it is reusable.

## Chain

Concrete (rewritten after comparing with Poly Haven concrete_wall_008, CC0; v1 scored 4 because it was blotchy and high contrast, real concrete is uniform): Noise 1.4 macro -> ramp 0.92x..1.07x tone only; Noise 40 mid -> 0.93..1.04; pits Voronoi F1 scale 420 gated by a sparse noise (0.38..0.46) darkening 0.9 and bump 0.5 distance 0.002; faint rain streaks; formwork seams: Brick texture 1.2 x 0.6 m panels, mortar 1.5 mm, Color luminance -> multiply 0.72..1.0. Roughness 0.93..0.75. Plaster: no pits/seams, bump 0.12. About 5: pits are sub-pixel at 480 px, shoot closer to see them. Pass `wall=True` for a wall facing -Y.

Brick: Mapping rotated X 90 degrees, Brick texture scale 3, mortar size 0.015, smooth 0.1, offset 0.5, brick width 0.5, row height 0.17, Color1/Color2 two reds; per-brick Noise 18 multiplies 0.65..1.1; bump 0.7 from brick Fac x0.8 + noise x0.2, roughness 0.88.

Grime: mask = noise x 0.9 + (0.9 - (Z - z_bottom) / height); ramp 0.45..0.8; mix base color to dark soil, roughness to 0.95. `z_zero` is the object-local Z of the bottom edge (default 0; `build_wall` is centered, so pass -height/2).

## Common mistakes

- Pure black mortar or flat brick color. Perfectly straight courses (add slight Mapping noise) and no per-brick tint.
- Grime mask with Generated/UV coordinates: stretched; use Object.
- Forgetting which Z: object-local vs world; a rotated object breaks the mask.

## Sources

- "How to Add Ground Dirt to Your Objects in Blender", Kylsonn Batista - https://www.youtube.com/watch?v=zMaZjx2JC_U (Z-gradient + noise mask, node group)
- "How to texture REALISTIC buildings in Blender", CG Boost - https://www.youtube.com/watch?v=ilaD-V8R1gI (captions unavailable; consulted by title only)
- Poly Haven concrete_wall_008 (CC0 reference photo) - https://polyhaven.com/a/concrete_wall_008
