# Cat benchmark: skill and toolkit gaps

Run 2026-12-04, Blender 5.3. Two downloads (both CC-BY 4.0): a static realistic
tabby ("Curious Cat 3d model free", iRahulRajput, 214k tris) and a rigged
hairless Sphynx ("Sphynx Cat - Rigged & Animated", Animal Animator, 43k tris,
108 bones, 12 actions). `optimize_to_budget` handled the static one unchanged;
the rigged one needed a hand-written path (`build.py`, `ship_skinned`), which
worked after one real root-cause fix (gap 5).

## What worked (so the skill can say it)

- Skinned reduction that keeps the rig: per material group, `Decimate`
  (collapse) moved to index 0 of the stack and applied with the Armature
  modifier and vertex groups still on the mesh; weights are interpolated,
  limited to 4 joints and renormalized; the armature and every action stay;
  `bake_pipeline.bake_high_to_low` from the ORIGINAL mesh at REST pose;
  `export_pipeline.export_glb([armature, *meshes])` writes skins and all 12
  animations, and `gltf-transform optimize` (meshopt + webp) keeps them
  (checked in the GLB JSON: 3 skins x 108 joints, 12 animations).
- Pose check: evaluate the deformed meshes at an action frame into plain
  static meshes and compare silhouettes (`pose_check`). Original vs reduced,
  rest and three action frames: IoU 0.982 to 0.992 in every pose including
  rest, and the farthest reduced vertex from the original surface is 1.1 to
  1.3 percent of the body diagonal, so posing adds no error. Caveat: these
  numbers were also green (0.95, 1.5 percent) while the surface was shredded
  (gap 5), so ALSO look at a close-up render.

## Gaps (exact text, proposed fix)

1. **`optimize_to_budget` refuses every skinned mesh.** Exact:
   `ValueError: 'Object_115' is skinned: optimizing rigged meshes is out of scope, optimize the static mesh and rig afterwards`.
   For a downloaded rigged animal there is no static mesh to rig afterwards, and
   rigging a 12-clip cat again is the expensive part. Fix: add
   `optimize_skinned(arm, meshes, groups=...)` using the recipe in `build.py`
   (`decimate_keep_weights`, `clean_weights`, rest-pose bake, `pose_check`), or
   at least document the recipe in `blender-optimize/SKILL.md` instead of
   "optimize the static mesh, then rig".
2. **`kitbash.normalize` is armature-blind.** It does `o.data.transform(...)`
   on mesh data only, so a skinned mesh detaches from its armature (its own
   docstring: "shortcut: armatures/skinned meshes are not handled"). Working
   recipe: scale the ARMATURE object (bone data and animation location keys stay
   valid), move it so the evaluated mesh bbox sits on z=0 (`common.load_skinned`).
   Fix: give `normalize` an armature branch that does this.
3. **`normalize` only turns in quarter turns** (`long_axis` is X, Y or Z).
   The static cat was posed diagonally: bbox 0.59 x 0.75 x 0.43 m for a 0.75 m
   cat, and QA passed anyway (`qa_glb --long-axis any`). The task text says
   `--long-axis any`, but `normalize` and the optimize CLI reject it
   (`long_axis must be X, Y or Z`; the CLI `choices=("X", "Y", "Z")`). Fix:
   accept "any" and add a PCA yaw alignment to the body axis
   (`common.align_yaw`), with the head end picked by height.
4. **Normalizing to `length_m` before turning changes the length.** After the
   quarter-turn logic the longest extent can still change if a later rotation is
   applied (it did: 0.75 became 0.78 m). Fix: rescale after the last rotation.
5. **The glTF importer leaves seam-split vertices, and Decimate shreds them.**
   (Biggest finding; cost three renders to find.) Every UV seam and hard edge
   comes in as separate vertices (source body: 19,596 verts for 18,246 tris), so
   the mesh is a pile of disconnected shells and Decimate COLLAPSE cannot
   collapse across shell borders. Result: spiky shards over the whole body and
   jagged ears, with a silhouette IoU of 0.95 and a vertex gap of 1.5 percent,
   so neither metric caught it, and QA passed. It was not the normal map
   (removed: same shards), not shading (all smooth: same), not the weights
   (diag2: sums 1.0, max 4 influences, 0 mm rest displacement), not
   gltf-transform (the raw GLB shows it too). Fix that worked:
   `bmesh.ops.remove_doubles(dist=1e-6)` before Decimate (`weld_seam_splits`);
   the deform layer survives; IoU rose to 0.98 to 0.99 in every pose and the
   shards are gone. Fix for the toolkit: `kitbash.import_asset` (or
   `optimize_model._prepare`) should weld by distance, and `reduce_mesh` should
   assert `len(verts) / len(tris)` is below ~1.3 before collapsing. Also add
   a close-up render of the reduced mesh to the optimizer's measure step: the
   three orthographic silhouettes cannot see surface shards.
   Related, `Decimate` COLLAPSE has no UV delimit (the `delimit` set is planar
   only), so UV seams cannot be protected; interpolated source UVs
   (`uv_overlap` 0.011) smeared dark slivers in the bake, and
   `auto_uv(angle_limit=1.15)` gave many small islands. After the weld, a fresh
   `auto_uv(angle_limit=1.5, island_margin=0.004)` baked cleanly (ray miss
   0.3 percent).
