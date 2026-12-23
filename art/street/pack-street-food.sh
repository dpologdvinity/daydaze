#!/usr/bin/env bash
# Pack the normalized Sketchfab vendors from import_street_food.py.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
for name in ny-hotdog-cart avika-grill hotdog-van icecream-van; do
  npx -y @gltf-transform/cli@4.5.1 optimize "$1/$name.glb" \
    "$ROOT/public/models/meshy/street/$name.glb" \
    --compress meshopt --texture-compress webp --texture-size 1024 \
    --simplify false --instance false --palette false
  simplify=true
  if [ "$name" = ny-hotdog-cart ]; then simplify=false; fi
  npx -y @gltf-transform/cli@4.5.1 optimize "$1/$name-lo.glb" \
    "$ROOT/public/models/meshy/street/$name-lo.glb" \
    --compress meshopt --texture-compress webp --texture-size 1024 \
    --simplify "$simplify" --simplify-ratio 0.18 --simplify-error 0.05 \
    --instance false --palette false
done
