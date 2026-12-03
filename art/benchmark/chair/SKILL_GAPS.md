# Skill gaps found building the office chair

1. **decide.py returns irrelevant hits as "download".**
   `decide.py "office chair"` -> `download polyhaven:office_notepads (CC0, 666 tris)`;
   "swivel chair"/"task chair" -> `painted_wooden_chair_01`. It picks the first license-OK
   hit with no relevance check, so an agent could download a notepad.
   Fix: require the query's head noun in the asset id/name/tags, print the top 3 with names,
   and say "build" when none matches; SKILL.md: "read the hit's name before trusting it".

2. **blender-reference-matching assumes a clean ortho photo; none exists for common objects.**
   Commons office-chair photos are all perspective, cluttered backgrounds (`silhouette_mask` would
   merge desk/monitors). Skill gives no fallback. IoU was NOT measured (report.json: null).
   Fix: add a "no clean photo" path: calibrate from 2 known dimensions (seat width, overall
   height) in a perspective photo, compare with `compare_masks` on a hand-polygon mask, and
   state the expected IoU ceiling; or point to a source of clean product photos / blueprints.

3. **appearance.report signature is documented wrongly.** SKILL.md says
   `appearance.report(photo, render, mask_ref=None, mask_model=None)` and shows arrays;
   the function takes PATHS (`ref_png`, `render_png`), as does `write_report_png(path, ref_png,
   render_png, rep, ...)`. Passing arrays fails. Also `_auto_mask` on a cluttered photo is
   meaningless, so a manual `mask_ref` is mandatory in practice; skill should say so.
   Fix: correct the signatures in blender-reference-matching/SKILL.md.

4. **appearance verdict on a dark object is dominated by lighting, not material.**
   Verdict said TOO SHINY (hl_area inf), HIGHLIGHTS HOT 9.8x, CONTRASTY 2.4x, 14 L* bright
   against a photo shot in a dim room. The hints tell you to change light/exposure, but
   `lookdev.studio('product')` has no exposure/strength knob guidance for black materials.
   I did not iterate (time). Fix: document a recommended `strength`/`ambient` for black
   fabric/plastic, and a `verdict` mode that separates "lighting differs" from "material differs".

5. **Bake time at 2048 is unusable on the shared box.** `bake_high_to_low(..., 2048, ao_samples=48)`
   was killed by `timeout 900` in the ORM pass (load average ~11, 2 threads). 1024 / ao 24
   finished the whole bake in ~3 min. Skill budget table suggests "1k-2k atlas"; add expected
   times and "use 1024 while iterating".

6. **Review-tier render time is not in the skill for full scenes with a floor.** `fast_preview`
   quotes ~22-45 s for review; real chair at 960x1200 took 2-3 min per view under load. Add a
   "multiply by 4 under load / for portrait frames" line.

7. **No recipe for mesh/perforated back, upholstery stitching, or plastic.** blender-recipes has
   fabric/leather/metal but no plain molded plastic recipe, so I hand-built a Principled+noise
   bump. Mesh back is just a fabric weave (reads as dark flat panel). Fix: add `plastic.make_plastic_material`
   and a mesh/perforated-sheet recipe (alpha cutout or baked normal holes).

8. **No parametric hard-surface parts helpers.** hardsurface recipe only builds panels. Beams
   between two points, tapered star-base legs, caster wheels, cylinders were all written ad hoc
   (`beam`, `leg`, `cyl` in build.py). Fix: a shared `parts.py` (beam(p0,p1), tapered_beam, frustum).

9. **Low-poly strategy for bevelled hard-surface: bake pipeline needs a manual UV step.**
   `bake_high_to_low` raises unless the low has UVs, and the skill does not say how; I used
   `bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.003)` in edit mode inside a
   temp_override. Fix: add `bake_pipeline.auto_uv(low)` or document the call. Also the skill
   does not warn that bevel chamfers on the low (arm pads) read as faceted without a smooth-by-angle
   pass; I kept per-polygon smooth and the pad corners still look chamfered.

10. **Wikimedia API rate-limits immediately** (`You are making too many requests to the API.`)
    after ~8 rapid imageinfo calls, then returns non-JSON; blender-reference-matching only
    mentions the API params. Fix: say to sleep 5-10 s between calls, send a User-Agent, and
    download the 1280px thumbnail via `iiurlwidth`. (Also: an auto-mode guard blocked a User-Agent
    containing an email address; use a plain agent string.)

## Round 2 findings (iteration to raise the score)

11. **`ref_match.Frame` view names are misleading for upright objects.** The module docstring
    says `front` = X right / Y up seen from +Z, i.e. a TOP view. For a Z-up chair photographed from
    the front the right view is `side` (X right / Z up seen from -Y). I used `front`, got an empty
    model mask and `ValueError: zero-size array to reduction operation minimum which has no
    identity` from `compare_masks` (no hint that the mask was empty). Fix: rename or alias the views
    (`top`, `front`=XZ from -Y, `side`=YZ), and make `compare_masks` raise
    "model mask is empty: wrong view or origin_px?".
12. **Frame origin/row math is easy to get wrong.** `origin_px` is the pixel of world (0,0); a cut at
    z=0.40 m is row `oy - 0.40/mm_per_px*1000`. I cut at the wrong row on the first try and got an
    IoU of 0.77 that looked plausible. Fix: add `Frame.row_of(z_m)`/`col_of(x_m)` helpers.
13. **No tool to compare a hand-traced polygon with a model.** I used `rasterize_outline` + a polygon
    in photo pixels converted with per-axis scales; the skill should ship `polygon_mask(px_points,
    frame, sx, sz)` plus the advice that a perspective photo only supports an upper-body/per-axis IoU
    (0.87 reached here, not 0.95).
14. **Low-poly bake: sparse low faces vs displaced high.** If the high mesh is deformed after modeling
    (seat waterfall) the low (few verts) deforms linearly across the whole face, rays miss
    (> max_ray_distance) and a dark band bakes in. The bake skill says only "same place in space".
    Fix: add "subdivide the low where you bend it; check the base map for dark bands (misses)", and
    have `bake_high_to_low` report the fraction of texels that missed.
15. **Perforated mesh via normal bake works** (Voronoi lattice -> MapRange -> Bump; Randomness 0) but
    needs >= 4 px per hole: at 1024 atlas the 9 mm pitch on a 0.4 m panel is marginal. A recipe for
    perforated sheet / mesh with the texel-density math would have saved a trial.
16. **Time**: 1024 bake ~4 min, three review renders + draft ~10 min under load 8-11. The
    benchmark's 90 min cap allows ~4 full ship runs; document that and recommend running `iou`
    (silhouette only, ~40 s) and a draft render before every ship run.
