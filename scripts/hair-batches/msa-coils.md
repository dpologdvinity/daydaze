# MotionStudioArts coils: source and build notes

All four original Sketchfab packages are CC-BY-4.0 by MotionStudioArts. Archive
complete packages, including metadata, scene files, textures and license files.
The counts are indexed source scene totals including the scalp; measure exported
geometry independently after fitting and any exact duplicate removal.

| Style | Source | Source triangles |
| --- | --- | ---: |
| kinky-puff | [Brown Kink Hairs 08](https://sketchfab.com/3d-models/brown-kink-hairs-08-0a77bd1b218249f6a423e877a4d7fc90) | 181,544 |
| fuzzy-coils | [Black Short Hairs Fuzzy v2](https://sketchfab.com/3d-models/black-short-hairs-fuzzy-v2-b95196254b5e4cd19597eefbda48fffd) | 241,266 |
| long-wavy-afro | [Long Wavy Afro Hairs 015](https://sketchfab.com/3d-models/long-wavy-afro-hairs-015-3e92070f1de841ba939855e2f7b28ea3) | 381,242 |
| thick-curls | [Thick Curly Hairs v7.1](https://sketchfab.com/3d-models/thick-curly-hairs-v71-d4b56247640e4b9291b75dc4575af02a) | 529,242 |

Every source has double-sided GoZMesh and Sclup materials using
KHR specular-glossiness and diffuse textures. Kinky-puff has a Sclup
specular-glossiness map and normal, but no GoZMesh specular-glossiness or normal
map. The other three have specular-glossiness maps for both materials and a
GoZMesh normal; long-wavy-afro also has a Sclup normal, while fuzzy-coils alone
has a GoZMesh occlusion map. All materials blend except long-wavy-afro's Sclup,
which uses MASK with a zero cutoff. Material factors vary by source.

The build opts into the shared original-material copy path, but Blender's
specular-glossiness import/export fidelity is **not yet verified**. Compare every
exported channel, factor and alpha mode with the source before shipping; copying
a Blender material alone does not establish that all channels survived.

Once a Blender slot is assigned, run from this worktree:

```bash
HAIR_DOWNLOADS="$HOME/git/daydaze/local-assets/downloads/hair" \
DOLL_OUT="$PWD/.cache/msa-coils" bash scripts/hair-batches/msa-coils.sh
```

The script rejects `HAIR_FULL` so an inherited near-triangle limit cannot
silently reduce the builds. Set `HAIR_ONLY` to a subset if memory requires it.
Then create distant variants and tiles, register styles and credits, and compare
source and both fitted bodies from front, three-quarter and back, including
low-tier alpha sorting. Do not publish until fidelity and fit are verified.
