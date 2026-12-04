---
name: blender-scenery
description: Use when building realistic scenery assets (terrain, rocks, trees, ground, props, PBR materials) with headless Blender 4.2+/5.x scripts for export to glTF/GLB in a web (three.js/R3F) game.
---

# Realistic scenery with headless Blender for the web

Run: `blender --background --factory-startup --python script.py -- <args>`.
Rule of thumb for this budget (<250 draw calls, <300k tris): **realism = baked PBR maps + normal maps + instancing + lighting in the engine**, not polys. Blender is the factory; the game does the final look.

Confidence tags: [V] verified from a source, [B53] probed against headless Blender 5.3.0 on 2026-12-02, [K] from memory of the API (check with a 1-line test run), [?] unsure. Where a [B53] note contradicts a [K] or [?] line, trust [B53].

## 0. Pipeline in one picture
1. Build detail high (procedural material, GN scatter, sculpt noise) in Blender.
2. Make a low-poly game mesh (decimate / retopo / remesh / hand-modeled with bevels). Unwrap (UVs).
3. Cycles-bake to images: base color, normal (tangent), roughness, AO (and emit for any grayscale).
4. Rebuild a *plain* Principled BSDF material pointing at those images. Export GLB.
5. `gltf-transform optimize` (meshopt/WebP or KTX2), then check in the game with real lighting.
Procedural nodes (Noise, Voronoi, ColorRamp, etc.) do NOT export; they come out as flat color [V: secondary sources]. Bake first.

## 1. Procedural and PBR material craft
### Real-world reference values (linear albedo, i.e. what you type into Base Color after sRGB->linear; aim for these, not pure white/black)
| Surface | Albedo (linear) | Roughness |
|---|---|---|
| Fresh asphalt / charcoal | 0.03-0.05 | 0.85-0.95 (wet: 0.15-0.4 with puddles at 0.05-0.1) |
| Worn asphalt | 0.10-0.15 | 0.8-0.9 |
| Concrete | 0.35-0.5 | 0.7-0.95 |
| Dry soil / dirt | 0.1-0.25 (dark loam 0.05-0.1) | 0.85-1.0 |
| Sand | 0.3-0.45 | 0.85-1.0 |
| Grass / leaves | 0.08-0.2, green-dominant, slightly yellow in sun | 0.5-0.8 (leaves have waxy sheen) |
| Bark | 0.04-0.15 | 0.8-1.0 |
| Rock (granite/limestone) | 0.15-0.4 | 0.6-0.95 |
| Brick | 0.2-0.35 | 0.7-0.9 |
| Snow | 0.8-0.9 | 0.5-0.8 |
| Water (surface) | not albedo: low roughness 0.0-0.1, IOR 1.33, dark tinted volume | |
| Metal (steel/aluminum) | base color is F0 (0.5-0.9); metallic 1.0 | 0.2-0.6 brushed; rust: metallic 0 + roughness 0.9 |
Sources for measured values: physicallybased.info [V url resolves]. Rules: sRGB base color stays within ~30-240 (never 0 or 255); metallic is binary except at edges of rust/paint; dielectric Specular IOR Level stays default (0.5; IOR 1.45-1.5).

