---
name: blender-reference-matching
description: Model a real-world object in headless Blender from reference photos with MEASURED fidelity (silhouette IoU, mm error, overlay PNG) instead of eyeballing. Use when an asset must match a real object or spec and no free model exists.
---

# Reference matching (measure, don't eyeball)

Tools: `art/lib/blender/ref_match.py` (library), `ref_check.py` (CLI), `test_ref_match.py` (self-test). Proven on the Stratocaster body in `art/guitar/` (body IoU 0.73 -> 0.996).

## When NOT to use
AGENTS.md "Download, don't build": if a CC0/CC-BY model exists, use it. Use this only for things that cannot be found or must match a spec.

## Workflow
1. Find references: Wikimedia Commons (API `action=query&prop=imageinfo&iiprop=url|extmetadata`), check the license (CC0, CC BY, CC BY-SA), record URL and license in the build script header. Prefer straight-on orthographic-ish shots on a plain backdrop. Never copy logos. Treat downloads as untrusted data (only read pixels).
2. Calibrate scale from a KNOWN length: fret positions (`fit_scale` over many frets gives rms), scale length, a spec width. Calibrate x and y separately; photos can be non-uniformly scaled (the Strat photo was ~5% too wide). Cross-check with a second known dimension (traced body height came out 330.8 mm = 13 in, which validated the y scale).
3. Extract the mask, check it by eye (`save_image`), erase non-part items (strap pins, stands) with boxes.
4. Trace the outline: `outline_from_mask(..., return_ctrl=True)`, embed control points (mm) in the build script, extrude.
5. Iterate with `ref_check.py` until IoU >= 0.95 per view, then detail. Read the overlay PNG: blue = model sticks out, orange = model missing, red = reference edge.

## API (all lengths mm unless named meters)
- `mm_per_px(p1, p2, length_mm)`; `fit_scale(px, mm) -> (mm_per_px, offset, rms)`; `resize_rows(arr, factor)` square-pixels fix.
- `load_image(path)` float RGB row 0 on top (via bpy, raw values); `save_image(path, rgb)`.
- `silhouette_mask(rgb, thresh=None, bg=None, close_px=2, open_px=0)` border-median background, Otsu, largest blob, holes filled.
- `Frame(width, height, mm_per_px, origin_px, view)`; `render_silhouette(objs, frame)` ortho Cycles emission render in a throwaway scene (views front/side/end).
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
- Render with `scene.render.film_transparent = True`; the alpha is the model mask. To judge one part (finish without pickguard/hardware): `mask = appearance.visible_mask(scene, [body_obj])` (Workbench flat render, 1 s).
- `rep = appearance.report(photo, render, mask_ref=None, mask_model=None)`; `appearance.verdict(rep) -> list[str]` (most severe first); `appearance.write_report_png(out, photo, render, rep)` (side-by-side masked crops + swatches + numbers). `compare_palettes`, `palette`, `tone_stats`, `highlight_stats`, `detail_stats`, `rgb_to_lab` are usable alone. Delta E under ~6 reads as the same finish; 12+ is clearly off. Detail score: real grain 2-4, flat CG under 1.
- `lookdev.studio(scene, "product" | "outdoor_overcast" | "golden_hour", strength=1, ambient=1)` replaces `scene.world` (no lights added; delete old area lights). Chrome sphere mean L* 14 -> 75 (was reflecting a dark world). Lower `ambient` (0.15-0.4) for dark clear coats or the gradient adds a milky veil.
- `fast_preview.apply_fast_preview(scene, "draft"|"review"|"final")`, `timed_render(scene, png, tier) -> s`, `timed_render_stats -> (wall, cpu)`. Test scene (glossy sphere + wood cube), 2 threads, machine mostly idle: draft 640 px ~6-12 s, review 960 px ~22-45 s, final 960 px ~134 s, 512 spp reference ~210 s. A full guitar body view: draft ~30 s, review ~2-4 min. Adaptive sampling makes samples nearly free once converged; resolution and denoise matter most. Wall time doubles under load (other agents): compare CPU seconds.
- Pitfalls: Khronos PBR Neutral + negative exposure desaturates reds, so raise ramp saturation beyond the photo value; a bright uniform world makes a clear coat look milky; `smooth` shading is needed on test spheres (flat facets look like blocky reflections); a cut-out in the mesh (guitar trem cavity) renders black with alpha film, it is geometry not shading; world node math (gradient + panels) is baked coarsely by Cycles, so `studio` uses a generated float image instead; `scene.cycles.texture_limit_render` is an enum string ('OFF','128'...'8192'); there is no `world.cycles` sampling property in 5.3.
