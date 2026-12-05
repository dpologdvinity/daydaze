# Skill and toolkit gaps found building the articulated desk lamp

Asset: "Anglepoise Lamp" by Evawarrive, CC-BY 4.0 (Sketchfab 3cb8bc24e7f34ab8be795909a2e65ec1). Built by
`build.py`, shipped by `ship.py`. Nothing here was changed in `art/lib/blender/` or `.agents/skills/`.

"Read" below means I read the code and did not run it; "ran" means I ran it.

## 1. Part hierarchy is not preserved by the documented path (biggest gap)

- Read: `optimize_model._prepare` ("Copy evaluated meshes to world space ... join into one object") bakes
  `matrix_world` into the vertices and joins everything, so `optimize_to_budget` on the six lamp parts would
  return one mesh with no pivots. `kitbash.normalize` also "flattens hierarchy" (empties deleted, meshes keep
  world position, origins all at 0). `blender-optimize` and `blender-bake-export` say nothing about articulated
  or multi-part props, so an agent following them loses the joints silently.
- I bypassed it: per-part `optimize_model.reduce_mesh(..., "collapse", ...)`, own materials, own parenting,
  `export_pipeline.export_glb`. That works but is hand code. Proposal: `optimize_to_budget(..., keep_parts=True)`
  (or `--keep-parts`) that reduces each object separately, shares one atlas only when textures exist, keeps
  object names, parent links and origins, and returns per-part triangle counts. Add a short "Articulated props"
  section to `blender-bake-export` (origin at the joint, chain parents with identity parent inverse, child
  location = child pivot - parent pivot, hinge about local X).
- Helper that was missing: "set origin to a world point without moving geometry" (`build._recenter`) and
  "parent chain keeping local TRS clean" (`build.build`, last block). Candidates for `kitbash.py`.

## 2. gltf-transform quantization rewrites node transforms (hurts posing)

- `export_pipeline.export_glb` runs `optimize ... --compress meshopt`, which adds `KHR_mesh_quantization`.
  Ran: in the output GLB, every mesh that sits on a node WITH children is moved to a new anonymous child node
  carrying `scale` (about 0.04-0.12) and a `translation`; a mesh on a LEAF node (the bulb) keeps its name but its
  own `translation` and `scale` are rewritten (`bulb`: translation [0.0003, 0.0076, 0.0639], scale 0.0445), so
  that leaf node's origin is no longer at its joint. Named joint nodes with children keep a clean translation
  and no scale, which is why posing works. Consequences: game code must pose by node NAME, not by `scene.children`
  index; leaf nodes cannot be rotated about their joint without compensation.
- Proposal: `export_glb(..., quantize=False)` (gltf-transform `optimize --quantize false`, or
  `--compress meshopt --quantize-position 16` plus `--no-join`) for articulated props, or always add an empty
  leaf-free pivot. Document in `blender-bake-export`: "check `nodes[].scale` on joint nodes".
- QA gap: `qa_glb.mjs` reports tris, draws, bbox but nothing about the node tree. Proposal: print
  `nodes: <n> named: [...]` and `--require-nodes a,b,c` / `--require-chain a>b>c` so a lost hierarchy fails QA.

## 3. Emissive materials: nothing in the optimizer or the skills

- Read: `grep -n "emission\|emit" optimize_model.py` finds nothing, and `blender-optimize` does not mention
  emission, while `blender-bake-export` says only "Emissive parts that are not on the atlas follow the same rule"
  as glass. An agent running the one-call optimizer on a lamp would bake the glow (or its absence) into the base
  color. I did not run it with a glowing model; treat this as an unverified risk.
- Ran: setting `Emission Color` and `Emission Strength` 4.0 on the Principled BSDF and exporting through
  `export_glb` gives `emissiveFactor [1, 0.8, 0.5]` plus `KHR_materials_emissive_strength {emissiveStrength: 4}`
  in the GLB JSON, and the extension survives the gltf-transform optimize step. The glTF exporter only writes the
  extension when the strength is above 1; at 1.0 or below it writes plain `emissiveFactor` with no extension.