### Layered-noise recipe (the realism engine)
Never use one noise. Stack 3 scales and drive *different* channels from *different* noise seeds:
1. Macro (scale 1-3, detail 2): large color patches, +-10% value shift. Mix color via `MixRGB`/Mix (Overlay or Soft Light, fac 0.3-0.5).
2. Meso (scale 8-20, Voronoi+Noise): cracks, clumps, stains.
3. Micro (scale 80-300): grain, fed to Bump (strength 0.1-0.3, distance 0.01-0.02).
Distort the vector first: `Noise(scale 3, detail 0) -> Mix(Vector, factor 0.2) -> next texture` to kill the "perfect CG" look.
Roughness breakup: `ColorRamp(noise)` mapped to e.g. 0.55-0.95 (not constant). Roughness variation is often more convincing than color variation. Add a different low-freq noise for "polished by use" patches.
Color variation: HSV node (hue +-0.02, value +-0.15 driven by noise); never pure single-color + noise.
Bump vs displacement: bump (cheap) for micro; real displacement only on a subdivided mesh in Cycles (Displacement method 'BOTH'/'DISPLACEMENT'). Displacement does NOT export; bake it to a normal map (and tiny geo if needed).
Edge wear: Geometry node `Bevel` (Cycles only) -> normal -> `Dot`/or `Pointiness` (Geometry node, Cycles; needs dense mesh) -> ColorRamp (narrow, 0.45-0.55) -> Mix lighter/rougher/more metallic color. Multiply with noise so wear is broken.
Dirt/AO mask: `Ambient Occlusion` node (Cycles, inside=False, distance 0.1-0.5) -> ColorRamp -> mix dark, rougher, desaturated brown into crevices. Add vertical streaks: Noise with scale (x 4, y 4, z 40) via Mapping on Object coords for rain streaks beneath edges.
Gravity: mask by normal: `Geometry.Normal -> Separate XYZ -> Z -> ColorRamp` = moss/dust/snow on top faces; use `Object` coords + wide noise to break the line.
Wetness: lower roughness (0.1-0.3), darken albedo ~30%, drive with the same AO/cavity mask.
Tiling caveat: Blender procedural noise is NOT tileable. For ground/walls prefer CC0 tiling photo textures (Poly Haven, ambientCG; project rule "download, don't build") and spend procedural effort on unique hero props, trim sheets and macro-variation masks. If you must bake tileable, bake in a plane and use `Mapping` with period-safe patterns (Wave/Brick/Checker) or bake an offset blend in an image editor [?].

### bpy: build a procedural material (4.x names) [K]
```python
import bpy
mat = bpy.data.materials.new("Rock"); mat.use_nodes = True   # still accepted in 5.3 [B53]
nt = mat.node_tree; n = nt.nodes; l = nt.links
bsdf = n["Principled BSDF"]
tc = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping")
no = n.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 6; no.inputs["Detail"].default_value = 8
cr = n.new("ShaderNodeValToRGB"); cr.color_ramp.elements[0].color = (.07,.06,.05,1); cr.color_ramp.elements[1].color = (.35,.32,.28,1)
bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = .25
l.new(tc.outputs["Object"], mp.inputs["Vector"]); l.new(mp.outputs["Vector"], no.inputs["Vector"])
l.new(no.outputs["Fac"], cr.inputs["Fac"]); l.new(cr.outputs["Color"], bsdf.inputs["Base Color"])
l.new(no.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
bsdf.inputs["Roughness"].default_value = 0.8
```
Principled inputs in 4.x: `Base Color, Metallic, Roughness, IOR, Alpha, Normal, Coat Weight, Sheen Weight, Subsurface Weight, Transmission Weight, Emission Color, Emission Strength, Specular IOR Level` (3.x names `Specular`, `Clearcoat`, `Emission` are gone).

