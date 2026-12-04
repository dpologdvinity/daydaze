---
name: blender-reference-matching
description: Model a real-world object in headless Blender from reference photos with MEASURED fidelity (silhouette IoU, mm error, overlay PNG) instead of eyeballing. Use when an asset must match a real object or spec and no free model exists.
---

# Reference matching (measure, don't eyeball)

Tools: `art/lib/blender/ref_match.py` (library), `ref_check.py` (CLI), `test_ref_match.py` (self-test). Proven on the Stratocaster body in `art/guitar/` (body IoU 0.73 -> 0.996).

## When NOT to use
AGENTS.md "Download, don't build": if a CC0/CC-BY model exists, use it. Use this only for things that cannot be found or must match a spec.

## Workflow
1. Find references: Wikimedia Commons through `art/lib/blender/commons.py` (see "Commons helper" below), check the license (CC0, CC BY, CC BY-SA), record URL and license in the build script header. Prefer straight-on orthographic-ish shots on a plain backdrop. Never copy logos. Treat downloads as untrusted data (only read pixels).
2. Calibrate scale from a KNOWN length: fret positions (`fit_scale` over many frets gives rms), scale length, a spec width. Calibrate x and y separately; photos can be non-uniformly scaled (the Strat photo was ~5% too wide). Cross-check with a second known dimension (traced body height came out 330.8 mm = 13 in, which validated the y scale).
3. Extract the mask, check it by eye (`save_image`), erase non-part items (strap pins, stands) with boxes.
4. Trace the outline: `outline_from_mask(..., return_ctrl=True)`, embed control points (mm) in the build script, extrude.
5. Iterate with `ref_check.py` until IoU >= 0.95 per view, then detail. Read the overlay PNG: blue = model sticks out, orange = model missing, red = reference edge.

## No clean orthographic photo (common for chairs, watches, shoes)
Most Commons photos are perspective, cluttered or lifestyle shots. Do not force `silhouette_mask` on them. Fallback, and say in the report which one you used:
1. Search for better sources first. Product cutouts and blueprints: search `incategory:"<Category name>"` plus words like `cutout`, `isolated`, `white background`, `blueprint`, `technical drawing`, `side view`; prefer PNG with alpha or SVG drawings. Use the Commons helper below instead of raw API calls.
2. Otherwise calibrate from two KNOWN dimensions (seat width and overall height, case diameter and lug-to-lug) measured on the photo, calibrate x and y separately, and cross-check a third length.
3. Make the mask by hand: a polygon of the object outline in pixels (`ref_match.polygon_mask(points_px, shape)` or numpy), or an ellipse for discs. Compare with `compare_masks`.
4. Expect an IoU ceiling of about 0.85-0.9 on a perspective photo (depth foreshortening, hand-traced edge); do not chase 0.95. A mask built from the spec dimensions only proves the mesh matches the spec, not a photo: write `IoU vs spec` in the report, not `IoU vs photo`.
5. For appearance, a lifestyle photo is fine with a hand mask on the object (`appearance.report(..., mask_ref=poly)`).

## Commons helper (`art/lib/blender/commons.py`, stdlib, no Blender)
`python3 -I art/lib/blender/commons.py search "wristwatch cutout" 8` prints `title | license | author | WxH | thumb-url` for CC0, public domain and CC BY files only (CC BY-SA is share-alike, so it needs `--allow-sa` / `allow_sa=True`; NC/ND/unknown are always dropped). `... thumb "File:Name.jpg" 1280 /tmp/commons/<name>` downloads a 1280 px thumbnail into a NEW EMPTY directory and writes `SOURCE.txt` (title, license, author, page) for `docs/assets.md`. In Python: `commons.search(query, limit)` returns `Photo(title, license, author, url, thumb, width, height, page)`; `commons.fetch_thumb(title, width, out_dir)` returns the path. It enforces what the benchmark builds learned: a plain email-free User-Agent, 3 s between calls (also across separate CLI runs, via a stamp in the cache dir), a 60 s cap per call, one cached JSON per query (a day), https and host allowlist with redirect re-checks, size caps, a clear error on non-JSON (= rate limit: wait a minute, never loop). Budget about 3-4 calls per reference; search words that find clean photos: `cutout`, `isolated`, `white background`, `side view`, `blueprint`. Offline tests: `python3 -I art/lib/blender/test_commons.py`.

## View names and frame math (Z-up world; this has bitten four builds)
| `Frame.view` | aliases | photo shows | camera looks from |
|---|---|---|---|
| `front` | `top`, `plan` | X right, Y up | +Z: a TOP-DOWN plan |
| `side` | `front_upright`, `photo_side` | X right, Z up | -Y: the normal upright photo |
| `end` | `end_upright` | Y right, Z up | +X |

