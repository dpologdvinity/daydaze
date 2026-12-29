#!/usr/bin/env bash
# Pack the normalized Sketchfab vendors from import_street_food.py.
# Usage: bash art/street/pack-street-food.sh <DIR>   (DIR holds <name>.glb and <name>-lo.glb)
# Compresses (meshopt, WebP 1024 px) into public/models/meshy/street/. Triangles were
# already reduced in Blender, so --simplify false.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
for name in ny-hotdog-cart avika-grill hotdog-van icecream-van; do
  npx -y @gltf-transform/cli@4.5.1 optimize "$1/$name.glb" \
    "$ROOT/public/models/meshy/street/$name.glb" \
    --compress meshopt --texture-compress webp --texture-size 1024 \
    --simplify false --instance false --palette false
  npx -y @gltf-transform/cli@4.5.1 optimize "$1/$name-lo.glb" \
    "$ROOT/public/models/meshy/street/$name-lo.glb" \
    --compress meshopt --texture-compress webp --texture-size 1024 \
    --simplify false \
    --instance false --palette false
done