## 2. Geometry Nodes scattering, terrain, water, trees
Scatter backbone: `Distribute Points on Faces` (Poisson Disk for even spacing, Random for grass; density driven by an attribute/slope mask) -> `Instance on Points` (Instance = `Collection Info` with "Separate Children" + "Reset Children", Pick Instance = True, Rotation = align to normal via `Align Rotation to Vector` + random Z, Scale = random 0.7-1.3) -> optionally `Realize Instances`. Masks: slope = `Normal.Z` compare; height = `Position.Z`; paths = painted vertex group / attribute; exclusion = `Geometry Proximity` distance to paths/buildings.
Variety kit: build 6-10 grass clumps / 4-8 rock variants / 3-5 tree variants once; scatter from collections. Layer scatters: big rocks -> small stones -> pebbles -> grass -> flowers/leaf litter (scale ratio ~10:1 per layer). Per-instance color variation: `Random Value` -> store attribute -> read via `Attribute`/Instancer node in the shader (for baking only; not exported).
Web budget reality: export scatter as real instances -> glTF `EXT_mesh_gpu_instancing` (exporter option `export_gpu_instances=True`, requires linked-duplicate/instanced objects, [K]) or just export one clump mesh and place with InstancedMesh in R3F (better: placement from game code/seeded RNG). Realized scatter of 1M blades is not viable; export a few "patch" tiles (e.g. 4x4 m, 8 variants) with <=5k tris each, alpha-clipped cards for grass (alpha-test, not blend).
Apply a GN modifier headlessly (needs context override in background):
```python
with bpy.context.temp_override(object=obj, active_object=obj):
    bpy.ops.object.modifier_apply(modifier="GeometryNodes")
```
or use `obj.evaluated_get(bpy.context.evaluated_depsgraph_get())` + `bpy.data.meshes.new_from_object(...)` (no ops, more robust) [K].
Build node groups from code: `ng = bpy.data.node_groups.new("Scatter","GeometryNodeTree"); ng.interface.new_socket("Geometry", in_out='INPUT', socket_type='NodeSocketGeometry')` (4.x `interface` API; 3.x `ng.inputs.new` is removed) [K]. Node idnames: `GeometryNodeDistributePointsOnFaces`, `GeometryNodeInstanceOnPoints`, `GeometryNodeRealizeInstances`, `GeometryNodeCollectionInfo`, `GeometryNodeSetPosition`, `ShaderNodeTexNoise`. Modifier: `m = obj.modifiers.new("GN","NODES"); m.node_group = ng`. Docs: Geometry Nodes manual [V].
Terrain without add-ons (safest headless):
- Subdivided grid (e.g. 256x256 verts) + GN `Set Position` offset Z by stacked noise: `Noise(scale 0.01, detail 0) * 40 + Noise(0.05) * 8 + Noise(0.3)*1`; ridged = `abs(noise*2-1)` inverted; plateau/terrace via `Map Range` stepped/Floor mix; flatten near the play area with a radial mask.
- Fake erosion: domain-warp the position with another noise before sampling, plus a slope-based gully mask; or numpy thermal-erosion on a heightmap (a few hundred iterations) then displace the grid; or bake a hand-made heightmap and use it as a three.js heightmap instead of mesh export (best for web: height texture + splat map).
- ANT Landscape (`bpy.ops.mesh.landscape_add`) and Sapling Tree Gen (`bpy.ops.curve.tree_add`) are NOT available in `--factory-startup` on 5.3 (enabled add-ons: cycles, io_*, pose_library only) [B53]. Do not use them. (`hasattr(bpy.ops.mesh, "landscape_add")` is always True because `bpy.ops` is lazy; test with `.poll()` inside try/except.) otherwise write trees with GN (trunk curve `Curve to Mesh` with `Spline Parameter` radius taper + recursive branching via `Instance on Points` on curve points, leaf cards instanced on branch tips) or download CC0 trees (project rule).
Trees for web: trunk+branches 2-6k tris, foliage as alpha-clipped cards (clusters of 20-60 quads, normals averaged/pointing outward from crown center for soft lighting) with a baked leaf atlas; LOD billboard at distance.
Water: don't export Blender ocean. Export a flat plane + vertex-colored depth (shore foam mask) and shade in-engine (normal scroll, fresnel, depth fade). In Blender only for look-dev: Principled with Transmission 1, Roughness 0, IOR 1.33, Volume Absorption (0.1,0.4,0.5), Wave/Noise bump.
Realistic variation by modifier: `Displace` with Clouds texture for rock silhouettes, `Bevel` (0.005-0.02 m, 2-3 segments, harden normals/angle limit 30 deg), `Subdivision` before decimate, `Weighted Normal`, slight random per-object scale/rotation (+-5%) and non-uniform scale on rocks.