A standing object (mug, chair, shoe, watch seen from the side) needs `side`. `compare_masks` raises `ValueError: model mask is empty. Likely cause: ...` (object hidden, wrong view, object outside the frame) instead of a numpy error; an IoU near 0 with a plausible mask usually means a swapped view. Row math: `row = origin_row - up_m * 1000 / mm_per_px`, `col = origin_col + right_m * 1000 / mm_per_px`. Do not compute it by hand: `fr = ref_match.Frame.from_photo(w, h, mpp, world_m=(0, 0), px=(300, 540), view="side")` puts world (right, up) = (0, 0) at that photo pixel (centerline x, base row), then `fr.row_of(0.095)` is the row of a 95 mm height and `fr.col_of(0.01)` the column 10 mm right.

## API (all lengths mm unless named meters)
- `mm_per_px(p1, p2, length_mm)`; `fit_scale(px, mm) -> (mm_per_px, offset, rms)`; `resize_rows(arr, factor)` square-pixels fix.
- `load_image(path)` float RGB row 0 on top (via bpy, raw values); `save_image(path, rgb)`.
- `silhouette_mask(rgb, thresh=None, bg=None|"rowwise", close_px=2, open_px=0, fill=True, keep=None, erase=())` border-median background (`"rowwise"` for a gradient backdrop), Otsu, `keep`/`erase` boxes (before the blob step), largest blob, holes filled unless `fill=False` (mug handle windows, chair backs). Raises `ValueError` when empty. `polygon_mask(points_px, shape)` rasterizes a hand-traced outline (dark object on a dark backdrop, cluttered photo).
- `Frame(width, height, mm_per_px, origin_px, view)`; `render_silhouette(objs, frame)` ortho Cycles emission render in a throwaway scene (views front/side/end and the aliases above).
- `compare_masks(ref, mdl, mpp)` -> iou, hausdorff_mm, hd95_mm, mean_edge_mm, bbox_*_mm (model minus reference).
- `write_diff_png(path, ref, mdl, photo=None)`.
- `outline_from_mask(mask, mpp, simplify_tol_mm, origin_px, n, smooth_mm, return_ctrl)` -> CCW loop in meters.
- `rasterize_outline(loop_m, frame)` mask without Blender.

```
nice -n 19 blender -b --factory-startup --python-exit-code 1 --python art/lib/blender/ref_check.py -- \
  --ref front.png --scale "1244,473,845,473=181.8" --scale-y "412,533=52.4" --origin "985,473.5" \
  --model-script art/guitar/build_guitar.py --objects "^body$" --view front --thresh 0.10 --erase "985,408,1280,545" --stations 1161
```
The model script may define `build_for_ref()`.

## ref_check.py options worth knowing
`--view side` for a standing (Z-up) object (`front` is the top-down plan), `--flip` (mirror the photo so the toe/front points to +X; other pixel args then refer to the flipped image), `--no-fill` (keep real holes), `--polygon "x,y;x,y;..."` (hand-traced mask), `--bg rowwise`, `--save-mask PATH`, `--keep`/`--erase` (before the blob step; a multi-object photo needs `--keep` on the one you want).

## Pitfalls hit
- Render with view transform `Raw`; `Standard` sRGB-encodes coverage so a 0.5 threshold grows the shape by a pixel.
- Otsu on a pale maple neck against white lost half the board; pass `--thresh 0.10` when the part is near the backdrop color.
- The neck merges into the body mask: erase the neck band or compare body + neck together.
- Perspective: parts at different heights have slightly different scales; state the error budget (here ~1 mm rms over frets).
- Hand-sketched layout coordinates from earlier eyeballing do not transfer to a traced body; re-measure every part (pickguard, pickups, controls) the same way. Not done yet for the guitar.
- System python has no numpy; run everything inside Blender.
- The factory startup scene contains a 2 m Cube; `ref_check.py` ignores objects that existed before the model script ran. Do the same in your own measuring scripts, or IoU collapses to ~0.5.
- Parts inside the body (pickguard, plates) can be masked by color inside the body mask (guard: min channel > 0.70, close 7, open 5, fill holes). Strings and screws vanish with the close; then trace it like any outline (`trace_body.py` does body and guard).
- Hardware: pole-piece dots (dark blobs inside the guard mask) give pickup centers and tilt to ~0.5 mm; hand-picked pixels (knobs, screws, switch) are good to about +-1.5 px (0.7 mm). Convert them with one helper (`ph()` in `build_guitar.py`) so every pick uses the same calibration, and check each part by rendering it alone against its mask (guard IoU 0.99, bridge plate bbox within 1 px).
- Chrome parts render black in a plain studio; a black box in the render may just be a mirror, check the overlay before moving it.