- Proposal: `kitbash.set_emissive(mat, color, strength)` next to `set_clearcoat`, an `emissive_materials`
  option on `optimize_to_budget` (keep those materials as their own un-baked slot like glass, never bake them
  into base color), and a `qa_glb.mjs` line listing materials with `KHR_materials_emissive_strength`.

## 4. Thin metal parts and decimation (no guidance in the skills)

- Ran (`build.thin_test`, in `ship.json` under `thin_collapse_test`): collapsing the 6 mm lower-arm bar
  (`Arm1_A`, 128 tris, a hollow-looking box section) to 50% keeps 91% of its volume, to 25% (32 tris) keeps 53%.
  The importer-welded bar is a closed 128-tri shell; below about 64 tris it thins and pinches.
- Rule I used and the budget they need: do not decimate bars and rods at all. The three arm pieces cost
  128 + 128 + 28 = 284 tris, and the three hinge pins add 108. Spend the reduction on the dense parts
  (base 22,568 -> 1,800, shade 3,848 -> 1,400, bulb 760 -> 300; silhouette IoU 0.991, 0.976, 0.990).
  Proposal: `optimize_to_budget` option `protect_below_tris=300` (skip objects under N tris) once item 1 exists.
  The skill's "Plain collapse decimation of scans crumples at 8k" note has no equivalent for thin parts.
- `optimize_model._silhouette_iou` is a good gate for the dense parts but cannot see a thinned bar: the bar is a
  few pixels wide at its 384 px frame, so IoU stays above 0.98 while the bar loses half its volume. Use volume
  or minimum bbox cross-section per part as a second gate.

## 5. Smaller obstacles, exact text

- `AttributeError: 'str' object has no attribute 'type'` from `kitbash.report(objs)` after
  `objs = kitbash.normalize(objs, ...)`: `normalize` returns a dict (`{"no_uv": ..., "objects": ...}`), and
  `objs` is edited in place, so reassigning breaks. The docstring says it, the skill's "Library use" line
  `normalize(objs, ...)` does not show the return value. Proposal: one line in `blender-acquire`:
  "do not assign the result; it is a report dict".
- `render_rig.studio_render` produced a blank frame (floor and wall, no lamp): `_bounds` reads
  `o.bound_box`, which is stale after `mesh.transform()` (the pitfall `blender-acquire` already lists for
  `kitbash`). Fix: use `kitbash.world_bbox` in `render_rig._bounds`. My `render.py` works around it.
- The Cycles dark-room look needs a real light: an emissive mesh of strength 4 on a 9 cm bulb lights a floor
  almost not at all, so `render.py` adds a 40 W point light at the bulb (as the game would). `render_rig` has no
  dark-room preset; a `studio_render(mode="dark", lights_from_emissive=True)` would help every lamp or neon prop.
- Interior poking: the source shade's wall dipped under the bulb sphere after collapse, so the emissive bulb showed
  through the paint as a ring of bright dots (seen only in the dark and side renders, not in the wireframe or the
  QA numbers). Fix in `build.py`: shrink the bulb to 88% about its center. A "glowing part intersects its
  housing" check would catch this class (QA cannot).
- `qa_glb.mjs --json` prints the JSON line followed by `QA PASS`, so `json.loads(stdout)` fails
  (`json.decoder.JSONDecodeError: Extra data`). Parse the first line, or emit JSON only with `--json`.
- Authoring detail: Sketchfab download had no textures at all (one flat white material), so the bake step was
  not needed and not used. The brief's "does the bake bake the glow into the base color" cannot occur here; a
  textured emissive source (a lamp with an emission map) remains untested.
- `docs/agents/blender-benchmark.md` budget for the lamp is "8k, 4 materials"; this build uses 3.6k and 3.