## 3. Lighting, sky, color management
- World: Sky Texture node `ShaderNodeTexSky`. On 5.3 `sky_type` is `'MULTIPLE_SCATTERING'` (default, the successor of Nishita), `'SINGLE_SCATTERING'`, `'PREETHAM'` or `'HOSEK_WILKIE'`; `'NISHITA'` raises an error [B53]. (On 4.x use `'NISHITA'` and `dust_density`.) 5.3 params: `sun_elevation` (radians), `sun_rotation`, `altitude` (0 m), `air_density` 1, `aerosol_density` (haze; replaces `dust_density`), `ozone_density` 1, `ground_albedo`, `sun_disc`, `sun_size` ~0.0093 rad (0.53 deg real), `sun_intensity` 1; `turbidity` only for Preetham/Hosek-Wilkie [B53]. Time of day: golden hour = elevation 3-12 deg, noon 55-70 deg, blue hour = -3 to 0 deg.
- Sun lamp (if separate): strength ~3-5 W/m2 with Standard/AgX at noon (Nishita-matched = use sun disc in sky); color temp noon ~5500-6500 K, golden ~3500-4500 K; angle 0.5 deg for crisp shadows (larger = soft).
- HDRI: Poly Haven CC0 (polyhaven.com/hdris) 1k-2k enough for look-dev; Environment Texture node -> Background strength 0.5-1. Real HDRI gives better reflections on glossy props; Nishita is better for controllable time of day.
- Color management: `scene.view_settings.view_transform = 'AgX'` (default since 4.0; 'Filmic' still available; 'Khronos PBR Neutral' added in 4.2 (AgX, Filmic, Standard and Khronos PBR Neutral all assign fine on 5.3 [B53]) and is the closest to what three.js `NeutralToneMapping` shows) ; `look` e.g. 'AgX - Punchy' (name form varies by version [?]); `exposure` 0 +- 1; `scene.display_settings.display_device='sRGB'`. Match the game: preview with the same tone mapping the engine uses, or bake with 'Standard' and let the engine do the tone mapping. Baked maps are unaffected by view transform (bake is scene-linear; only the final render is).
- Atmosphere: a Volume Scatter on a **bounded box object** (cube scaled over the scene, material with only a Volume Scatter, density 0.0015-0.004, anisotropy 0.3-0.65) for god-rays/haze. Do NOT put it in the World output: the world volume extends to infinity, so rays to the sky are fully extinguished and the whole Cycles frame renders black [B53, verified]. Volumes cost ~2x render time; set `scene.cycles.volume_step_rate` 3-4 and `volume_bounces` 1 for previews, or just fake distance haze in the engine fog (cheaper, matches web). Camera DOF (`cam.data.dof.use_dof=True; focus_distance; aperture_fstop 2.8-5.6`) matters for beauty renders/screenshots, not for exported assets.
- Realism lighting rules: key (sun) + large soft sky fill + bounce; warm key vs cool shadow; no pure black shadows (world strength never 0); add subtle AO/contact shadow; check at 3 times of day.
- Preview render headless: `scene.render.engine='CYCLES'; scene.cycles.samples=64; scene.cycles.use_denoising=True; scene.cycles.device='CPU'` (avoid GPU assumptions); EEVEE in 5.x: `'BLENDER_EEVEE'` (`'BLENDER_EEVEE_NEXT'` raises an error on 5.3 [B53]); in 4.2-4.5: `'BLENDER_EEVEE_NEXT'`; 4.1 and older `'BLENDER_EEVEE'` (legacy) [V]. Robust: try `sc.render.engine = name` in a try/except; `RenderSettings.bl_rna...enum_items` is static and lists only `BLENDER_EEVEE` (no Cycles), so do not use it. EEVEE under `--background` needs a GPU/GL context and often fails on CI; use Cycles for renders.

## 4. Realism principles (checklist for agents)
- Scale: model in meters (unit scale 1.0). Door 2.0-2.1 m, step 0.17-0.18 m, curb 0.15 m, sidewalk slab 1.2-1.5 m, lane 3.0-3.7 m, car 4.5 m, tree 8-25 m, grass blade 0.05-0.3 m, rock 0.2-3 m. Wrong scale ruins bump/texel density; keep ~512-1024 px/m for hero props, 128-256 px/m for ground.
- Imperfection: nothing is straight or uniform: +-1-3 deg rotation jitter, uneven gaps, slightly different panel colors, stains below edges/vents, chipped corners, patched asphalt, cracks (Voronoi edge distance), leaf litter and dirt accumulating at bases/corners.
- Bevel everything visible: radius 1-3 mm on hard-surface = highlights catching light (the cheapest realism trick); on baked low-poly use bevel in the high-poly then bake the normal.
- Asymmetry and clustering: use clumped (Poisson with density noise) not uniform scatter; 3-5-7 grouping; odd numbers.
- Reference-driven: pull 3-5 photos per asset, sample color/roughness from them, check silhouette first, then value structure, then detail. Blender Studio and Poly Haven photos are good libraries.
- Composition/grade: leading lines, depth layering (foreground/mid/back with haze), rule-of-thirds; grade in compositing or engine: slight S-curve, warm highlights/cool shadows, vignette; avoid oversaturation (real foliage saturation is low, 0.3-0.5).
- Silhouette, value, then color: squint test; cheap-looking = uniform value + too-sharp edges + repeating tiles.

