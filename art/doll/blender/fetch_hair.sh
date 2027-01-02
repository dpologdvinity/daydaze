#!/usr/bin/env bash
# Downloads the Sketchfab hair refit_hair.py refits and the hand-carried bags
# carried.py fits to the hand (every one CC-BY 4.0, credited in
# docs/assets.md) into the git-ignored local-assets/downloads/, one folder
# per model as refit_hair.py's STYLES and carried.py's BAGS name them. Needs the
# Sketchfab token, so run it through the env wrapper:
#   bash scripts/with-env.sh bash art/doll/blender/fetch_hair.sh
# Models already on disk are skipped. Each model is a Sketchfab download, so
# its license (CC-BY 4.0) and creator are in docs/assets.md; add a row there
# (and to MODELS below) for any new model.
set -euo pipefail
# HAIR_DOWNLOADS moves the destination (refit_hair.py and carried.py read the same variable).
OUT="${HAIR_DOWNLOADS:-$(dirname "$0")/../../../local-assets/downloads}"
: "${SKETCHFAB_API_TOKEN:?run through scripts/with-env.sh}"
# folder (refit_hair.py "src") and Sketchfab model uid
MODELS=(
  "hair-sketchfab-vincentfreelance-12-real-time-woman-hairstyles--cdcc0 cdcc0d801e01485fa918738199f3ebd4"
  "hair-sketchfab-vincentfreelance-12-real-time-woman-hairstyles--a2464 a2464050ef6f447dbff9ecde1fdb36ca"
  "hair-sketchfab-motionstudioarts-black-short-hairs-fuzzy-v2-b9519 b95196254b5e4cd19597eefbda48fffd"
  "hair-sketchfab-motionstudioarts-brown-kink-hairs-08-0a77b 0a77bd1b218249f6a423e877a4d7fc90"
  "hair-sketchfab-slimysupz-realistic-brown-3d-hair-game-r-c0084 c00848897b7f46da803d20dbc8f19861"
  "hair-joan8ied-pigtails 8e62c7345c6d479485863166a8816493"
  "hair-sketchfab-tijerin-art-victorian-afro-hairstyle-witho-c24fe c24fec4d976341c9a709b9be98a69e77"
  "hair-sketchfab-teacherap123-braids-5f4e4 5f4e4ae2c6bb40aebfaf509c50b72029"
  "hair-sketchfab-comfdespl-low-poly-hair-88abf 88abf81caf904c0abcfb3f75a3d4d7ca"
  "hair-sketchfab-createaccess-braided-tied-back-short-hair-c63a7 c63a74cf3b3246d2a56911353a535df8"
  "hair-sketchfab-summer66-twintail-19984 199844b5b2d94e0fb75b0a9e11f2a7b4"
  "hair-sketchfab-greedyengine-hair-double-buns-f77fc f77fc793db8c40e09781dccd629b7f1b"
  "hair-sketchfab-marvibun-bantu-knot-hairstyle-game-read-cb069 cb0690a6891d4d528dc1a6b49702dbd3"
  "hair-sketchfab-witmerad-hijab-1-6e176 6e176f7f54e2429d939db26e90d03396"
  "hair-sketchfab-harsh4756-sikh-turban-30cdd 30cddcf08c2e4f0fbdc19eb3ced5ed75"
  "hair-sketchfab-dlm96-stylised-pixie-haircut-24737 247375418ba645a3ab98e62737a47e24"
  "hair-sketchfab-alexm777-female-hair-ponytail-bb4d9 bb4d9bb056d34391b5a9aec8210c38c7"
  "hair-sketchfab-continuumreed-curly-hair-1-beatrice-characte-89ed2 89ed2c07a0d9418d9d6b231bedf2772a"
  "hair-sketchfab-continuumreed-curly-hair-2-angel-character-h-a0f33 a0f33a6307934f789cfc6d9e831e5852"
  "hair-sketchfab-pocolov-pocolov-hair-16-9d4f1 9d4f1ac5464f49ba880ee4c8c7f55c15"
  "hair-sketchfab-pocolov-pocolov-hair-17-605ea 605ea5ffc77845cd8b5ffd32b6ef9e77"
  "hair-sketchfab-polybit-long-wavy-hair-e4be2 e4be2ec60e3146e79bbf50082b93d440"
  "hair-sketchfab-polybit-elegant-ponytail-b2d82 b2d820ee1c1640f683c27b376ca21955"
  "hair-sketchfab-vincentfreelance-free-21-realtime-man-hairstyle-6a876 6a876007572c464da5184eb99af0c5f7"
  "hair-sketchfab-vincentfreelance-free-male-fashion-hair-collect-bd74c bd74c3f6166c41778474cbe0485dda1d"
  "hair-sketchfab-vincentfreelance-male-fashion-hair-collection-0-a6007 a60076ccce524d30867ac88fe994870c"
  "hair-sketchfab-motionstudioarts-small-brown-curly-hairs-05-5d92e 5d92e7bd3b4f4b08ac7f27a057e0bae0"
  "hair-sketchfab-miccall-female-hairs-0a391 0a391b6508a241f4b0b399f403ee4602"
  "bag-sketchfab-eeelabvisual-classic-clutch-88b83 88b8350508204b8f844c224ac5d89c37"
  "bag-sketchfab-eeelabvisual-tote-bag-fbbb4 fbbb42068b4649139099e213db039531"
  "bag-sketchfab-jogetsu-purse-1e2b4 1e2b45735eb340588a4adecbb4bf5ef0"
  "bag-sketchfab-eeelabvisual-woven-handbag-3c047 3c047b3262eb46c8bb07e80fe7a11698"
  "bag-sketchfab-davidtest123-grey-purse-5ef7e 5ef7ef0ccbcb4fbc9f039be050d84bc3"
  "bag-sketchfab-eeelabvisual-pine-lotus-handbag-6bc70 6bc7060fb3bb49acb77720f7ad76a4d6"
  "bag-sketchfab-shushilda-woven-straw-basket-bag-cf911 cf911381863b4cbf951a33abf1d96305"
  "bag-sketchfab-bryansanchinolo-briefcase-2b576 2b576e4feafc42cb9064d0e8724dc54e"
  "bag-sketchfab-zeps3d-sports-bag-4f3da 4f3da061584a4c51be8cb4a54b7586a2"
)
for entry in "${MODELS[@]}"; do
  read -r folder uid <<<"$entry"
  dest="$OUT/$folder/extracted"
  [ -f "$dest/scene.gltf" ] && continue
  # the download endpoint answers with a short-lived link to the glTF zip
  url="$(curl -fsSL -H "Authorization: Token $SKETCHFAB_API_TOKEN" \
    "https://api.sketchfab.com/v3/models/$uid/download" |
    python3 -I -c 'import json, sys; print(json.load(sys.stdin)["gltf"]["url"])')"
  tmp="$(mktemp -d)"
  curl -fsSL "$url" -o "$tmp/model.zip"
  # unpack beside the target and move it into place whole, so an interrupted
  # run never leaves a half-extracted model that the skip above would trust
  unzip -q -o "$tmp/model.zip" -d "$tmp/extracted"
  mkdir -p "$OUT/$folder"
  rm -rf "$dest"
  mv "$tmp/extracted" "$dest"
  rm -r "$tmp"
  echo "fetched $folder"
done
