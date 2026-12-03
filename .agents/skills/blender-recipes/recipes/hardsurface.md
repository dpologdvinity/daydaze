# Hard surface: panel lines, screws, hinge, bevels

Function: `hardsurface.py` `build_panel(name, width, height, thick, cols, rows, groove, groove_depth, bevel)` and `surface_stats`.

## Key insight

Order the stack: Boolean cuts first, Bevel after (angle limit 30 degrees, 3 segments, harden normals) so every new edge catches light. The non-destructive trick from the tutorials is Solidify + Edge Split + Bevel with marked sharp edges (see below); the scripted version cuts true grooves with Booleans, which is simpler to automate and bakes cleanly.

## Chain (real sizes in meters)

Slab 0.8 x 0.5 x 0.03 -> one EXACT Boolean difference per groove cutter (width 4 mm, depth 3 mm; grid cols x rows plus a border groove 4 cm inset) -> apply -> Bevel 1.5 mm, 3 segments, limit method Angle 30 degrees, harden normals -> apply -> join screws (cylinder r 6 mm, 20 verts, in corners), hinge (two 8 mm barrels + leaf boxes), handle (two posts + bar) -> `shade_smooth_by_angle(35 degrees)`.

Tutorial's non-destructive alternative: modifiers Edge Split (sharp edges only) -> Solidify (outward) -> Bevel with Clamp Overlap off; mark panel loops sharp in Edit Mode; clear sharp to remove a cut. Good when you later bake the cuts to a normal map. Subdivision-based panels: cut with Knife on the subdivided cage, separate with P, Solidify with rim off.

## Material: `make_painted_panel_material(color, wear, seed)`

v1 rendered flat gray (score 5) because (a) my test appended the material after `join` left an empty slot 0, so the paint never showed; `build_panel` now clears slots; (b) no edge or cavity response. Now: enamel (metallic 0, roughness 0.45, coat 0.3), Bevel-node edge mask (radius 4 mm) broken by Noise 180 and ramp flips to bare steel (metallic 1, gray 0.55, rough 0.33), ambient-occlusion node darkens grooves. Reads as chipped painted steel (about 7).

## Common mistakes

- Bevel before Boolean: cut edges stay razor sharp.
- One joined cutter mesh for EXACT Boolean when cutters overlap: near-empty result on 5.3. Apply per cutter.
- Bevel amount above the groove width: collapsed geometry.
- Auto-smooth: in 5.x use `bpy.ops.object.shade_smooth_by_angle`.
- Perfect machine edges: add edge wear with the Bevel-node mask (see `common.edge_mask`).

## Sources

- "Blender Secrets - Easy Non-Destructive Panel Cuts" - https://www.youtube.com/watch?v=YD9u-5h9_3Q (edge split + solidify + bevel, mark sharp)
- "NON DESTRUCTIVE hard surface panelling - Blender tutorial" - https://www.youtube.com/watch?v=Xd4gNCUw-hg (modifier order, knife + separate panels)
