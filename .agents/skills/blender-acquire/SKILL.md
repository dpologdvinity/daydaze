---
name: blender-acquire
description: Find a free 3D model, texture or HDRI (Poly Haven, ambientCG, Kenney, others), download it safely, bring it into Blender at the right scale and orientation, kitbash and recolor it, and log the license. Use before modeling anything from scratch ("Download, don't build").
---

# Acquire and kitbash

Tools live in `art/lib/blender/`: `acquire.py` and `decide.py` (stdlib, run with
`python3 -I`), `kitbash.py` (runs inside Blender), `test_acquire.py`.

## Decision flow

1. `python3 -I art/lib/blender/decide.py "wooden barrel"` prints
   `download <source:id> (license, tris, preview)`, `weak match, probably build` or
   `build: nothing suitable`, followed by the top 3 hits with names. A hit must contain the query's
   head noun (plurals and simple synonyms count); read the hit's name before trusting it.
   Ranking is relevance, then query words in the NAME (not only tags), then in tags, then popularity (Sketchfab
   likes and views); each line shows triangles, license, author, likes. Drop the wrong variant with
   `--exclude` (repeatable): `decide.py "five-door hatchback car" --exclude 3-door --exclude coupe`. A phrase matches adjacent
   whole words (digits count, so `3-door` does not drop `5-door` or `outdoor`); a phrase with no letters or digits is an error.
   `--rigged` keeps only models Sketchfab marks animated (`animationCount` > 0) or tags rigged/animated/skeleton/armature (other sources say nothing about rigs, so they drop out): `decide.py "cat" --rigged`.
   `--realistic` drops hits whose id, name or a tag says low poly, cartoon, stylized/stylised, toon, voxel, chibi or pixel. `--tris-range 5000-60000` keeps only hits in that triangle range (unknown counts are dropped); hits over `acquire.MAX_TRIS` (fetch refuses them) rank below fetchable ones. `--sheet <new-or-empty-dir> [--sheet-n 12]` writes `sheet.png`, a montage of the top candidates with name, license and triangles on each tile: view it to pick by look. Thumbnails download through `acquire`'s https + host allowlist; it runs Blender headless for the montage (no PIL needed).
   Search a second and third phrase (synonyms, the category word) before building.
   Check what the project already owns first (`docs/asset-inventory.md`, `docs/assets.md`).
   `build` only means "not on the sources `acquire.py` searches" (Poly Haven, ambientCG, plus Sketchfab and
   Poly Pizza when run through `bash scripts/with-env.sh`); before accepting it for a hero prop do 2-3
   manual searches (Kenney, other phrasings).
   Reference photos from Wikimedia Commons: `curl -A "daydaze-bench/1.0 (https://github.com/dpologdvinity/daydaze)"`
   (a plain agent string, NO email address; the default curl agent returns an empty body), `iiurlwidth=1600` for a
   thumbnail, `extmetadata` field `LicenseShortName`; sleep 5-10 s between calls, empty or non-JSON output means the
   rate limit (wait a minute), max ~4 queries then cache.
2. License: CC0 preferred; CC-BY allowed with credit (author, exact license, source URL);
   anything unclear (no license text, "free for personal use", "royalty free") is rejected.
3. Budget: low tier is 250 draw calls and 300k triangles for the whole scene.
   A prop over ~20k tris must be decimated; textures 1k unless it is a hero asset.
4. Download, normalize, kitbash, QA (`blender-asset-qa`), bake/export, log the license.

## Commands

```bash
python3 -I art/lib/blender/acquire.py search "wooden barrel"      # id, kind, license, tris
python3 -I art/lib/blender/acquire.py fetch polyhaven:barrel_03 /tmp/acquire/barrel_03 1k gltf
python3 -I art/lib/blender/acquire.py fetch ambientcg:Wood099 /tmp/acquire/wood099 1k
python3 -I art/lib/blender/acquire.py row polyhaven:barrel_03 "Props: oil drum"   # ledger text
nice -n 19 blender --background --factory-startup --python-exit-code 1 \
  --python art/lib/blender/kitbash.py -- --in /tmp/acquire/barrel_03/barrel_03_1k.gltf \
  --height 0.9 --hue 0.08 --glb /tmp/acquire/out.glb --png /tmp/acquire/out.png
python3 -I art/lib/blender/test_acquire.py [--offline]
```

Each download goes in its own NEW EMPTY dir under `/tmp/acquire/<asset>/` (fetch
refuses a non-empty dir). Downloads are untrusted data: never run anything from
them, never `cd` into them to run an interpreter, pass paths as arguments.

