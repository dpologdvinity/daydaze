#!/usr/bin/env bash
# Pack the normalized source models from import_collection_food.py.
# Usage: bash art/street/pack-collection-food.sh <DIR>   (DIR holds the GLBs from import_collection_food.py)
# Each model gets a near GLB (1024 px) and a -lo twin (512 px) with a per-model simplify ratio.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEST="$ROOT/public/models/meshy/street"

# The thin pizza pan needs a gentler reduction to hold its curved rim.
for name in vendor-pepperoni-pizza vendor-croissant-tray; do
  ratio=0.14
  error=0.012
  if [[ "$name" == vendor-pepperoni-pizza ]]; then
    ratio=0.55
    error=0.004
  fi
  npx -y @gltf-transform/cli@4.5.1 optimize "$1/$name.glb" "$DEST/$name.glb" \
    --compress meshopt --texture-compress webp --texture-size 1024 \
    --simplify false --instance false --palette false
  npx -y @gltf-transform/cli@4.5.1 optimize "$1/$name.glb" "$DEST/$name-lo.glb" \
    --compress meshopt --texture-compress webp --texture-size 512 \
    --simplify-ratio "$ratio" --simplify-error "$error" --instance false --palette false
done
