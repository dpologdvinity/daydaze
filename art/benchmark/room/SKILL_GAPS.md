# Skill and toolkit gaps found by the living-room benchmark (task 13)

Scene-level work, not single assets. Each item: what happened, the exact text, a proposed fix.

1. **No scene-assembly helper.** `kitbash.normalize` fits one object; placing 11 GLBs needed my own `place()` in
   `art/benchmark/room/build.py` (center bbox on an Empty, scale to a real size or exact (x, y, z), turn about Z, slide to a wall so
   the rotated footprint sits N cm away, parent to a group Empty). Fix: add `kitbash.place(objs, name, parent, pos, rot, height|dims,
   wall=, gap=)` and a `scene_kit.py` with `box()` (axis-aligned box with world-space box-projected UVs, joined per material),
   `wall_with_openings()` and `look_at()`; document the facing convention (front = -Y, rot +90 faces +X).
2. **optimize_model `auto` hangs silently.** Coffee table (30k tris, 1 material): the log stops at
   `[optimize] welded 4602 seam-split vertices` and my `timeout 900` killed it (exit 124, no GLB, no message). Shelf sat at the same
   line for 2.5+ minutes. `--method collapse` finished both in under a minute. Fix: print per-stage progress and elapsed time,
   default `time_budget_s` (~120 s) for `auto`, and say which candidate (voxel/scan) is running.
3. **Image colorspace gotcha, black textures.** `im = bpy.data.images.new(...); im.pixels.foreach_set(a); im.colorspace_settings.name = "sRGB"`
   zeroes the buffer (reads back `[0, 0, 0, 1]`), so generated rug and picture textures rendered black and the first shaft card
   opaque white. Set the colorspace BEFORE writing pixels. Fix: `kitbash.make_image(name, rgba_array, srgb=True)` that does it in the
   right order and packs, plus a line in blender-texturing.
4. **qa_glb has no scene mode.** Defaults are asset limits (8 draws, 4 materials, 48 MB), so a room needs six flags. `draws` counts one per
   mesh/primitive group, not distinct (primitive, material) pairs, and does not say how many draws instancing saved; the flat-normal
   failure `flat normal map (R/G stdev 1.4/1.6 of 255)` does not name which texture (it was the ambientCG plaster; found by decoding
   every webp by hand). `--json` prints the JSON and then the human summary, so `json.load` fails (`Extra data`). Fix: `--scene`
   preset (250 draws, 300k tris, 40 materials, 96 MB), report distinct pairs, instanced-node count and draws saved, name the
   offending texture, and print JSON only with `--json`. Also it cannot open external-file glTF (Poly Haven `*.gltf` + `.bin`).
5. **Instancing and the scene export are tribal knowledge.** Blender emits EXT_mesh_gpu_instancing only for linked duplicates (shared
   mesh data) that are children of ONE Empty, and `export_gpu_instances=True`; `export_pipeline.export_glb` hard-codes
   `export_lights=False`, takes a flat object list and always runs `optimize` with defaults. gltf-transform `optimize` defaults
   to `--simplify true` (would decimate a scene) and `--join` needs `--flatten` (which destroys the Room/Furniture/Props hierarchy):
   I passed `--simplify false --instance false --flatten false`. Fix: `export_pipeline.export_scene(roots, path, lights=True,
   gpu_instances=True)` with those flags, and a recipe in blender-export-pipelines.
5b. Blender prints `WARNING: More than one shader node tex image used for a texture. The resulting glTF sampler will behave like the
   first shader node tex image.` for every optimized asset re-exported in a scene (the optimizer's ORM wiring). Harmless but noisy
   (hundreds of lines); either wire one image node per slot in `bake_pipeline.build_low_material` or silence in the exporter wrapper.
6. **Lighting tools are studio-only.** `lookdev.studio` has `product`, `outdoor_overcast`, `golden_hour`; no interior rig. I had to learn:
   Cycles treats a transmissive window pane as opaque to the sun (set the glass object's `visible_shadow = False`), a light portal
   (`light.cycles.is_portal`) is needed for noise-free interiors, and the "light shaft" has to be a faked alpha card for the game.
   Fix: `lookdev.interior(scene, window=..., sun_dir=..., lamp=...)` that builds sun + sky + portal + glass fix, and
   `kitbash.light_shaft(window_corners, sun_dir)` that returns the double-sided frustum with an alpha-ramp texture.
   Draft renders were also dark with world strength 1: `studio(strength=2.5)` plus AgX exposure +0.7 was needed for a room.
7. **No scene-level bake.** `bake_pipeline` only bakes high-to-low per object. A cheap AO lightmap for the floor and walls needs unique
   UVs, a second UV channel (`aoMap` on `uv1`) and the "glTF Material Output" Occlusion socket; there is no helper, so I did NOT bake AO
   (not tried: no time). Fix: `bake_pipeline.bake_ao_lightmap(objs, size, uv_name)`.
8. **appearance.report is object-centric.** It needs masks and imports bpy at module level (cannot run in plain Python); I passed
   whole-frame masks. Fix: `mask_ref=None, mask_model=None` meaning "whole frame" when `scene=True`, and import bpy lazily.
9. **No per-asset budget planner.** `optimize_to_budget` takes a fixed budget per asset ("large" = 20k). In a scene the sofa, coffee table
   and bookshelf each took ~18-19k triangles although they are medium-size background pieces. Fix: `plan_budgets(assets, scene_tris,
   weights=screen_importance)`.
10. **Packed-image resize.** `Image.scale()` on an imported (packed) image works, but then the exporter only embeds the new size after
   `Image.pack()`; undocumented. Add to kitbash a `cap_textures(objs, px)` helper (mine is `import_meshes` in build.py).
11. **Instance material variety.** Instanced books share one mesh and so one material: six book colors cost six draw calls. EXT_mesh_gpu_instancing
   has no per-instance color. Fix: a documented trick (vertex-color atlas strip, or one atlas material + UV offset per color mesh).
12. **Build error worth documenting:** `ValueError: faces.new(...): face already exists` when building a double-sided card in bmesh by
   adding both windings; use one face and a material with `use_backface_culling = False` (glTF `doubleSided`).
