# Low-poly game asset with baked detail

No new code: the tested pipeline lives on branch `feat/blender-bake-export` as `art/lib/blender/bake_pipeline.py` (`bake_high_to_low(high_objs, low_obj, size, out_dir, maps=...)`: ray-cage normal + AO, base/roughness/metallic through the emission trick, ORM packing, 16-bit PNGs written with numpy). Read it with `git show feat/blender-bake-export:art/lib/blender/bake_pipeline.py`. Do not duplicate it.

## Key insight

Bake detail, do not model it: a high-poly (with the recipes in this skill, including `hardsurface.build_panel` grooves, wear and wood grain) is projected onto a clean low-poly with non-overlapping UVs; the low-poly then needs only one Principled material built from the maps. The ray cage (extrusion about 2 percent of the bounding box) and matching smoothing on the low-poly decide the quality of the normal map.

## Steps

1. Low-poly: <= budget (props 500-3000 tris), hard edges where UV seams split, UVs unwrapped with 4-8 px padding, one material.
2. High-poly: the recipe output with modifiers applied (`build_panel` already returns an applied mesh). Keep both objects at the same transform.
3. Bake tangent-space normal in OpenGL convention (glTF), AO, and base color/roughness/metallic from the high-poly Principled inputs (every recipe here keeps those inputs bakeable on purpose: procedural branches feed Base Color, Roughness, Metallic and Bump-derived Normal).
4. Pack ORM (R AO, G roughness, B metallic); mark normal and ORM Non-Color; export glTF.

## Common mistakes

- Bake with a Diffuse pass on metals (black); use the emission trick.
- Mirrored UVs with baked normals (flipped shading); overlapping UVs (AO smear).
- Cage too small (missing detail) or too big (ghost edges); different smoothing on the low-poly.
- sRGB on normal/ORM images.

## Sources

- "How to Bake Perfect Normal Maps in Blender!", UnrealMatter - https://www.youtube.com/watch?v=8cCk8h9Eotk (no captions available; consulted by title)
- "Texture Bake High Poly Details to a Low Poly Mesh (Blender Tutorial)", Ryan King Art - https://www.youtube.com/watch?v=Zxl38NpPWdo (captions not fetched)
