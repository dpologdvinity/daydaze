#!/usr/bin/env bash
# Pack the normalized food trucks and cart without discarding source materials.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
for name in sketchfab-food-truck panipuri-cart; do
  npx -y @gltf-transform/cli@4.5.1 optimize "$1/$name.glb" \
    "$ROOT/public/models/meshy/street/$name.glb" \
    --compress meshopt --texture-compress webp --texture-size 2048 \
    --simplify false --instance false --palette false
  npx -y @gltf-transform/cli@4.5.1 optimize "$1/$name-lo.glb" \
    "$ROOT/public/models/meshy/street/$name-lo.glb" \
    --compress meshopt --texture-compress webp --texture-size 1024 \
    --simplify false --instance false --palette true
done
