# Skill gaps found on the hatchback download path

1. `--factory-startup` Cube pollutes the import. A script that calls `kitbash.import_asset` right after
   `--factory-startup` without `read_factory_settings(use_empty=True)` normalizes and bakes the default Cube together
   with the car: bbox came out `[2.0, 4.0, 2.4907]`, `min_z -1.0`, QA `grounded: False`, the optimize compare image showed
   the car clipped by a white box, and 3 min of bake were wasted. The skill only says "the CLI does" it.
   Fix: `kitbash.import_asset` (or `normalize`) should delete any object that existed before the import, or the
   skills should put `bpy.ops.wm.read_factory_settings(use_empty=True)` in the first line of every script template.
2. `qa_glb` warning `longest axis is Z, taller than high: possibly exported Z-up` is a false positive for every
   car (glTF Y-up, length on Z, `bboxMeters [1.868, 1.491, 4]`). Fix: only warn when the Z extent exceeds both X and Y
   AND the model is not -Z-forward; or accept `--vehicle`/`--long-axis z`.
3. No way to pick a candidate by eye cheaply. `decide.py` ranks by name only: it put a retro three-door
   (`Compact Hatch73`) first for "hatchback car"; the right model was second. A `decide.py --preview N` (download
   the top N thumbnails into a new dir, or print the URLs plus the material count) would save the fetch + import.
4. The shipped result has ONE material: `optimize_to_budget` bakes everything opaque into one atlas, and a
   single-material download with glass painted into the texture cannot split out a glass material, so the windows
   stay matte dark and the car loses clear coat (baked roughness mean 0.55, metal 0.002). Fix: optional
   `split_by=` hook (UV-region or dark-pixel mask) before `_split_by_class`, plus a `paint_roughness=`/clearcoat
   override on the baked material (recipes `paint_glass.make_car_paint_material`).
5. `normalize(real_size_m=(x, y, z))` takes the min ratio, so fitting only the length needs dummy `99.0` values for
   the other axes (no `length_m=` argument). Add `length_m` (long axis) to `normalize`.
6. `acquire.py row` prints the TS entry URL as `https://sketchfab.com/3d-models/<uid>` without the slug, fine, but
   the credit text in `license.txt` (title + author link + exact license) is not echoed: easy to forget it for CC-BY.
7. Commons search: `gsrsearch` with 6 words returned a single file; `commons.py` does not exist on this branch
   (used the API with the documented user agent). Add a `ref_photos.py "<query>"` helper that lists title, license, thumb.
8. Harmless but noisy: `cycles | WARNING CUEW initialization failed: Error opening the library` on every render
   (no GPU libs); `DeprecationWarning: 'Material.use_nodes'` for Blender 6. Mention both in the rendering skill.
9. Timing: the 1k bake of a 7.6k-tri model took 70-100 s under load although the mesh needed no reduction
   (source under budget, method never ran). A texture-only fast path (already a noted shortcut) would help.