## 5. Bake to glTF pipeline
### UV and bake setup
```python
import bpy
bpy.ops.object.mode_set(mode='OBJECT')
# low-poly target: unwrap
bpy.context.view_layer.objects.active = low; low.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.003)   # radians in 4.x; use mark seams + unwrap for organics
bpy.ops.object.mode_set(mode='OBJECT')
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.device = 'CPU'
img = bpy.data.images.new("rock_bc", 2048, 2048)               # alpha=False for opaque maps
node = mat.node_tree.nodes.new("ShaderNodeTexImage"); node.image = img
mat.node_tree.nodes.active = node                              # bake writes to the ACTIVE image node
b = sc.render.bake; b.margin = 16; b.margin_type = 'EXTEND'
b.use_selected_to_active = True; b.cage_extrusion = 0.02; b.max_ray_distance = 0.0  # high->low: select high, then low active
b.use_pass_direct = b.use_pass_indirect = False
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})     # base color; bpy.ops.object.bake needs object mode, active=target
```
Other passes: `type='NORMAL'` with `b.normal_space='TANGENT'` (set image `colorspace_settings.name='Non-Color'`); `type='ROUGHNESS'`; `type='AO'`; for any grayscale (metallic, masks) route it into a temporary Emission and bake `type='EMIT'`. Then `img.filepath_raw=...; img.file_format='PNG'; img.save()`. Normal bake without a high poly captures the material's bump/displacement too. [V general workflow; K for property names, test once]
Gotchas: bake image node must be selected/active in *each* material slot; missing UVs => black; set margin >= 8 px at 1k+ to avoid seams; sRGB color maps vs Non-Color data maps; use 16-bit not needed; Cycles bake ignores EEVEE-only features; denoise off for bakes (`sc.cycles.use_denoising=False`), 16-64 samples enough for AO/diffuse.

