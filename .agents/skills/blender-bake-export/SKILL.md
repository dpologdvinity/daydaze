---
name: blender-bake-export
description: Take any Blender-built asset to a game-ready, verified glTF for the Daydaze R3F game - high-to-low bake (tangent normal, AO, base, roughness, metallic via emission trick, ORM pack), LOD and instancing, GLB export, gltf-transform optimize, headless three.js QA, and studio renders. Use for any hero prop or scenery asset that must ship as a GLB.
---

# Blender bake, export and verify (Blender 5.3, Daydaze)

Code lives in `art/lib/blender/`; the worked example is `art/props/crate/build_crate.py`.
Blender modules import each other with `sys.path.insert(0, <art/lib/blender>)`.

## Pipeline, in order

1. **Model** a high-poly (real bevels, gaps, displacement; Principled materials, procedural or image) and a low-poly
   (the silhouette only, hard edges where the UV splits, **non-overlapping UVs**, meters, sits on z=0, origin sensible).
   High and low must occupy the same place in space.
2. **Bake** (`bake_pipeline.py`):
   `res = bake_high_to_low([high], low, 1024, out_dir, maps=("base","normal","orm","emit"), name="crate", extrusion=0.02, max_ray_distance=0.06, ao_samples=48)`
   Returns `{"paths", "stats", "material"}`; the low object now has one plain Principled material with image textures
   (sRGB base, Non-Color normal/ORM, a `glTF Material Output` group for AO). PNGs: 16-bit normal and ORM, 8-bit base/emit.
   Defaults: extrusion = 1% of the bbox diagonal, max ray 2.5x that. Set them yourself to just over the tallest
   high-poly protrusion / deepest gap (rays that miss give flat or black texels).
3. **Alpha** (only if needed): `build_low_material(res["material"], res["paths"], alpha="MASK")` (base alpha through a
   Math GREATER_THAN node; the exporter emits `alphaMode: MASK`). Never patch the JSON.
4. **LOD / instances**: `make_lod_and_instances(low, ratios=(1, .5, .2), instances=[((x,y,z), rot_z)])` gives
   `<name>_LOD0..2` and linked-duplicate instances (shared mesh, parented to an Empty so `gpu_instances=True` emits EXT_mesh_gpu_instancing; export the Empty with them: `export_glb([*r["root"], *r["instances"]], ..., gpu_instances=True)`).
5. **Export + optimize** (`export_pipeline.py`): `info = export_glb([low], "out/crate.glb", gpu_instances=False)`
   writes `crate.glb`, then `crate.opt.glb` through
   `npx -y @gltf-transform/cli@4.5.1 optimize ... --compress meshopt --texture-compress webp --flatten false --palette false --prune-attributes false`
   and returns `raw_kb`/`opt_kb`. `gpu_instances=True` emits `EXT_mesh_gpu_instancing` for linked duplicates.
6. **QA** (loads with the same GLTFLoader + MeshoptDecoder as the game, in plain Node, textures decoded by sharp):
   `node art/lib/blender/qa_glb.mjs out/crate.opt.glb --max-tris 8000 --max-materials 4`
   Reports tris, draw calls, textures + VRAM, bbox meters, grounding, UVs, NaN, degenerate tris, non-power-of-two
   textures, flat normal maps. Exit 1 on failure.
7. **Look at it** (`render_rig.py`): `studio_render(objs, out, views=((35,25),(215,25)))`,
   `turntable_contact_sheet(objs, out, n=8)`, `compare_sheet(blender_png, game_png, out)`. Read the PNGs. High vs low
   must look nearly identical. For the in-game look, screenshot the prop in the game and use `compare_sheet`.
8. Record the asset in `docs/assets.md` and `src/game/credits.ts` if it is third-party; own work needs no entry.

Run Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python <script> -- <args>`.
Everything is CPU Cycles, 3 threads, fixed seed: deterministic and headless. Self-test:
`art/lib/blender/test_bake_pipeline.py` (flat-normal check, ORM ranges, MASK alpha, GLB passes QA).

## Budgets (propose per asset class; low tier is under 250 draw calls and 300k triangles for the whole frame)

| Asset | Tris | Materials / draws | Textures |
| --- | --- | --- | --- |
| Hero prop | <= 8k | <= 4 / <= 8 | one 1k-2k atlas set (base, normal, ORM), VRAM <= 48 MB |
| Common prop | <= 2k | 1 | 512-1k |
| Distant LOD | <= 25% of LOD0 | 1 | shared |

## Pre-ship checklist

- [ ] QA exits 0 and the numbers are in the PR text.
- [ ] Normal map is not flat (qa checks R/G stdev), AO/roughness/metal channels plausible (`res["stats"]`).
- [ ] High vs low render compared by eye, from two sides, plus the turntable.
- [ ] Bbox is in meters, upright (Y-up in the GLB), sitting on y=0.
- [ ] No manual JSON patching; alphaMode came from the material.
- [ ] Textures power of two, WebP via the optimize step, meshopt decoder is already set up in the game loaders.
- [ ] The source `.py` is committed; the GLB goes where its consumer loads it (`public/models/...`).

## Pitfalls hit on Blender 5.3

- A fully metallic material baked with DIFFUSE/COLOR is black. The pipeline routes each Principled input through an
  Emission shader and bakes EMIT (also works for texture-linked inputs). Do not bake base color with a DIFFUSE pass.
- `bpy.ops.render.render(write_still=True)` and `save_render` run the view transform; the pipeline writes its own PNGs
  from numpy so bakes are never tone-mapped. Renders use the `Standard` view transform.
- Bake targets are float Non-Color images. Give each one a fill value (`generated_color`): normal `(0.5,0.5,1)`.
- `bpy.ops.object.bake` needs the target image node ACTIVE in the low material and the highs selected with the low
  active; the code sets this and wraps it in `bpy.context.temp_override`.
- Textures made before `bpy.ops.wm.read_factory_settings(use_empty=True)` die with
  `ReferenceError: StructRNA of type CloudsTexture has been removed`. Create data after the reset.
- `bpy.data.objects.remove(obj)` twice raises `ReferenceError: StructRNA of type Object has been removed`.
- The glTF exporter warns `More than one shader node tex image used for a texture` when one image feeds several
  slots (ORM). Harmless; one texture is emitted.
- `Material.use_nodes` prints a DeprecationWarning (removed in 6.0); the node tree is still created in 5.3.
- Node's `GLTFLoader` needs `globalThis.self = globalThis` and a `createImageBitmap` stub
  (`ReferenceError: self is not defined`); `qa_glb.mjs` has both.
- Displace-modifier dents need a mesh dense enough to carry them: subdivide edges to about 10 mm (`bmesh.ops.subdivide_edges`
  loop in `build_crate.py`), not just Subsurf, or long planks stay coarse.
- Cage too short: gap bottoms and rivet tops bake flat. Rays start `extrusion` above the low surface and travel
  `max_ray_distance`, so `max_ray_distance` must exceed `extrusion` plus the deepest gap.
- `export_gpu_instances` silently emits nothing unless the linked duplicates are children of one Empty that is also exported.
- Hidden geometry (the low body under band strips) still gets baked; harmless but wastes atlas space.
- Plank-heavy high-poly (200k tris) renders in about 3 minutes per 768 px view at 24 samples on 3 threads: budget the
  renders, use `n=4` on contact sheets while iterating.
