#!/usr/bin/env bash
# Fetches the courier phone booths, normalizes them to 2.4 m and compresses
# the original textures at distant, near and ultra sizes. Attribution is in docs/assets.md.
# Run: bash scripts/imports/import-courier-phones.sh [source-dir] (default: a temp dir;
# missing sources are fetched from Sketchfab through scripts/with-env.sh). Output: public/models/courier/.
set -euo pipefail
cd "$(dirname "$0")/../.."
courier_src="${1:-$(mktemp -d)}"
mkdir -p "$courier_src" public/models/courier
for phone in modern classic; do
  case "$phone" in
    modern) uid=bab29344fe7b42c69e9d84684c93ba9a ;;
    classic) uid=992bbbcd15184ce38286734fc9c85de4 ;;
  esac
  source_dir="$courier_src/dd-courier-phone-$phone"
  if [[ ! -f "$source_dir/scene.gltf" ]]; then
    bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch "sketchfab:$uid" "$source_dir"
  fi
  # The modern booth has a flat normal map on its glass; leave that surface
  # smooth and preserve its alpha and the rest of the original texture set.
  python3 - "$source_dir" <<'PY'
import json
import sys
from pathlib import Path

source = Path(sys.argv[1])
model = json.loads((source / "scene.gltf").read_text())
for material in model.get("materials", []):
    if material.get("name") == "glass":
        material.pop("normalTexture", None)
(source / "prepared.gltf").write_text(json.dumps(model))
PY
  nice -n 19 blender --background --factory-startup --python-exit-code 1 \
    --python art/lib/blender/kitbash.py -- --in "$source_dir/prepared.gltf" \
    --height 2.4 --glb "$source_dir/normalized.glb"
  for detail in lo near ultra; do
    case "$detail" in
      lo) suffix=-lo; size=512; vram=12 ;;
      near) suffix=; size=1024; vram=48 ;;
      ultra) suffix=-ultra; size=2048; vram=128 ;;
    esac
    output="public/models/courier/$phone-phone$suffix.glb"
    nice -n 19 npx -y @gltf-transform/cli@4.5.1 optimize "$source_dir/normalized.glb" "$output" \
      --compress meshopt --texture-compress webp --texture-size "$size" \
      --simplify false --flatten false --palette false --instance false
    nice -n 19 node art/lib/blender/qa_glb.mjs "$output" \
      --max-tex "$size" --max-vram-mb "$vram" --max-tris 4000 --long-axis Y
  done
done
