# Gaps found building the two-story house (benchmark #6)

Path chosen: DOWNLOAD ("Brick Colonial House", Vavtrudner, CC-BY-4.0, sketchfab a675eab5...). Recipe path
(`recipe_build.py`, 486 tris, clean but a plain box) scored lower. Honest scores: download 5/10, recipe 4/10.

1. `optimize_to_budget(method="auto")` cannot finish on a 99k-tri building under shared load.
   Evidence: `timeout 900` killed it while still printing `render | Saved: .../ref_match_sil.png`
   (silhouette scoring of the two candidates), no GLB written, `ship0/` left empty.
   Fix: print a `[optimize]` progress line per stage; let `auto` skip candidates after N seconds; drop the
   scoring render resolution; document that `auto` needs ~25 min for >50k tris.
2. Plain `collapse` of a 99k-tri photo-like building to 19k tris crumples flat surfaces: wavy brick walls,
   roof shingles torn into slivers, door close-up unreadable (see `after_closeup.png`). `voxel` would round
   every edge. A planar dissolve pre-pass (`--planar 6`, 99k -> 88k tris) barely helps because the AI mesh's
   walls are noisy, not coplanar. Fix: an `architecture` method in `optimize_model.py` (planar dissolve with
   a larger angle on big faces, keep boundary edges of the UV islands/material borders, then collapse), or an
   explicit "protect sharp edges / large flat faces" weight.
3. No way to give an optimizer input glass when the download paints windows into its texture:
   `kitbash.dark_face_mask` also catches shutters, the door and railings (checked with a red-painted render,
   `mask_front.png`). I added transmission quads by ray cast at hand-measured pane positions (`PANES` in
   build.py). Fix: a `kitbash.add_window_glass(objs, panes)` helper (or a detector that clusters mask faces
   by size and aspect ratio and drops shutter-sized ones).
4. `kitbash.py` CLI crashes on any import: `TypeError: Object of type Object is not JSON serializable`
   (`print("KITBASH_REPORT " + json.dumps({"issues": issues, **report(meshes)}))`, kitbash.py line ~549), and
   `--length` is not an option (only `--height`), though SKILL.md documents `normalize(length_m=)`.
   Fix: `json.dumps(..., default=str)` or drop the object list from the report; add `--length`/`--long-axis`.
5. `qa_glb.mjs` first run on the ungrounded collapse output warned `bottom of bbox at y=-0.028 (not on the
   ground)` and `grounded: false`, yet optimize printed QA PASS; the planar variant happened to ground.
   Fix: have `optimize_to_budget` re-ground (translate so min z = 0) after the bake.
6. Report output for the 4096 px base color: the optimizer silently resizes to 1k, fine, but a building's
   brick/shutter detail is lost at 1k over 10 m (1 texel = 1 cm). Fix: a `large_atlas` budget of 2k base +
   1k normal for buildings, or tiling brick/roof textures (the recipe path tiles; the bake path cannot).
7. `commons.py thumb` refuses a valid CC BY 2.0 file that its own API returns:
   `error: 'File:Federal Style Home (3753769449).jpg' not found, not the page returned, not an image, or not
   under an accepted license` (title with parentheses, and not found via `search` either). `search` returned
   nothing for 6 of 9 house queries ("Georgian brick house", "Federal style house", ...). I fetched the
   thumbnail with curl through the Commons API. Fix: accept category queries, and fix title parsing.
8. `build:` verdict for "house with porch" while three suitable CC-BY models exist: the head noun check
   drops phrases; `decide.py` needs the same query variants it tells agents to try (it was `two story house`
   that hit). Fix: print the second-best phrase suggestions, or search the head noun alone as a fallback.
9. Housekeeping: the Sketchfab zip fetch left a 17 MB `sketchfab_model.zip` next to the unpacked files; harmless,
   but `fetch` could delete it after verifying SHA256SUMS.
10. Architecture recipe (`recipes/architecture.py`): windows are cut with no door or sidelight bay, so a door
    must be added by hand and collides with a window bay (`recipe_closeup.png`); the gable ridge runs along
    the short axis; no chimney, porch, eaves overhang or sill trim; the glass reveal shows a black or
    sky-colored void (no interior card). Fix: `build_building(door_bay=, porch=, chimney=)` options and a
    dark interior backing quad behind each glass pane.
