# Vincent Page woman collections 02 and 09 (#1130)

The [collection 02](https://sketchfab.com/3d-models/12-real-time-woman-hairstyles-collection-02-cdcc0d801e01485fa918738199f3ebd4)
and [collection 09](https://sketchfab.com/3d-models/12-real-time-woman-hairstyles-collection-09-a2464050ef6f447dbff9ecde1fdb36ca)
Sketchfab packages are CC-BY-4.0 by Vincent Page. Both the glTF packages and
original FBX downloads are present in the `original-assets` branch under
`hair/sketchfab/hair-sketchfab-vincentfreelance-12-real-time-woman-hairstyles--cdcc0/`
and the corresponding `--a2464/` folder, including licenses.

The glTF scenes contain no image maps. Collection 02 has a merged hair sculpt
of 81,469 indexed triangles across two chunks. Collection 09 has merged hair13
(67,050 triangles) plus hair01 (39,807), hair02 (12,840), hair03 (15,216),
hair04 (9,842), and hair05 (22,603); these counts exclude mannequin meshes.
The source glTF materials are double-sided flat gray; 09 specifies roughness
0.6 and 02 relies on glTF defaults. Each proposed sculpt retains its imported
material rather than receiving a generated strand texture. Compare source and
exported factors, double-sided setting, normals and appearance before release.

Three collection 09 card meshes (`hair01`, `hair03`, `hair05`) depend on
missing original card maps. Defer them until the original maps are available;
a generated alpha atlas is not evidence of source fidelity. The previously
uncommitted atlas experiment is preserved in branch history at `139b55d37` but
is not used by this batch. No properly textured candidate is established by
these packages; inspect the source FBX and licensed files if maps are found.

Five collection 09 positions are already in the game: temple-braids,
curl-locks, crown-braid-curls, ringlets and bubble-pigtails. The four remaining
sculpt candidates and twelve collection 02 positions are provisional, with
candidate IDs in `refit_hair.py`. No candidate IDs overlap current game IDs;
visual duplicates with other existing or pending collections still require
source and in-game comparison. Confirm each box selects exactly one distinct
hairstyle, accounting for all its triangles and all chunk boundaries; an island
crossing a box boundary may be assigned by its center. Fit without uniform
hair enlargement and retain all unique near geometry.

Once a Blender slot is assigned, run from this worktree:

```bash
HAIR_DOWNLOADS="$HOME/git/daydaze/local-assets/downloads/hair" \
DOLL_OUT="$PWD/.cache/vp-woman" bash scripts/hair-batches/vp-woman.sh
```

Use `HAIR_ONLY` for smaller sets. The script rejects inherited triangle limits.
Review original and both fitted bodies front, three-quarter and back, including
source material and alpha behavior. Resolve duplication and fit before adding
style IDs, ownership rows, credits, distant variants and tiles. Do not publish
unverified candidates.
