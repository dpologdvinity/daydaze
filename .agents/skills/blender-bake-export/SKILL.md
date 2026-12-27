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
   `res = bake_high_to_low([high], low, 1024, out_dir, maps=("base","normal","orm","emit"), name="crate", extrusion=0.02, max_ray_distance=0.06, ao_samples=None)`
   `ao_samples=None` (default) picks 24 for dense highs or 2k maps, 32 above 5k high tris, else 64, and prints a rough time estimate; sizes must be powers of two (others raise).
   Returns `{"paths", "stats", "material"}`; the low object now has one plain Principled material with image textures
   (sRGB base, Non-Color normal/ORM, a `glTF Material Output` group for AO). PNGs: 16-bit normal and ORM, 8-bit base/emit.
   Defaults: extrusion = 1% of the bbox diagonal, max ray 2.5x that (a 110 mm mug: 1.1 mm, which misses a 1.3 mm relief: use ~3 mm / 9 mm on mm-scale objects, and render the GLB once before shipping, because a ray miss at an open cap shows as a black dot that `qa_glb.mjs` cannot see). qa_glb counts triangles after the optimize step, so its number is the authoritative one. Set them yourself to just over the tallest
   high-poly protrusion / deepest gap (rays that miss give flat or black texels). `bake_high_to_low` samples 4000 inward rays
   before baking, prints `[bake] WARNING: N% of sampled rays miss ...` with a suggested extrusion / max ray when more than
   2% miss, and returns the fraction as `stats["ray_miss_fraction"]` (`warn_ray_miss=False` skips the check) (`bake_pipeline.ray_miss_fraction` runs it alone). The usual
   cause is a sparse low mesh under a bent or displaced high (a seat waterfall): the flat low faces drift past the max ray distance
   and a dark band bakes in, so subdivide the low where you bend it, or raise extrusion / max ray. Keep embedded ends of parts
   (handle ends inside a wall) shallow: low faces buried inside another part bake black.
3. **Alpha** (only if needed): `build_low_material(res["material"], res["paths"], alpha="MASK")` (base alpha through a
   Math GREATER_THAN node; the exporter emits `alphaMode: MASK`). `bake_high_to_low(..., alpha="MASK")` (or BLEND) now bakes the high materials' Alpha (alpha texture or constant) into the base map's A channel by the emission trick (`stats["alpha_mean"]`; "base" must be in `maps`). Never patch the JSON.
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
8. Record the asset in `docs/assets.md` and `src/game/core/credits.ts` if it is third-party; own work needs no entry.

Low mesh without UVs: `bake_high_to_low` calls `bake_pipeline.auto_uv(low)` (smart project, `angle_limit=1.15`,
`island_margin=0.003`); call it yourself to tune the margin, or author UVs for hero assets. For a bevelled low-poly
run `bake_pipeline.smooth_by_angle(low, 0.5236)` (30 deg) instead of plain per-polygon smooth, or bevel chamfers
read as facets. Edit-mode operators (`uv.smart_project`, `mesh.select_all`) fail inside `temp_override` with
"context is incorrect": set `view_layer.objects.active` and the selection, then plain `mode_set`.

The old default of 128 AO samples took 13+ minutes on a 44k-poly high at 2048; pass `ao_samples` only to go lower or for a final polish. `.opt.glb` is the file to QA and ship (the raw GLB carries 16-bit normal PNGs, ~30 MB).

**Bake times (CPU, 2-3 threads, ao_samples 24-48).** Idle machine: 1024 px ~1-2 min, 2048 px ~4-6 min for a 17-object
high-poly. Under load (shared box, load average ~11) multiply by 4: 1024 px ~3-5 min, 2048 px 16+ min, and
`timeout 900` kills it silently. Use 1024 and `ao_samples=24` while iterating, bake `maps=("base","normal")` first and
ORM last, run the bake in its own process so a timeout does not lose the build, and only go to 2k for the final bake.

**Glass, refraction and other unbakeable looks.** Transmission/refraction cannot be baked. Keep the glass out of
`high_objs` and out of the joined low mesh, give it its own object and material (Principled with `Transmission Weight`
and `IOR`, exported as `KHR_materials_transmission` / `KHR_materials_ior`) or use alpha blend (`blend_method`, a
plain alpha < 1), and export it together with the baked low: `export_glb([low, glass], ...)`. Emissive parts that are
not on the atlas follow the same rule.