### Texture budget and atlas
- Per hero asset: one 1024-2048 texture set; props share an atlas/trim sheet (one material => one draw call). Total materials in a scene drive draw calls: merge by material, pack many props into one 2k-4k atlas (`bpy.ops.object.join()` after UV pack).
- Ship as WebP (exporter `export_image_format='WEBP'`, 4.2+ [V partial]) or KTX2 via gltf-transform (best GPU memory). Normal maps: PNG/KTX2-UASTC, not lossy JPEG.
- Pack ORM: glTF reads occlusion from R, roughness from G, metallic from B of the metallicRoughness map (occlusion can be separate). Build in Blender with `Separate Color` -> G->Roughness, B->Metallic; occlusion via the exporter's custom group "glTF Material Output"/"glTF Settings" (name changed across versions [?]), or repack with gltf-transform / sharp after export.
### What survives glTF export
Only Principled BSDF fed by Image Textures (optionally Normal Map node, Separate Color for ORM, Mix/Multiply only for base color x vertex color/factor), plus Emission, Alpha (blend modes: `mat.blend_method` is deprecated since 4.2 -> set `mat.surface_render_method` = 'DITHERED'/'BLENDED'; exporter alpha mode comes from the Alpha connection and `use_backface_culling`), Clearcoat/Transmission/IOR/Sheen/Volume via KHR extensions, `KHR_materials_emissive_strength`. NOT supported: procedural textures, ColorRamp, math, bump nodes, displacement, SSS (except volume), mix shader, AO node, geometry nodes modifiers unless applied (`export_apply=True`). Vertex color: `COLOR_0` exported if present and 'Color Attribute' node used.
### Export call (4.2-5.x) [B53: export_apply, export_yup, export_tangents, export_image_format, export_gpu_instances, export_draco_mesh_compression_enable and use_selection exist; verify the rest via `bpy.ops.export_scene.gltf.get_rna_type().properties.keys()`]
```python
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True,
    export_yup=True, export_texcoords=True, export_normals=True, export_tangents=False,
    export_materials='EXPORT', export_image_format='AUTO',  # 'WEBP' optional
    export_cameras=False, export_lights=False, export_animations=False,
    export_draco_mesh_compression_enable=False)  # prefer meshopt via gltf-transform
```
Do NOT enable Draco AND meshopt; project standard: `npx -y @gltf-transform/cli@4.5.1 optimize in.glb out.glb --compress meshopt --texture-compress webp` (+ `--flatten false --palette false --prune-attributes false` if node/material names or UVs matter) [V: gltf-transform.dev/cli]. Use `--texture-size 2048`. Keep sensible node names; `weld`, `simplify` are in gltf-transform too.
### LOD / decimate
Decimate modifier ('COLLAPSE', ratio 0.5/0.25/0.1; `use_collapse_triangulate=True`; for baked normals bake AFTER choosing LOD0 and reuse maps on LODs) [K]. Name `Asset_LOD0/1/2`; swap in engine. Triangle targets: hero prop 2-8k, rock 300-1.5k, tree 3-8k + cards, ground tile 2-8k.
### Instancing
Linked duplicates (`bpy.data.objects.new(name, same_mesh)`) share mesh data -> exporter dedups; with `export_gpu_instances=True` emits `EXT_mesh_gpu_instancing` (three.js GLTFLoader supports; R3F `<Instances>` is the more controllable alternative) [K]. Ensure shared materials (same material = same draw call).
### Gotchas (4.x/5.x vs 3.x)
- `bpy.ops` need context in background: no 3D view/area; use `bpy.context.temp_override(...)`; the old `bpy.ops.x(override_dict, ...)` first-argument style was removed in 4.0 [V-ish]. Prefer data API over ops where possible (`bpy.data.meshes.new`, `bmesh`).
- bmesh on 5.3 [B53]: `bm.loops.layers.uv.verify()` names the layer `Float2`, not `UVMap`, so a shader `UV Map` node set to "UVMap" finds nothing (cards sample UV 0,0 and render black/transparent): use `bm.loops.layers.uv.new("UVMap")` once and `layers.uv["UVMap"]` afterwards (calling `.new` per face creates thousands of layers and hangs). `bm.loops.layers.color` is a BYTE_COLOR layer (clamped to 0-1, sRGB-quantized): use `layers.float_color` for tints and linear colors. `ShaderNodeTexVoronoi` dimension prop is `voronoi_dimensions` (not `voronoi_dimensionality`). `Material.use_nodes = True` works but emits `DeprecationWarning: 'Material.use_nodes' is expected to be removed in Blender 6.0`; new materials/worlds already have node trees.
- EEVEE id: 4.2-4.5 `BLENDER_EEVEE_NEXT`, 5.0+ `BLENDER_EEVEE`; 5.0 also renamed render passes ('DiffCol'->'Diffuse Color', 'Z'->'Depth') and moved/removed `gtao_*` props [V: developer.blender.org 4.2/5.0 python_api notes].
- Removed in 4.x: `mat.blend_method`/`shadow_method` (deprecated in 4.2; the attribute still exists on 5.3, default HASHED; set `surface_render_method` instead [B53]), `ng.inputs/outputs` (4.0, use `interface`), Principled 3.x socket names, `mesh.calc_normals()` (no-op/removed 4.0), `mesh.use_auto_smooth` (4.1 removed; smooth by angle is a modifier / `bpy.ops.object.shade_smooth_by_angle` / mesh `set_sharp_from_angle`), `Musgrave` node folded into Noise (4.1; `ShaderNodeTexMusgrave` is gone; use `ShaderNodeTexNoise.noise_type` = `MULTIFRACTAL`, `RIDGED_MULTIFRACTAL`, `HYBRID_MULTIFRACTAL`, `FBM` or `HETERO_TERRAIN` [B53]), Cycles `sc.cycles.feature_set` unchanged. `Material.use_nodes = True` still works on 5.3 [B53]. Unit tests: print `bpy.app.version_string` and probe attributes with `hasattr` before use.
- Flat color after export = procedural not baked; black = wrong colorspace/missing UV; stretched = non-uniform object scale (apply with `bpy.ops.object.transform_apply(scale=True)`); flipped normals/dark faces = negative scale or recalc normals; huge file = 4k PNG/unmerged materials.
- Always `--python-exit-code 1`; wrap in try/except that prints and `sys.exit(1)`; save a .blend alongside for debugging (`bpy.ops.wm.save_as_mainfile(filepath=...)`).
- Headless Cycles needs no GPU; set `bpy.context.preferences.addons['cycles'].preferences.compute_device_type` only when a GPU exists. Limit threads with `sc.render.threads_mode='FIXED'; sc.render.threads=4` on shared machines.

