# Textured dream-city landmarks

`dream-landmark-provenance.zip` preserves the original downloaded license files,
Sketchfab metadata, and SHA-256 hashes of every original source file. Source mesh
and image bytes remain in the owner's local architecture collection; the public
GLBs are optimized derivatives. No downloaded scripts are used.

Rebuild from the untouched downloads:

```sh
LANDMARK_SOURCE="/home/kaitlyn/git/daydaze/local-assets/downloads/game/curated-world/architecture" \
LANDMARK_OUT=/tmp/dream-landmarks LANDMARK_PREVIEW=/tmp/dream-landmarks.png \
  nice -n 19 blender -b -t 2 --factory-startup \
  --python art/city/convert_dream_landmarks.py
nice -n 19 python art/city/pack_dream_landmarks.py /tmp/dream-landmarks
npx prettier --write src/game/city/dreamLandmarkCosts.generated.ts \
  public/models/city-dream/landmarks.generated.json
```

Inputs are six Sketchfab downloads, all CC-BY-4.0:

| Key | Title | Author | Source UID |
| --- | --- | --- | --- |
| palace | Majestic Victorian Mansion [Rapid Assets] | RapidAssets | cdd1a04e6c8b4a14b2681baf3c8fb66a |
| manor | FREE Fairytale Gothic Manor House | Hamanzz | 524cb97cc77541b99e225970efd8abe8 |
| clocktower | Whimsical Crimson Clocktower | Mutasim | 65e765a675eb4b3fab20e29a9c0fd02e |
| greenhouse | Greenhouse Victorian | Ryoce | e00471c89eec45ae8ddb9b06e3f1966e |
| rotunda | Rotunda | emelyarules | ac22270d58af43b8af4af61e39c9b6c0 |
| shopfront | steampunk Shops | jacques_3D | 86445970625a4ce8a66905322576e7c8 |

The original PBR materials and UV layout are retained. Derivatives normalize
orientation and footprint, bake the clocktower's static pose, simplify near/far
meshes, resize textures to 1024/512 pixels and compress WebP/meshopt. Source hashes
and exact normalization, bounds, export counts, output hashes and sizes are in
`public/models/city-dream/landmarks.generated.json`. Entry facades face game +Z.
Detailed models use one material primitive. Distant models keep the original
upper roof faces as a second primitive, preventing finials and spires from
disappearing during simplification. The lower bodies retain enough geometry
to preserve windows and balconies within the measured city budget. Runtime
placement uses a uniform scale so the downloaded architecture is not stretched.
Parent integration owns the matching public
credits in `docs/assets.md` and `src/game/core/credits.ts`.
