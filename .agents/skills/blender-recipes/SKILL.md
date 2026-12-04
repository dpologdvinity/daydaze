---
name: blender-recipes
description: Tested headless bpy recipes (Blender 5.3) distilled from expert tutorials for believable wood, metal, rust, leather, fabric, car paint, glass, concrete, brick, grime, hard-surface panels and photographic lighting. Use when a build looks CG or flat and you need a verified material/shape function with real node numbers, or when you need Blender 5.3 node-API gotchas.
---

# blender-recipes

Each recipe is a markdown note (the expert insight, node chain, numbers,
mistakes) plus a real function in `art/lib/blender/recipes/`. All functions are
exercised by `art/lib/blender/recipes/test_recipes.py` (renders previews to
`/tmp/blender-recipes/<topic>.png`). Materials keep every procedural branch on
Principled inputs (Base Color, Roughness, Metallic, Normal via Bump, Coat), so
they bake to textures with the usual Cycles bake (see `blender-texture-baking`).

| Need | Recipe | Function | Looks-real (1-10) |
| --- | --- | --- | --- |
| Wood: rings, fibers, knots, finish | [wood](recipes/wood.md) | `wood.make_wood_material`, `wood.build_plank` | 7 (was 5) |
| Brushed, scratched, galvanized, rusted metal | [metal](recipes/metal.md) | `metal.make_metal_material` | 6 |
| Leather and woven cloth (plain, twill) | [leather-fabric](recipes/leather-fabric.md) | `leather.make_leather_material`, `make_fabric_material` | leather 6, cloth 5 (was 4) |
| Metallic car paint, clear and dirty glass, tumbler | [paint-glass](recipes/paint-glass.md) | `paint_glass.make_car_paint_material`, `make_glass_material`, `build_tumbler` | paint 7, glass 7 (was 4) |
| Concrete, plaster, brick, ground grime | [masonry](recipes/masonry.md) | `masonry.make_concrete_material`, `make_brick_material`, `add_ground_grime` | brick 7, concrete 5 |
| Panel lines, screws, hinge, bevels, chipped paint | [hardsurface](recipes/hardsurface.md) | `hardsurface.build_panel`, `make_painted_panel_material` | 7 (was 5) |
| Molded plastic, perforated mesh back/grille | `plastic.make_plastic_material`, `plastic.make_mesh_fabric` (alpha clip or bump holes) | n/a |
| Glazed ceramic (speckle, unglazed foot, throwing rings), coffee surface (crema ring, irregular bubbles) | `ceramic_liquid.make_ceramic_material`, `make_coffee_material(seed, roast, scale_m, radius_m)` (radius is Object X/Y over `radius_m`, so ramps run 0..1 across the cup; bake the low disc with `smooth_by_angle` ~12 deg to avoid radial streaks; no refraction in glTF: bake surface base/roughness/normal) | n/a |
| Knit upper, foam midsole, ribbed rubber outsole | `soft_goods.make_knit_material`, `make_foam_material`, `make_rubber_material` | n/a |
| Beams, tapered legs, frustums, tubes, rounded boxes, rings, extruded outlines, mirror | `art/lib/blender/parts.py` (`beam`, `tapered_beam`, `frustum`, `cylinder_between`, `bevelled_box`, `torus_ring`, `extrude_polygon`, `mirror_x`, `superellipse` + `loft` for shoes/bottles/fuselages; test_parts.py) | n/a |
| Lights, lens DOF, AgX, glare | [lighting](recipes/lighting.md) | `lighting.setup_lighting`, `setup_camera`, `setup_color` | 7 |
| Car body blockout | [vehicle](recipes/vehicle.md) | `vehicle.build_car_body` | 5 |
| Building from a footprint | [architecture](recipes/architecture.md) | `architecture.build_building` | 6 |
| Skin and subsurface | [skin](recipes/skin.md) | `skin.make_skin_material` | 5 |
| Organic form with subdivision | [organic](recipes/organic.md) | `organic.build_gourd` | 6 |
| Low-poly asset with baked detail | [lowpoly-baking](recipes/lowpoly-baking.md) | links to `bake_pipeline.py` (branch `feat/blender-bake-export`) | n/a |