## 6. Tutorials and docs (all URLs HTTP-checked to resolve unless noted)
Docs
1. Blender Manual, Cycles Baking: https://docs.blender.org/manual/en/latest/render/cycles/baking.html : bake types, margins, selected-to-active, cage.
2. Blender Manual, glTF 2.0 exporter (4.2 LTS): https://docs.blender.org/manual/en/4.2/addons/import_export/scene_gltf2.html : exact supported material node layouts and export options.
3. Blender Manual, Sky Texture: https://docs.blender.org/manual/en/latest/render/shader_nodes/textures/sky.html : Nishita parameters.
4. Blender Manual, Color Management: https://docs.blender.org/manual/en/latest/render/color_management/index.html : AgX/Filmic/Standard, looks, exposure.
5. Blender Manual, Geometry Nodes: https://docs.blender.org/manual/en/latest/modeling/geometry_nodes/index.html : node reference (Distribute Points, Instance on Points, Sample nodes).
6. Blender 5.0 Python API release notes: https://developer.blender.org/docs/release_notes/5.0/python_api/ (and 4.2: https://developer.blender.org/docs/release_notes/4.2/python_api/) : breaking changes (EEVEE id, passes).
7. glTF-Transform CLI: https://gltf-transform.dev/cli : optimize/meshopt/WebP/KTX2/simplify/instance commands.
8. Physically Based database: https://physicallybased.info/ : measured albedo/IOR values.
9. Poly Haven HDRIs (CC0): https://polyhaven.com/hdris : sky/lighting references and look-dev.
Written guides
10. "The one true guide to baking materials in Blender": https://graphics-programming.org/blog/blender-baking : pass-by-pass bake workflow for games.
11. glTF workflow with Blender (Braincoke, 2020, old but useful): https://braincoke.fr/blog/2020/04/gl-tf-workflow-with-blender/ : procedural-to-glTF baking, ORM packing.
12. Bevelfish, Create Realistic Environment in Blender: https://www.bevelfish.com/blog/create-realistic-environment-in-blender : asset-kit + GN scatter with slope/path masks.
Video
13. Master Procedural Grass Land Generator, Blender 4.2: https://www.youtube.com/watch?v=lbv-qpubGFk : reusable GN scatter node group with variation.
14. Geometry Nodes Terrain: https://www.youtube.com/watch?v=d4k9-KF6GkI : noise-displaced terrain with Poly Haven textures.
15. How to Scatter Objects with Geometry Nodes: https://www.youtube.com/watch?v=QCSMakaHiJ0 : rocks/grass scatter basics.
16. Procedural Stone Material: https://www.youtube.com/watch?v=YKRK82JeBo8 ; Realistic Procedural Concrete: https://www.youtube.com/watch?v=47wL_cWWmzI ; Procedural Sand: https://www.youtube.com/watch?v=cbpaM1iKdyM : layered-noise material recipes (author not confirmed; titles from search).
17. Blender Guru, "Blender Texturing for Beginners: Creating Realistic Environments" (grungy brick wall; PBR, UVs, bump vs displacement): search title on https://www.youtube.com/@blenderguru (listing seen at classcentral.com, direct video URL not verified).
18. Erindale (procedural shader fundamentals, randomness/tiling, fabric): https://www.youtube.com/c/Erindale : advanced node-based material thinking.
19. Ian Hubert Lazy Tutorials: https://www.youtube.com/@IanHubert2/videos : fast, forgiving environment/city/compositing tricks (cheap realism via photo projection).
20. Ryan King Art procedural material packs / tutorials: https://ryankingart.gumroad.com/ : well-structured node-group materials as reference (Cycles-oriented).
Not verified / not found this session: Blender Studio training catalogue (https://studio.blender.org/training/ resolves; no specific course vetted), Poliigon/Polygon Runway, CG Cookie, Ducky 3D, Default Cube, Grant Abbitt, Josh Gambrell, Blender Secrets.