6. **`ref_match.render_silhouette` links the objects into a throwaway scene**,
   so an armature-deformed mesh is drawn undeformed (the armature object is
   not in that scene). The pose check had to bake each pose into static meshes
   first (`bake_pose`). Fix: document it, or have `render_silhouette` evaluate
   in the source scene.
7. **`optimize_model._silhouette_iou`, the renders and `appearance.report`
   assume static meshes**; there is no posed-frame comparison for animated
   assets. Fix: ship the `pose_check` helper next to them.
8. **`qa_glb.mjs` does not look at rigs.** It passed the skinned GLB without
   checking joints per vertex, unweighted vertices, bone count against a mobile
   limit, clip count or that the skin joints survived (I read the GLB JSON
   myself: `glb_summary`). Fix: add `skins`, `joints`, `maxInfluences`,
   `unweightedVertices`, `animations` to the report and a `--max-joints` flag.
9. **Three meshes make three skins and three draw calls.** The exporter writes
   one skin per skinned mesh (all with the same 108 joints), so the cat costs
   3 draws and `gltf-transform join` cannot merge them with different
   materials. Fix: bake body, eyes and mouth into one atlas (one material, one
   draw) as the optimizer does for static parts; I did not, because the eye
   cornea is glass and the mouth parts have overlapping UVs.
10. **Fur, whiskers and eyes on the static cat.** Voxel/auto kept the
    silhouette (IoU 0.99) and the baked stripes, but whiskers (hair-thin
    geometry) vanish, the cornea highlight flattens and the eye is a baked
    texture. Fix: re-add whiskers as 4 alpha-card or tube strips after
    optimizing (a `parts.whiskers()` helper), keep the eye as a separate small
    mesh.
11. **`decide.py` ranks poorly for animals and cannot filter rigged models.**
    `decide.py "cat"` returned a concrete statue, "Tabby Cat Boykisser" and
    "Bee Swarm Simulator Tabby Bee"; `"domestic cat"` returned a 594-tri
    low-poly. The two good models (and the only rigged realistic one) came
    from ~10 manual `search_keyed` queries plus reading thumbnails. Fix:
    expose Sketchfab's `animated=true` / `rigged` facet, a `--min-tris` floor
    to drop low-poly, and print the thumbnail URL for every hit (it already
    does for the top one).
12. **Importer leaves an 80-tri `Icosphere` bone shape** that pollutes the bbox
    (`BBOX (1.902, 2.0, 2.0)` for a 0.65 m cat) and the render framing. Fix:
    `kitbash.import_asset` should drop `custom_shape` helper meshes with no
    vertex groups when an armature came in.
13. **Bake warning on skinned bake**: `Warning: Active object is not a selected
    mesh` printed once during the eye bake (the bake still produced a map).
    Likely the armature stays active. Fix: `bake_high_to_low` should select
    low and highs explicitly with a `temp_override`.
14. **Animation export depends on actions surviving.** To bake at rest the
    action must be unassigned and `pose_position='REST'`; I set `use_fake_user`
    on every action first, otherwise unassigned actions are not exported. Fix:
    note this in `blender-character-rigging`/`blender-bake-export`.
15. **Realistic short-haired tabby with a rig does not exist for free** among
    the searched sources (Sketchfab, Poly Pizza; rigged cats found were
    cartoon, Roblox, Minecraft, low-poly or hairless). The repo already owns
    Quaternius's rigged low-poly cat (`docs/asset-inventory.md`, "An Animated
    Cat" is spare). Honest answer: the realistic tabby is static; to animate
    it you must rig it (auto-weights from the Sphynx skeleton via a Data
    Transfer or Rigify) and no skill covers that.