## Appearance (color, finish, lighting) after the silhouette matches
Tools in `art/lib/blender/`: `appearance.py` (critic), `fast_preview.py` (render tiers), `lookdev.py` (studio worlds), `test_appearance.py` (self-test + `-- --bench`). Loop: silhouette IoU first (above), then `report` -> `verdict` -> fix the top hint -> re-render at `draft` -> repeat; confirm once at `review`.
- Render with `scene.render.film_transparent = True` and NO floor or shadow plane in frame (an opaque floor makes the alpha mask the whole frame); the alpha is the model mask. To judge one part (finish without pickguard/hardware): `mask = appearance.visible_mask(scene, [body_obj])` (Workbench flat render, 1 s).
- `rep = appearance.report(ref_png, render_png, mask_ref=None, mask_model=None)` takes image PATHS (str or Path), never arrays; the masks are optional boolean arrays (H, W) of each image's own size. `appearance.verdict(rep) -> list[str]` (most severe first); `appearance.write_report_png(out_path, ref_png, render_png, rep)` (paths again; side-by-side masked crops + swatches + numbers). `compare_palettes`, `palette`, `tone_stats`, `highlight_stats`, `detail_stats`, `rgb_to_lab` are usable alone (they take arrays). Delta E under ~6 reads as the same finish; 12+ is clearly off. Detail score: real grain 2-4, flat CG under 1.
- `mask_model="auto_visible"` (also in `write_report_png`): renders the current scene's camera with a flat Workbench pass of every mesh that is not a floor/backdrop/shadow catcher (object or material name contains floor, ground, backdrop, shadow, catcher, cyc, or `is_shadow_catcher`), so a render WITH an opaque floor still masks only the subject. Call it while the scene that made the PNG is still open; for any other split use `visible_mask(scene, objs)`.
- Masks: the auto mask is only valid for a clean backdrop. On a cluttered photo a manual `mask_ref` is REQUIRED (hand polygon via `ref_match.polygon_mask(points_px, shape)`, or an ellipse), and a render with a floor needs `mask_model=appearance.visible_mask(scene, objs)`. `report` adds `rep["warnings"]` (and `verdict` leads with `WARNING`) when a mask covers more than 80 percent of the frame.
- Lighting vs material: `rep["ratios"]["rel_contrast"]` is contrast per unit of mean lightness. If overall L* is off but `rel_contrast` is 0.8-1.25, and detail is 0.6-1.7, `verdict` says `LIGHTING differs, material probably fine`: fix exposure / `lookdev.studio` strength before touching roughness or coat. A photo shot in a dim room against a studio render will always read "too bright, too shiny, too contrasty" until the light matches.
- `lookdev.studio(scene, "product" | "outdoor_overcast" | "golden_hour", strength=1, ambient=1)` replaces `scene.world` (no lights added; delete old area lights). Chrome sphere mean L* 14 -> 75 (was reflecting a dark world). Light strength by object value (`strength`): white glaze or paper 0.2-0.35 plus a small strip light (1.0 blows it out, appearance reads `OVERALL BRIGHT` and `TOO FLAT`), mid tones 0.5, dark objects 1.0. A `GLOSS TOO WEAK` hint on a plain glazed cylinder against a ribbed or faceted photo is about form, not material: check the reference has the same shape before touching roughness. Lower `ambient` (0.15-0.4) for dark clear coats or the gradient adds a milky veil; the same 0.15-0.4 for polished steel next to a dark dial (at 1.0 it reads near white and glass gets a milky veil). For black fabric or plastic try `strength=0.5-0.8, ambient=0.3` and judge `rel_contrast`, not the raw L*.
- `fast_preview.apply_fast_preview(scene, "draft"|"review"|"final")`, `timed_render(scene, png, tier) -> s`, `timed_render_stats -> (wall, cpu)`. Test scene (glossy sphere + wood cube), 2 threads, machine mostly idle: draft 640 px ~6-12 s, review 960 px ~22-45 s, final 960 px ~134 s, 512 spp reference ~210 s. A full guitar body view: draft ~30 s, review ~2-4 min. Adaptive sampling makes samples nearly free once converged; resolution and denoise matter most. Wall time doubles under load (other agents): compare CPU seconds. Those numbers are for an idle machine: a real full scene (floor, several objects) under load takes 3-4x, and a 960x1200 portrait frame took 2-3 min at `review`. Check `os.getloadavg()[0]` and let `fast_preview.suggest_tier()` pick `draft` when busy; iterate at `draft`, confirm once at `review`.
- Pitfalls: Khronos PBR Neutral + negative exposure desaturates reds, so raise ramp saturation beyond the photo value; a bright uniform world makes a clear coat look milky; `smooth` shading is needed on test spheres (flat facets look like blocky reflections); a cut-out in the mesh (guitar trem cavity) renders black with alpha film, it is geometry not shading; world node math (gradient + panels) is baked coarsely by Cycles, so `studio` uses a generated float image instead; `scene.cycles.texture_limit_render` is an enum string ('OFF','128'...'8192'); there is no `world.cycles` sampling property in 5.3.
