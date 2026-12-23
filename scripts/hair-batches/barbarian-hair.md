# Barbarian hair source and build notes (#1137)

[Hair Barbarianstylzed free](https://sketchfab.com/3d-models/hair-barbarianstylzed-free-44ddaeac733647d7836feac06fbf6615)
by Game_Designer (Game_8r) is CC-BY-4.0. Archive the complete source package at
`local-assets/downloads/hair/hair-sketchfab-game-8r-hair-barbarianstylzed-free-44dda/`,
including metadata, license, scene, binary and all three textures. Its largest
present file is `extracted/scene.bin`, 79,460,448 bytes; none of the files in
this directory exceeds 100 MB. No original download ZIP is present there.

The source glTF has 19 mesh chunks with 1,732,456 indexed triangles total,
position, normal, tangent and UV attributes. All chunks must survive, without
near thinning, ribbon reduction or decimation. The one source material is
alpha-blended, with 1024 × 2048 diffuse, normal and specular-glossiness maps.
Its spec-gloss extension also specifies diffuse factor
`[0.5054543983643133, 0.4002674424920022, 0.2491110082778097, 0.9310504565347246]`,
white specular factor and zero glossiness factor. Preserve the alpha factor,
normal map, specular-glossiness information and original material appearance.

The provisional `barbarian-long` configuration uses the shared `original_maps`
path and does not uniformly grow the hair. Blender's import/export of the source
spec-gloss extension, texture factors and tangent-space shading remains
unverified; copying an imported material alone is not proof of source fidelity.
Record source-versus-exported material channels and factors and compare the
original with the fitted result before release. Do not register the candidate
until it passes fit and visual review.

Once assigned a Blender slot, run each body in a separate process from this
worktree, waiting for the first to finish before starting the second:

```bash
HAIR_DOWNLOADS="$HOME/git/daydaze/local-assets/downloads/hair" \
DOLL_OUT="$PWD/.cache/barbarian-hair" DOLL_SEX=female \
  bash scripts/hair-batches/barbarian-hair.sh
HAIR_DOWNLOADS="$HOME/git/daydaze/local-assets/downloads/hair" \
DOLL_OUT="$PWD/.cache/barbarian-hair" DOLL_SEX=male \
  bash scripts/hair-batches/barbarian-hair.sh
```

The script rejects inherited `HAIR_FULL` and `HAIR_TRIS` limits. The dense
source expands substantially in memory during import, fitting, topology and
export; disk size is not a peak-memory estimate. Monitor available memory and
record any failed import, fit or export rather than silently reducing geometry.
Compare original and both fitted bodies from front, three-quarter and back,
check eye and skin clearance and low-tier alpha sorting, count exported near
triangles, then build distant variants and tiles, register style and credits,
and measure in-game resource cost. Keep the previous reduced experiments out of
the near build.