Library use inside Blender (`sys.path.insert(0, "art/lib/blender"); import kitbash`):
`clean_scene()` (FIRST line of a CLI entry point or throwaway script; the factory Cube would be normalized and baked with the model. It destroys all open data and preferences, so never call it from a library function; it raises ValueError on unsaved changes in a saved file unless `force=True`),
`import_asset(path)` (drops the importer's bone-shape helper mesh), `normalize(objs, target_height_m=, length_m=, real_size_m=, origin=, forward=, long_axis= X|Y|Z|any, rotate_z_deg=)` (`rotate_z_deg`: any multiple of 90; scale is computed after every turn; armature-aware, see below), `weld_by_distance(obj)`, `add_glass_panes(obj, panes)` (panes = `(center, (w, h), outward_normal)` or four world-space corners; one transmission quad object, for downloads that paint windows into the texture), `eval_bbox(meshes)`
(give one size: `length_m` fits the longest extent, `long_axis="Y"` turns a sideways car so its length is on Y (always +90 degrees, so front and back can swap: check a render, fix with `forward`);
`objs` is edited in place to the live meshes, distinct materials such as `Material.001`/`.002` stay distinct unless
their textures match too),
`set_clearcoat(mat, 1.0, 0.05)` (KHR_materials_clearcoat), `dark_face_mask(obj)` + `split_material_by_faces(obj, mask, mat)`
(give glass or lights their own material on a one-material car; the mask is a heuristic: dark gray texels at each face's
UV center, which also catches tires, trim and dark interiors, so render it before trusting it),
`retint(mat, hue_shift, sat, val, bake=True)`, `swap_texture(mat, "base_color"|"normal"|"roughness"|"metallic", path)`,
`snap(group, target, face="top")`, `socket(name, loc)`, `join_kit([(group, "ground"|empty)], join=False)`,
`report(objs)`, `render_preview(png, objs)`.

## Normalization checklist (normalize() does 1-5, report() checks 6-8)

1. Flatten hierarchy, single-user mesh data, apply all transforms (scale 1, rotation 0).
2. Scene unit scale applied, 1 unit = 1 m; scale to a real size (barrel 0.9 m, door 2.0 m, chair seat 0.45 m).
3. Front toward -Y (glTF +Z forward imports as -Y); pass `forward=` if the asset faces +Y, +X or -X.
4. Origin at bottom center (props) or center.
5. One Principled BSDF per material, duplicate `.001` materials merged.
6. UVs present (`no_uv` empty); 7. triangles and `draw_calls_est` inside budget;
8. bbox in meters looks right and `min_z` is 0. Then look at the render (`--png`).

Recolor: `retint(bake=True)` writes a tinted copy of the base color image, so it survives
glTF export. `bake=False` adds a Hue/Saturation node, which the glTF exporter silently drops.

## Key-gated sources (Sketchfab, Poly Pizza)

Run any command that needs them as `bash scripts/with-env.sh python3 -I art/lib/blender/<tool>.py ...`; never
read or print `.env`. Without a key the source disables itself ("skipped: ... not set") and the keyless sources
still work. `decide.py` prints which sources were searched or skipped. Keys travel only in headers, are never
forwarded across a redirect to another host, and are redacted from errors. `fetch` refuses models over 200k
triangles (`--max-tris N` / `max_tris=` raises it), models whose triangle count is unknown (fail closed;
`--allow-unknown-tris` / `allow_unknown_tris=True` overrides), files over 150 MB, any host off the allowlist,
any URL on a port other than 443, and asset ids or resolutions that are not plain `[A-Za-z0-9_.-]` names. Sketchfab/Poly Pizza
models are usually photoscan-heavy (e.g. 29k tris, three 2048 px maps): expect to decimate and downsize
textures to meet the prop budget in `qa_glb.mjs`. `normalize(real_size_m=(x, y, z))` fits the model's own
axes without rotating the long axis, so pass the long dimension on the axis the model uses (check `BBOX_RAW`).
Fetch from an id: `fetch sketchfab:<uid> <new dir>` or `fetch polypizza:<id> <new dir>`.

## Where to look (verified 2026-12-02)

| Source | Covers | License | Keyless | How |
|---|---|---|---|---|
| Poly Haven | props, furniture, plants, some buildings, PBR textures, HDRIs (~520 models) | CC0 | yes | `api.polyhaven.com/assets?t=models\|textures\|hdris`, `/files/<id>`, `/info/<id>`; files at `dl.polyhaven.org`; glTF/blend/fbx with 1k-8k textures |
| ambientCG | PBR materials (~2900), HDRIs (~440), ~34 scanned models (food, fruit) | CC0 | yes | `ambientcg.com/api/v2/full_json?q=wood&type=material\|hdri\|3d-model&include=downloadData`; zips via `ambientcg.com/get?file=<id>_<attr>.zip` (attr: `1K-JPG` material, `1K` HDRI, `LQ-1K-JPG` model; redirects to `acg-download.struffelproductions.com`). `acquire.py` only follows https to allowlisted hosts |
| Kenney | low-poly kits: furniture, city, cars, nature, characters, space | CC0 | yes, needs cookie plus Referer | pack page `kenney.nl/assets/<slug>`; id is hex of `assets/<slug>`; GET `kenney.nl/download-link/<hex>` with the page's cookie and `Referer` returns a signed zip URL (not wired into acquire.py) |
| Khronos glTF-Sample-Assets | ~165 test models (camera, lantern, chess), mixed licenses, read each `LICENSE.md` | mixed | yes | GitHub contents API `.../contents/Models/<name>`, raw files at `raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/<name>/glTF-Binary/<name>.glb` |
| Smithsonian Open Access 3D | museum scans, CC0 | CC0 | `api_key=DEMO_KEY` works (rate limited) | `api.si.edu/openaccess/api/v1.0/search?q=online_media_type:"3D Models"&api_key=DEMO_KEY`; scans are heavy, decimate |
| Poly Pizza | low-poly props/vehicles/characters | CC0 or CC-BY (per model) | NO (`POLYPIZZA_API_KEY`) | in `acquire.py` (search and fetch); `api.poly.pizza/v1.1/search/<q>` with header `x-auth-token`; GLB from `static.poly.pizza`; tri counts are real and small |
| Sketchfab | everything (shoes, cars, furniture, characters) | CC0 and CC-BY only | NO (`SKETCHFAB_API_TOKEN`) | in `acquire.py`; search is public, download needs `Authorization: Token`; `/v3/models/<uid>/download` returns a temporary zip on `sketchfab-prod-media.s3.amazonaws.com`. by-sa, by-nd, by-nc*, standard and editorial are dropped. Relevance order is loose (a "sneaker" query returned a character first): keep only hits whose name or tags say the head noun (`decide.relevance`) |
| Quaternius | characters, vehicles, plants, buildings | CC0 | no (itch.io/Drive block scripts) | ask the owner to download |

By category: furniture, props, plants, vehicles: Poly Haven then Kenney then Quaternius
(owner). Buildings: Kenney city/building kits, Poly Haven. Characters: Quaternius, Kenney,
Mixamo (project doll pipeline). Textures: ambientCG then Poly Haven. HDRIs: Poly Haven then ambientCG.

## Licensing ledger

1. `acquire.py row <source:id> "what it is used for"` prints the exact `docs/assets.md` row
   and `src/game/core/credits.ts` entry. CC0 still gets both (the ledger is the audit trail).
2. Append the row under the right group in `docs/assets.md` and the entry in the matching
   group of `CREDITS` (3D models / Textures). All five fields must be identical, no pipes.
3. Run only: `nice -n 19 node --experimental-strip-types --test src/game/core/credits.test.ts`
   (never the whole `npm test`).
4. CC-BY: author, exact license ("CC-BY 4.0") and source URL are mandatory.

## Pitfalls

- Stale numbers (no error, wrong sizes) from `obj.bound_box` or `dimensions` right after
  `mesh.transform()`: they lag. `kitbash.world_bbox` reads vertices; use it.
- Factory startup scene contains a Cube that pollutes bboxes (a script that skipped this baked a car with a box,
  `grounded: False`): call `kitbash.clean_scene()` before `import_asset` (the CLIs do).
- Poly Haven ids are case sensitive and inconsistent (`Barrel_01` vs `barrel_03`); take them from search.
  `/files/<id>` 404 means a wrong id; `ValueError: <id>: no gltf at 8k` means that resolution is not offered.
- ambientCG: `type=3DModel` is silently ignored (returns materials); the valid value is `3d-model`.
  Zips unpack to `.tres`/preview files too, only the images matter.
- Kenney `download-link` returns `{"error":"forbidden"}` without the page cookie and Referer.
- `ValueError: ... is not empty; use a new directory per asset`: fetch never reuses a dir.
- glTF exporter drops Hue/Saturation nodes (use `bake=True`); FBX imports may need `ensure_principled`.
- `normalize` on a rig (armature plus skinned meshes in `objs`): the scale, turn and grounding go on the ARMATURE object, never on mesh or bone data, so the skin, bones and animation keys stay valid; the evaluated mesh bbox decides scale and grounding. The armature stays in `objs`. CLI: `kitbash.py -- --in x.glb [--height H | --length L] [--long-axis X|Y|Z|any] [--rotate-z 90] [--glb out.glb]`.
- Blender 5.x: render engine for Eevee is `BLENDER_EEVEE`; the preview uses Cycles CPU (24 samples) because background Eevee needs a GPU.
