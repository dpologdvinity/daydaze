# Textured hair candidates (#1138)

The six Sketchfab packages below are CC-BY-4.0; retain the complete original
packages, including their license files. Triangle counts are indexed glTF source
counts before fitting. Configured IDs are provisional and need fit and visual
review before registration. Preserve all distinct source hair geometry.

| Candidate | Author and source | Hair triangles | Material channels |
| --- | --- | ---: | --- |
| textured-low-bun | [CliffUnderside, Messy Low Bun Female Hairstyle](https://sketchfab.com/3d-models/db7a61ea9f2c45ddb0b7571972f9738f) | 6,140 | 4096 base, metallic-roughness, normal; blended |
| ray-ponytail | [chambersu1996, Hair for Ray II (demo)](https://sketchfab.com/3d-models/aaa7d92979eb439fa2bd83ddebd290e6) | 82,436 | 2048 base and metallic-roughness/AO; clearcoat, blended |
| reddish-waves | [CarlosTorresVFX, Long Reddish Hair for Game](https://sketchfab.com/3d-models/0664c544ecd149d48067e3c54a90a638) | 43,956 including wig cap | 4096 base and metallic-roughness/AO, 2048 normal; specular, blended cards |
| whitewash-long | [whitewashstudio, Long Black Hair for Character](https://sketchfab.com/3d-models/long-black-hair-for-character-6c06611cf3454b978c01bb98368198b2) | 39,912 | 1024 base; blended |
| whitewash-mid | [whitewashstudio, Mid-Length Hair for Character](https://sketchfab.com/3d-models/mid-length-hair-for-character-fee6362e5f164241b7c8839182be8da4) | 63,872 | base, metallic-roughness and normal; two blended materials |
| deferred ponytail | [whitewashstudio, Ponytail Hair for Character](https://sketchfab.com/3d-models/8ddc5c1c6cda49bc80c9f3a675b0a6c4) | 53,746 plus 900 tie | 1024 base; blended cards, separate metal tie |

The low bun's 368-triangle
brows/lashes are part of the bundled head and excluded; the head fits the hair
but is dropped. Ray's 9,408-triangle head is likewise used only for fitting.
The reddish hair includes its 17,154-triangle untextured wig cap. Keep it and
check its original black material and tint behavior. The tie ponytail requires
the independently colorable tie work in #1129 and is not in this build batch.

`original_maps` copies imported Blender materials. This does not itself prove
that the metallic-roughness, AO, clearcoat, specular, normal scale, alpha and
material factors survive the importer/exporter: compare source and output GLB
channels and appearance before publishing. In particular, both mid-length
materials reference the same normal image. Preserve full-resolution source maps.

After receiving a Blender slot, from this worktree:

```bash
HAIR_DOWNLOADS="$HOME/git/daydaze/local-assets/downloads/hair" \
DOLL_OUT="$PWD/.cache/textured4" bash scripts/hair-batches/textured4.sh
```

Use `HAIR_ONLY` for a smaller subset. The script rejects an inherited
`HAIR_FULL` cap. Check both fitted bodies and originals front, three-quarter and
back, including low-tier alpha sorting. Verify geometry and maps, then create
far models, tiles, style and ownership rows, credits and required screenshots.