**Clear coat (car paint, lacquer).** `kitbash.set_clearcoat(mat, weight=1.0, roughness=0.05)` sets Principled Coat Weight/Roughness,
exported as `KHR_materials_clearcoat` (check the GLB JSON). The bake does not carry it: use
`optimize_to_budget(clearcoat=(1.0, 0.05))` (values 0..1, checked up front) or set it on the final material before `export_glb`. A single-material download with glass
painted into the texture: `kitbash.split_material_by_faces(obj, kitbash.dark_face_mask(obj), glass_mat)` before optimizing (heuristic, see blender-acquire).
QA for long models: `qa_glb.mjs --long-axis Y|X|Z|any` (default any = no axis warning; a named axis warns when the model is longest elsewhere; warnings never change the exit code).

Run Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python <script> -- <args>`.
Everything is CPU Cycles, 3 threads, fixed seed: deterministic and headless. Self-test:
`art/lib/blender/test_bake_pipeline.py` (and `test_auto_uv.py` for the UV helpers). The high-poly materials must be plain Principled graphs: a Mix Shader cannot be baked, so get color-block boundaries from a ramp on object-coordinate math feeding Base Color, not per-face material slots (they stair-step). (flat-normal check, ORM ranges, MASK alpha, GLB passes QA).

## Budgets (propose per asset class; low tier is under 250 draw calls and 300k triangles for the whole frame)

| Asset | Tris | Materials / draws | Textures |
| --- | --- | --- | --- |
| Hero prop | <= 8k | <= 4 / <= 8 | one 1k atlas set (base, normal, ORM = 3 x 5.6 MB = 17 MB). 2k is 22 MB per texture, so it passes the 48 MB VRAM gate in `qa_glb.mjs` only with at most 2 textures (e.g. base + normal on a single material); 2k x 3 = 67 MB FAILS |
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
- Set an image's colorspace BEFORE writing its pixels: setting it afterwards zeroes the buffer (black rugs and pictures). `kitbash.set_image_pixels(img, rgba, colorspace)` does it in the right order and packs.
- Displace-modifier dents need a mesh dense enough to carry them: subdivide edges to about 10 mm (`bmesh.ops.subdivide_edges`
  loop in `build_crate.py`), not just Subsurf, or long planks stay coarse.
- Cage too short: gap bottoms and rivet tops bake flat. Rays start `extrusion` above the low surface and travel
  `max_ray_distance`, so `max_ray_distance` must exceed `extrusion` plus the deepest gap.
- `export_gpu_instances` silently emits nothing unless the linked duplicates are children of one Empty that is also exported.
- Hidden geometry (the low body under band strips) still gets baked; harmless but wastes atlas space.
- Plank-heavy high-poly (200k tris) renders in about 3 minutes per 768 px view at 24 samples on 3 threads: budget the
  renders, use `n=4` on contact sheets while iterating.

- `qa_glb.mjs --scene` checks a whole room (250 draws, 300k tris, 40 materials, 96 MB, 1k maps) and names the offending texture or material in each failure; `--expect-nodes name,child:parent` and `--expect-tree` check the node tree. It prints the tree, the distinct (mesh, material) pairs and the draws saved by instancing.
- Articulated props (lamps, doors, arms): see "Articulated props" in `blender-optimize` (`optimize_parts`, no quantization, `--expect-nodes`).

See also `blender-optimize` for the one-call optimizer for arbitrary imported models.

## Rigged meshes (skinned export)

`optimize_model.optimize_to_budget` handles them end to end (see blender-optimize). By hand: weld seam-split vertices
first (`kitbash.weld_by_distance`), apply a collapse Decimate moved to modifier index 0 while the Armature modifier and
vertex groups stay on the mesh, limit to 4 joints and renormalize (`vertex_group_limit_total` + `vertex_group_normalize_all`),
bake from the ORIGINAL at REST pose (`pose_position = "REST"`, no action assigned), set `use_fake_user` on every action (an
unassigned action is not exported otherwise), then `export_glb([armature, *meshes])`. `qa_glb.mjs` reports `rig` (joints,
animations, max influences, unweighted vertices, weights not summing to 1, NaN, joint indices) and takes `--max-bones N`.
