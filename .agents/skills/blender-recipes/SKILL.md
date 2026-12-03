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
| Wood: rings, fibers, knots, finish | [wood](recipes/wood.md) | `wood.make_wood_material`, `wood.build_plank` | 6.5 |
| Brushed, scratched, galvanized, rusted metal | [metal](recipes/metal.md) | `metal.make_metal_material` | 6 |
| Leather and woven cloth | [leather-fabric](recipes/leather-fabric.md) | `leather.make_leather_material`, `make_fabric_material` | 5 |
| Metallic car paint, clear and dirty glass | [paint-glass](recipes/paint-glass.md) | `paint_glass.make_car_paint_material`, `make_glass_material` | 7 / 6 |
| Concrete, plaster, brick, ground grime | [masonry](recipes/masonry.md) | `masonry.make_concrete_material`, `make_brick_material`, `add_ground_grime` | brick 7, concrete 5 |
| Panel lines, screws, hinge, bevels | [hardsurface](recipes/hardsurface.md) | `hardsurface.build_panel` | 5 |
| Lights, lens DOF, AgX, glare | [lighting](recipes/lighting.md) | `lighting.setup_lighting`, `setup_camera`, `setup_color` | 7 |

Not yet written (research or code missing): skin/subsurface, organic
subdivision/sculpt, vehicle modeling, architecture with geometry nodes,
low-poly baking workflow. Use `blender-sculpting`, `blender-geometry-nodes`,
`blender-game-optimization` and `blender-texture-baking` for those.

## Use

```python
import sys; sys.path.insert(0, "art/lib")          # repo root relative
from blender.recipes import wood, metal, masonry
mat = wood.make_wood_material(seed=3, species="walnut", finish="varnished")
```

Run scripts with `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python x.py`.
Set Cycles `threads_mode="FIXED"`, `threads=2` on a shared machine.

## Rules that made every recipe better

1. Variation at three scales (macro cloud, mid pattern, fine grain) beats any single clever texture.
2. One height signal feeds both Bump and Roughness; roughness variation sells realism more than color.
3. Edges: real bevel geometry plus a Bevel-node edge mask for wear. Zero-radius edges never read as real.
4. Scale: texture frequencies are in real units; apply object scale before using Object coordinates.
5. Subtle: bump strengths 0.05-0.5, color ramps with close stops, never pure black/white albedo.

## Blender 5.3 API gotchas hit while building these

- `Material.use_nodes = True` still works but warns (removal in 6.0). Principled sockets: `Coat Weight`, `Coat Roughness`, `Specular IOR Level`, `Transmission Weight`, `Sheen Weight`, `Diffuse Roughness`; there is no `Subsurface Color` input.
- Mix node: sockets share names, address them by identifier (`A_Color`, `B_Color`, `Factor_Float`) and read `Result_Color` by identifier; `outputs["Result_Color"]` raises `KeyError: key "Result_Color" not found` (the name is `Result`).
- Noise texture has no `Normalize` socket; `noise_dimensions` is a property. Wave texture has `wave_type` BANDS/RINGS only plus `rings_direction`.
- `scene.view_settings.bl_rna` lists only `NONE` in background mode, but `view_transform = "AgX"` works. Looks are named `AgX - Punchy`, `AgX - Medium High Contrast`; bare `Punchy` raises `enum "Punchy" not found`.
- Compositor: `scene.node_tree` is gone; use `scene.compositing_node_group` (a node group needing a Group Output `Image` socket). Glare settings are input sockets (`Type`, `Strength`, `Size`).
- Boolean EXACT with one joined cutter mesh whose parts overlap returned a near-empty slab. Apply one Boolean per cutter.
- Texture `Object` coordinates ignore object scale only if scale is applied first; otherwise stretched.
