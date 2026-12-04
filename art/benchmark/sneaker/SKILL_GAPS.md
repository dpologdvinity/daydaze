# Sneaker benchmark: skill and toolkit gaps

Each entry: what I tried, what the instruction said or lacked, proposed fix.

1. **decide.py cannot find shoes (or most hero props).** `decide.py "sneaker shoe"` printed
   `build: nothing suitable for 'sneaker shoe' (no CC0/CC-BY models hit)`. It only searches Poly Haven and
   ambientCG, so most object categories are always "build". Keys for Sketchfab / Poly Pizza exist in AGENTS.md
   but `acquire.py` does not use them. Fix: say in `blender-acquire/SKILL.md` that "build" from decide.py only
   means "not on Poly Haven/ambientCG"; add a Poly Pizza / Sketchfab (CC0 filter) source, or a checklist of
   manual searches before accepting "build".
2. **`ref_match.silhouette_mask` fails on dark-on-dark photos.** The best clean side profile (dark shoe on a dark
   gradient studio backdrop with a ledge) gave `bbox cols 0 1919` (thresh 0.05) or a mask with the dark toe cap and
   heel eaten (Otsu). The skill only says "plain backdrop". Fix: document the limit; add a hand-trace path
   (polygon JSON -> `rasterize_outline`, which exists but is not mentioned for reference masks) and a
   `ref_check.py --outline poly.json` option. I wrote `grid.py` (gridded, zoomed crop with the polygon overlaid)
   to read coordinates by eye; worth promoting into the toolkit.
3. **No `--flip` in ref_check.py / Frame.** Photos have the toe on the left; world +X convention wants it right. I flipped
   the image myself (`prep_ref.py`). Add `--flip-x`.
4. **`appearance.report` takes PATHS, the skill text reads like arrays.** SKILL: `rep = appearance.report(photo, render, ...)`.
   Passing a numpy array raised `RuntimeError: Cannot read '[[[0.22 0.20 ...` (bpy tried to load the array repr as a
   file). Fix: say `report(ref_png, render_png, mask_ref=None, mask_model=None)`; or accept arrays.
5. **bake_pipeline AO default is 128 samples and takes > 13 minutes** (killed by `timeout 900`) for a 44k-poly
   high mesh at 2048 px on 3 busy threads. Normal + base took ~2 minutes. Nothing in the skill warns about it and
   the function prints no progress. With `ao_samples=24` the whole bake (normal, AO, base, ORM) is ~4 minutes.
   Fix: default 32, document timing, print stage names with `flush=True`.
6. **Texture size advice contradicts qa_glb.** Bake docs/examples use 2048; `qa_glb.mjs` then says
   `VRAM 64.0 MB > 48`. 1536 fails with `non-power-of-two texture base 1536x1536`. For a hero prop with base, normal
   and ORM only 1024 passes. Fix: state "hero props: 1024 x 3 maps, power of two" in blender-bake-export and
   `bake_high_to_low` docstring; or let ORM share the 512 size.
7. **Raw GLB is 29 MB** (16-bit normal PNG) before `optimize` (1 MB after). Fine, but `export_glb` returns both
   and the skill should say which file to QA (the `.opt.glb`).
8. **Per-face material zones stair-step.** A diagonal color-blocking boundary assigned per face of the loft looked jagged
   (teeth of 5 to 10 mm) because the faces near the sole are tall. A Mix Shader would fix it but `bake_pipeline` only
   bakes Principled inputs (emission trick), and this limitation is not stated. Fix: document "no Mix Shader in the
   high-poly materials; get region boundaries from geometry density or paint a mask into base color through a
   Principled input (ramp driven by object-coordinate math)".
9. **No loft / section helper for organic forms.** The toolkit has no function to build a shape from station
   profiles (side outline heights plus a width table); I wrote numpy lofts (sole, upper with a collar cut,
   tongue, tubes for laces) from scratch. Fix: add `loft.py` (stations -> mesh, super-ellipse sections,
   `tube()` with elliptic section, `merge()`), plus a recipe "shoe/boot/bottle from a side profile".
10. **No materials for knit/mesh, foam or rubber ribs.** `make_fabric_material` is a plain/twill weave (one pitch,
    legible only when the pitch spans 8 px); I wrote `mat_mesh` (perforated dots over a weave), `mat_foam`, `mat_rubber`
    (sidewall ribs), `mat_lace`, `mat_dark` (ripstop). Fix: add these as recipes with the numbers used here.
11. **Wikimedia Commons API returns non-JSON without a User-Agent**
    (`JSONDecodeError: Expecting value: line 1 column 1`); `blender-acquire` documents polite UAs for Poly Haven but not
    Commons. Also: do not put an e-mail address in the UA, the permission classifier blocks it. Fix: add a ready
    `curl -A "daydaze-bench/0.1 (+https://github.com/dpologdvinity/daydaze)"` Commons recipe, including
    `iiurlwidth=1600` for thumbnails and the `LicenseShortName` extmetadata field.
12. **`recipes.common.new_material` prints `DeprecationWarning: 'Material.use_nodes' is expected to be removed in Blender 6.0`**
    on every material (also in my code). Noise only; harmless in 5.3.
13. **System python has no numpy/PIL**, so every image helper must run inside Blender (documented in
    blender-reference-matching, good) but not in blender-core; I lost a few minutes trying `python3 -c "import PIL"`.
14. **lookdev.studio + `render_silhouette` are fine**; no gap except that `fast_preview` 'draft' is only 640 px wide, too
    small to judge stitching (use 'review' for close-ups).

## Round 2 notes

- The new toolkit (adaptive AO, bake-time estimate, 1024 rule, `suggest_tier`) worked: a two-atlas bake (upper + sole)
  took ~4 minutes and passed QA at 678 KB. I kept my own numpy lofts (they already gave smooth sections); the faceted look
  was low sample counts (tube points and sides), not the loft.
- Still missing: a texture-aliasing guide. A regular dot lattice baked into a 1024 px atlas through `smart_project`
  moire-bands (zebra/camouflage patches). Need a recipe rule "pattern pitch must span >= 8 texels after UV packing" and a
  UV packer that keeps one texel density and straight rows (smart_project rotates islands).
- Still missing: antialiased region masks for color-blocking (per-face material zones stair-step; Mix Shader cannot bake).
  A "paint mask into base color through object-space math" helper would remove the stairs.
- Contrast (0.62x) and detail (0.55x) targets were not reached; the draft/review lighting is brighter and flatter than the
  dark studio photo, so a photo-matched lookdev (dark backdrop, hard key) is needed to compare like with like.
- `fast_preview` review renders still take 2 to 4 minutes per 960 px view when other agents are busy.
