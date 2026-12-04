---
name: blender-organic-natural
description: Use when generating rocks, ground, trails, ferns, grass, shrubs, sky and golden-hour light for realistic natural scenes in headless Blender 5.3 (art/lib/blender/organic.py generators with tests).
---

# Organic natural scenery generators (Blender 5.3, headless)

Library: `art/lib/blender/organic.py` (modules `organic_rock`, `organic_ground`, `organic_foliage`, `organic_sky`, `organic_nodes`). Self-test: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/lib/blender/test_organic.py` (exit 1 on failure). Pair with `blender-scenery` (material values, bake and glTF export).

```python
import sys; sys.path.insert(0, "art/lib/blender")
from organic import make_rock, make_ground_patch, make_foliage, sky_and_light, configure_preview, tri_count
```

## Workflow: scanned PBR first, procedural for variation (read this first)

Procedural-only rocks and ground plateau at about 4/10 against photos: the fine surface (lichen, grain, cracks, real pebbles, real leaves) must come from scanned data. Rule: **for natural surfaces, download a CC0 scanned PBR set, map it triplanar, and layer procedural macro variation on top.**

1. Download (keyless, CC0): `python3 -I art/lib/blender/acquire.py fetch polyhaven:lichen_rock /tmp/acquire/lichen_rock 2k` (also `mossy_rock`, `forest_floor`, `leaves_forest_ground`, `stony_dirt_path`; scanned models: `polyhaven:rock_09 ... 1k`). Search with `acquire.search(q, kinds=("textures",))`.
2. The generators auto-detect sets under `/tmp/acquire` (override: `ORGANIC_SCAN_DIR`); without them they fall back to procedural color, so tests never need the network.
3. `organic_scan.scan_inputs` samples diff/rough/disp with BOX projection (no UV stretch on rocks), two offset samples blended by a noise mask (tile break), and feeds height to a Bump node (tangent normal maps are wrong under box projection). `grade()` does HSV grading with per-object hue/value jitter.
4. Procedural layers on top: macro value drift, moss on upward normals, crevice AO, edge wear, wet darkening only as smooth low-frequency puddles.
5. `make_rock(seed, size, kind, source="scan:rock_09")` kitbashes a scanned model (rescaled to `size_m`) instead of the fractured procedural silhouette.

Scan albedo is often very dark or hue-shifted (the lichen rock is reddish-brown, the dirt path nearly black): grade it (`tint`) toward the linear albedo ranges in `blender-scenery` and a neutral-warm look. Judge side by side with a photo.

## API

| Call | Returns | Notes |
|---|---|---|
| `make_rock(seed, size_m, kind)` e.g. `make_rock(7, 1.4, "granite")` | Object, base at z=0, meters | kinds `granite`, `slab`, `cobble`, `mossy`; 5-15k tris; UV `UVMap` (box); procedural material in object coords |
| `make_ground_patch(seed, size_m, kind, path=True, path_width=1.5)` e.g. `make_ground_patch(4, 12.0, "forest_floor")` | ground Object, centered, children `_leaves _pebbles _twigs _grass _apron`; `ob["trail_polyline"]` = flat x,y list | kinds `forest_floor`, `leaf_litter`, `grass`, `dirt`; size 4-20 m (130x130 grid cap); `mask` attribute (R path, G wet, B grass, A litter) drives the material |
| `make_foliage(seed, kind, lowpoly=False)` e.g. `make_foliage(3, "fern")` | Object at origin | kinds `leaf_cluster`, `fern`, `grass_tuft`, `shrub`; hi 1.4-13k tris, `lowpoly=True` <= 1.5k (geometry only, no alpha texture) |
| `sky_and_light(scene, hour, haze, azimuth_deg, focus, box_center, box_size, canopy_gap)` e.g. `sky_and_light(sc, 17.3, 0.002, focus=Vector((0,2,0)), canopy_gap=2.5)` | dict of objects | Multiple Scattering sky, matched sun, AgX exposure by hour, bounded haze box (skipped if haze=0), invisible canopy plane whose gap casts a sunbeam |
| `configure_preview(scene, Path(out), (640,360), 32, threads=3)` | None | Cycles CPU, OIDN, bounded bounces |

Place children by ray-casting `scene.ray_cast(depsgraph, Vector((x,y,5)), Vector((0,0,-1)))`; sink rocks 5% of their height.

Ranges that look real: rock `size_m` 0.3-2.5 (cobbles 0.1-0.4), place groups of 3-5-7 of mixed kinds and sizes (one big, rest small), never rotate to identical angles; ground 6-20 m, `path_width` 1.0-2.2; fern scale 0.8-1.3 (fronds 0.5-0.8 m); haze 0.0015-0.004; golden hour = hour 16.5-18 (sun 3-23 deg), noon 12; `canopy_gap` 1.5-4 m; sun should come from behind-left of the camera for color (backlit scenes show only the sky-blue shade side of rocks).

## Make it look real (what photos have that CG lacks)

1. Silhouette first: rocks are cut by planes (flat facets and sharp edges) plus chip scars, never an inflated ellipsoid; check `sphericity < 0.93`.
2. Value variation at three scales (stain blotches, mottling, grain); never one noise. Roughness varies too.
3. Occlusion: darker, browner crevices (AO node) and dirt where objects meet the ground; sink rocks into soil, scatter litter and pebbles against their bases.
4. Color temperature: warm sunlit ochre against cool blue shade; a bright sky washes everything grey-blue, so keep the sky weak (Background strength about 0.4) and the sun the key light.
5. Bare trail is brown-ochre (linear 0.13-0.34 R, 0.07-0.2 G), never grey; edges worn, lipped, with grass fringe and faint boot lines; darker, wetter in hollows.
6. Asymmetry and scale variety: leaves 3.5-8 cm, pebbles 1-7 cm, twigs 12-50 cm, all different, clustered not on a grid.
7. Moss and lichen sit on upward faces and in clumps with noisy edges, not a clean cap.
8. Leaves are cupped, creased at the midrib and drooped, with a per-leaf tint (`tint` color attribute); flat quads read as cardboard.
9. Dielectric ground and rock need `Specular IOR Level` 0.04-0.12 (default 0.5 washes dark albedo to grey at grazing sun).
10. Depth: haze box + beam, DOF, a far tree layer; an empty horizon reads fake (generators add a 2 km apron so no black void shows below the sky horizon).

## Pitfalls hit on 5.3 (verified)

- `Sky Texture` sun azimuth: `sun_rotation` measured from +Y toward +X (probed with an equirectangular camera). The sun lamp direction is `(sin az cos e, cos az cos e, sin e)`; point a lamp with `dir.to_track_quat("Z","Y")`.
- With `sun_disc=False` the lamp is the only sun; with True you double the sun.
- World volumes black out the frame; use a bounded box (see `blender-scenery`).
- `bm.loops.layers.uv.verify()` names the layer `Float2`: create `UVMap` explicitly (done in `organic_nodes.box_uv`). Float tints need `bm.loops.layers.float_color` (corner domain; a shader `Attribute` node named `tint` reads it).
- `Mesh.shade_smooth()` and `Mesh.set_sharp_from_angle(angle=...)` replace auto smooth.
- Script run `blender ... --python x.py` without `--` then `sys.argv.index("--")` raises `ValueError: '--' is not in list`; always pass a trailing `--`.
- `bpy.ops` heavy calls are avoided: all geometry is bmesh. `bmesh.ops.bisect_plane(..., clear_outer=True)` leaves an open hole; close it with `bmesh.ops.edgeloop_fill` on `res["geom_cut"]` edges.
- `ShaderNodeBevel` on a displaced dense mesh is noisy: threshold the dot(bevel normal, normal) low (0.96 to 0.75) or edge wear covers everything and rocks turn pale.
- `ob.dimensions` is stale after editing `mesh.vertices` until `bpy.context.view_layer.update()`; `kitbash.normalize(real_size_m=...)` did not hit the requested longest side for Poly Haven rock scans, so `make_rock(source='scan:')` rescales the mesh itself.
- Sky seen by the camera is clamped (`sky_clamp`, Light Path Is Camera Ray) so gaps between trees do not blow out; lighting uses the unclamped sky.
- A generic `Material.diffuse_color` is ignored by Cycles; use nodes.
- `Look` enum has only `NONE` until the view transform is AgX; set `look` in a try/except (`TypeError` on unknown names).
- Cycles on the shared CPU with volumes: a 800x450 24-sample frame takes 3-6 minutes; preview at 480x270, 12-16 samples, `haze=0`.
- Ground building evaluates Python noise per vertex: 130x130 grid takes about 10 s; keep `size_m` under 20 m per patch and tile patches.

## Honest limits

Procedural silhouettes still lack real micro-geometry (the scan only fixes the surface); foliage has no alpha-textured card variant (the low-poly variants are silhouette geometry); litter leaves are procedural, not photographed; there are no trees (use `build_realistic_forest.py` or a CC0 download). Judge against a real photo before declaring a scene done.