Honest-check tool: `compare_refs.py` renders a material flat next to a real CC0
Poly Haven photo (`/tmp/blender-recipes/refs/<topic>_cmp.png`); every material
marked "was N" above was fixed by looking at that side-by-side, not by feel.

## Use

```python
import sys; sys.path.insert(0, "art/lib")          # repo root relative
from blender.recipes import wood, metal, masonry
mat = wood.make_wood_material(seed=3, species="walnut", finish="varnished")
```

Run scripts with `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python x.py`.
Set Cycles `threads_mode="FIXED"`, `threads=2` on a shared machine.

## Object size (`scale_m`)

Texture frequencies are tuned for a ~1 m object. `make_leather_material`, `make_fabric_material`, `make_metal_material`
and the plastic recipe take `scale_m` (object size in meters): all Mapping frequencies are multiplied by `1 / scale_m` and
bump distances shrink with it. A 20 mm strap: `scale_m=0.02`; a 50 mm watch case: `scale_m=0.05`. Grain must still span
8+ px at the bake resolution, or it vanishes in the bake.

## Rules that made every recipe better

1. Variation at three scales (macro cloud, mid pattern, fine grain) beats any single clever texture.
2. One height signal feeds both Bump and Roughness; roughness variation sells realism more than color.
3. Edges: real bevel geometry plus a Bevel-node edge mask for wear. Zero-radius edges never read as real.
4. Scale: texture frequencies are in real units; apply object scale before using Object coordinates.
5. Subtle: bump strengths 0.05-0.5, color ramps with close stops, never pure black/white albedo.

## Blender 5.3 API gotchas hit while building these

- `bpy.ops.object.transform_apply` defaults to `location=True`: applying scale after `primitive_*_add(location=...)` bakes the position into the mesh, and a later `obj.location = ...` doubles the offset (objects floated at twice the height). Pass `location=False, rotation=False, scale=True`.
- Wave texture RINGS multiplies radius by 20 inside the node: ring period = 2 pi / (20 x Scale). Scale 480 aliases to gray.
- `join` leaves an empty material slot 0 when the first object had none; `materials.append` then shows nothing. Clear slots after joining.
- Mixing a coordinate vector with a noise color (Voronoi warp) needs a factor of about one cell (1 / scale); the tutorial value 0.02 turns a scale-380 Voronoi into noise.
- Voronoi on a texture frequency whose cells are sub-pixel at 480 px renders as flat gray; frame the patch so detail spans 8+ px.
- `Material.use_nodes = True` still works but warns (removal in 6.0). Principled sockets: `Coat Weight`, `Coat Roughness`, `Specular IOR Level`, `Transmission Weight`, `Sheen Weight`, `Diffuse Roughness`; there is no `Subsurface Color` input.
- Mix node: sockets share names, address them by identifier (`A_Color`, `B_Color`, `Factor_Float`) and read `Result_Color` by identifier; `outputs["Result_Color"]` raises `KeyError: key "Result_Color" not found` (the name is `Result`).
- Noise texture has no `Normalize` socket; `noise_dimensions` is a property. Wave texture has `wave_type` BANDS/RINGS only plus `rings_direction`.
- `scene.view_settings.bl_rna` lists only `NONE` in background mode, but `view_transform = "AgX"` works. Looks are named `AgX - Punchy`, `AgX - Medium High Contrast`; bare `Punchy` raises `enum "Punchy" not found`.
- Compositor: `scene.node_tree` is gone; use `scene.compositing_node_group` (a node group needing a Group Output `Image` socket). Glare settings are input sockets (`Type`, `Strength`, `Size`).
- Boolean EXACT with one joined cutter mesh whose parts overlap returned a near-empty slab. Apply one Boolean per cutter.
- Texture `Object` coordinates ignore object scale only if scale is applied first; otherwise stretched.
